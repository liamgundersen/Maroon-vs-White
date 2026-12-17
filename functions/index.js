const { onCall, HttpsError } = require("firebase-functions/v2/https");
const { initializeApp } = require("firebase-admin/app");
const { getAuth } = require("firebase-admin/auth");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { randomBytes } = require("node:crypto");

initializeApp();
const auth = getAuth();
const db = getFirestore();
const roles = new Set(["student", "teacher", "admin"]);
const studentDomain = /^[^@\s]+@students\.stab\.org$/;
const teacherDomain = /^[^@\s]+@stab\.org$/;
exports.inviteUser = onCall({
    region: "us-central1",
    serviceAccount: "mvw-invites@maroon-and-white-c6e17.iam.gserviceaccount.com",
    maxInstances: 2,
}, async (request) => {
    if (!request.auth || request.auth.token.mvwRole !== "admin") {
        throw new HttpsError("permission-denied", "Administrator account required.");
    }
    const caller = await auth.getUser(request.auth.uid);
    if (caller.disabled || caller.customClaims?.mvwRole !== "admin") {
        throw new HttpsError("permission-denied", "Administrator account required.");
    }
    const email = typeof request.data?.email === "string" ? request.data.email.trim().toLowerCase() : "";
    const role = request.data?.role;
    if (!roles.has(role) || email.length > 254 ||
        !(role === "student" ? studentDomain.test(email) : role === "teacher" ? teacherDomain.test(email) :
            studentDomain.test(email) || teacherDomain.test(email))) {
        throw new HttpsError("invalid-argument", "Use a student school email for students, faculty school email for teachers, or either for admins.");
    }
    let user;
    try {
        user = await auth.createUser({ email, password: randomBytes(32).toString("hex") });
    } catch (error) {
        if (error.code !== "auth/email-already-exists") throw new HttpsError("internal", "Could not create account.");
        user = await auth.getUserByEmail(email);
        if (user.disabled || user.customClaims?.mvwInvited !== true ||
            user.customClaims?.mvwRole !== role || user.metadata.lastSignInTime) {
            throw new HttpsError("already-exists", "An account already exists for this email. No permissions were changed.");
        }
        // An invitation can be retried if the account has not signed in.
        await db.collection("mvwUserRoles").doc(user.uid).set({ role }, { merge: true });
        return { ready: true };
    }
    try {
        await auth.setCustomUserClaims(user.uid, { mvwRole: role, mvwInvited: true });
    } catch (error) {
        // Never leave an account with partially configured authentication.
        await auth.deleteUser(user.uid).catch(() => {});
        throw new HttpsError("internal", "Could not assign account permissions.");
    }
    // Mirror only the role; no email or password is stored in Firestore.
    // Authentication claims, not this document, are authoritative.
    await db.collection("mvwUserRoles").doc(user.uid).set({
        role, createdAt: FieldValue.serverTimestamp()
    });
    return { ready: true };
});
