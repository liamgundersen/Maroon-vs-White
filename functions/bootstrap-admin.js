// Run once by the Firebase project owner with Application Default Credentials.
// Never deploy or run this from the browser.
const { initializeApp, applicationDefault } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
initializeApp({ credential: applicationDefault(), projectId: "maroon-and-white-c6e17" });
(async () => {
    const auth = getAuth();
    const user = await auth.getUserByEmail("lgundersen28@students.stab.org");
    if (user.disabled || !user.providerData.some(p => p.providerId === "password")) throw new Error("Expected active password account not found.");
    await auth.setCustomUserClaims(user.uid, { ...user.customClaims, mvwRole: "admin" });
    await getFirestore().collection("mvwUserRoles").doc(user.uid).set({
        role: "admin", createdAt: FieldValue.serverTimestamp()
    }, { merge: true });
    console.log("Admin access enabled. Sign out and back in to refresh your token.");
})().catch(error => { console.error(error.message); process.exitCode = 1; });
