import { app, auth, db } from "./script.js?v=20261217e";
import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-app.js";
import { getAuth, setPersistence, inMemoryPersistence, onAuthStateChanged, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-auth.js";
import { doc, getDocFromServer, runTransaction } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-firestore.js";

const form = document.getElementById("inviteForm");
const button = document.getElementById("inviteButton");
const emailPattern = /^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/i;

// Opening this page is unrestricted. Wait for Firebase Auth only when submitting.
const authReady = new Promise(resolve => {
    const unsubscribe = onAuthStateChanged(auth, () => {
        unsubscribe();
        resolve();
    }, () => {
        unsubscribe();
        resolve();
    });
});

async function approveUser(email, role, uid) {
    const ref = doc(db, "mvwAccess", email);
    await runTransaction(db, async transaction => {
        const existing = await transaction.get(ref);
        if (existing.exists()) {
            if (existing.data().role !== role) throw new Error("This email already has a different role. Existing permissions were not changed.");
            if (existing.data().uid && uid && existing.data().uid !== uid) throw new Error("The existing account does not match the invitation.");
            if (!existing.data().uid && uid) transaction.update(ref, { uid });
            return;
        }
        // Existing Auth accounts cannot safely be identified by email using the client SDK.
        // When they already exist, retain the verified-email authorization flow instead.
        transaction.set(ref, uid ? { role, uid } : { role });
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
        const result = await createUserWithEmailAndPassword(secondaryAuth, email, temporaryPassword);
        return result.user.uid;
    } catch (error) {
        if (error.code !== "auth/email-already-in-use") throw error;
        // Existing Auth account: do not grant an unverified email-based identity UID access.
        return null;
    } finally {
        await signOut(secondaryAuth);
    }
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("schoolEmail").value.trim().toLowerCase();
    const role = document.getElementById("userRole").value;
    if (email.length > 254 || !["student", "teacher", "admin"].includes(role) || !emailPattern.test(email)) {
        alert("Enter a valid email address and select a role.");
        return;
    }
    button.disabled = true;
    let approved = false;
    try {
        await authReady;
        const existing = await getDocFromServer(doc(db, "mvwAccess", email));
        if (existing.exists() && existing.data().role !== role) {
            throw new Error("This email already has a different role. Existing permissions were not changed.");
        }
        // A retry of a previously approved invitation must preserve its original UID.
        const uid = existing.exists() && existing.data().uid
            ? existing.data().uid
            : await createPasswordAccount(email);
        await approveUser(email, role, uid);
        approved = true;
        await sendPasswordResetEmail(auth, email);
        form.reset();
    } catch (error) {
        alert(approved
            ? "Email approved, but account setup or email delivery failed. Submit the same email and role again to retry. " + (error.code || "")
            : (error.code === "permission-denied" ? "Firebase denied this operation. Check that you are signed in as an administrator and the updated rules are published." : error.message || "Could not approve user."));
    } finally {
        button.disabled = false;
    }
});
