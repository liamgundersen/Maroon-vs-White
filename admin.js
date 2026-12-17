import { app, auth, db, getManagedRole } from "./script.js";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-app.js";
import { getAuth, setPersistence, inMemoryPersistence, onAuthStateChanged, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, sendEmailVerification } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-auth.js";
import { doc, runTransaction } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-firestore.js";

const form = document.getElementById("inviteForm");
const status = document.getElementById("inviteStatus");
const button = document.getElementById("inviteButton");
const verifyAccess = document.getElementById("verifyAccess");
const studentDomain = /^[^@\s/]+@students\.stab\.org$/;
const teacherDomain = /^[^@\s/]+@stab\.org$/;

document.getElementById("verifyEmailLink").addEventListener("click", async (event) => {
    event.preventDefault();
    try {
        if (!auth.currentUser) return;
        await sendEmailVerification(auth.currentUser);
        status.textContent = "Verification email sent. Open the link, then return here and refresh.";
    } catch {
        status.textContent = "Could not send verification email. Try again later.";
    }
});

onAuthStateChanged(auth, async (user) => {
    form.hidden = true;
    verifyAccess.hidden = true;
    try {
        if (!user) {
            window.location.replace("studentLogIn.html");
            return;
        }
        await user.reload();
        if (!user.emailVerified) {
            status.textContent = "Verify your school email to access the admin page.";
            verifyAccess.hidden = false;
            return;
        }
        if (await getManagedRole(user, true) !== "admin") {
            status.textContent = "Administrator access has not been enabled for your account.";
            return;
        }
        status.textContent = "";
        form.hidden = false;
    } catch (error) {
        status.textContent = "Could not verify administrator access. Check Firebase permissions.";
    }
});

async function approveUser(email, role) {
    const ref = doc(db, "mvwAccess", email);
    await runTransaction(db, async transaction => {
        const existing = await transaction.get(ref);
        if (existing.exists()) {
            if (existing.data().role !== role) throw new Error("This email already has a different role. Existing permissions were not changed.");
            return;
        }
        transaction.set(ref, { role });
    });
}

async function createPasswordAccount(email) {
    // The secondary Auth session never replaces the administrator's session.
    const secondaryApp = getApps().find(a => a.name === "mvwProvisioning") ||
        initializeApp(app.options, "mvwProvisioning");
    const secondaryAuth = getAuth(secondaryApp);
    await setPersistence(secondaryAuth, inMemoryPersistence);
    const temporaryPassword = "Aa1!" + Array.from(crypto.getRandomValues(new Uint8Array(32)), x => x.toString(16).padStart(2, "0")).join("");
    try {
        await createUserWithEmailAndPassword(secondaryAuth, email, temporaryPassword);
    } catch (error) {
        if (error.code !== "auth/email-already-in-use") throw error;
        // The user already has an Auth account; the reset email is also a valid retry.
    } finally {
        await signOut(secondaryAuth);
    }
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("schoolEmail").value.trim().toLowerCase();
    const role = document.getElementById("userRole").value;
    if (email.length > 254 || !["student", "teacher", "admin"].includes(role) ||
        !(role === "student" ? studentDomain.test(email) : role === "teacher" ? teacherDomain.test(email) :
            studentDomain.test(email) || teacherDomain.test(email))) {
        status.textContent = "Use a student school email for students, faculty email for teachers, or either for admins.";
        return;
    }
    button.disabled = true;
    let approved = false;
    try {
        if (await getManagedRole(auth.currentUser, true) !== "admin") throw new Error("Administrator access required.");
        status.textContent = "Approving school email…";
        await approveUser(email, role);
        approved = true;
        status.textContent = "Preparing account…";
        await createPasswordAccount(email);
        status.textContent = "Sending password setup email…";
        await sendPasswordResetEmail(auth, email);
        status.textContent = "Password setup email requested for " + email + " (" + role + ").";
        form.reset();
    } catch (error) {
        status.textContent = approved
            ? "Email approved, but account setup or email delivery failed. Submit the same email and role again to retry. " + (error.code || "")
            : (error.message || "Could not approve user.");
    } finally {
        button.disabled = false;
    }
});
