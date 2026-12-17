import { app, auth, getManagedRole } from "./script.js";
import { onAuthStateChanged, sendPasswordResetEmail } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-auth.js";
import { getFunctions, httpsCallable } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-functions.js";

const form = document.getElementById("inviteForm");
const status = document.getElementById("inviteStatus");
const button = document.getElementById("inviteButton");
const inviteUser = httpsCallable(getFunctions(app, "us-central1"), "inviteUser");

onAuthStateChanged(auth, async (user) => {
    form.hidden = true;
    try {
        if (!user) {
            window.location.replace("studentLogIn.html");
            return;
        }
        if (await getManagedRole(user, true) !== "admin") {
            status.textContent = "Administrator access has not been enabled for your account.";
            return;
        }
        status.textContent = "";
        form.hidden = false;
    } catch {
        status.textContent = "Could not verify administrator access.";
    }
});

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const email = document.getElementById("schoolEmail").value.trim().toLowerCase();
    const role = document.getElementById("userRole").value;
    button.disabled = true;
    status.textContent = "Creating account…";
    let created = false;
    try {
        await inviteUser({ email, role });
        created = true;
        status.textContent = "Sending password setup email…";
        await sendPasswordResetEmail(auth, email);
        status.textContent = "Password setup email requested for " + email + " (" + role + ").";
        form.reset();
    } catch (error) {
        status.textContent = created
            ? "Account is ready, but Firebase could not send the email. Submit again to retry."
            : (error.code === "functions/internal" || error.code === "functions/unavailable"
                ? "Invitation service is unavailable. Check that Firebase Functions has been deployed."
                : error.message || "Could not add user.");
    } finally {
        button.disabled = false;
    }
});
