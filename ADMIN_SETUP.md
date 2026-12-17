# Activate admin invitations (one-time setup)

This feature uses a server-enforced Firebase Authentication custom claim (`mvwRole`) and a callable Cloud Function. The role is mirrored under `mvwUserRoles/{uid}` in Firestore; the mirror is not authorization data. The client requests the built-in password reset email only after account creation.

1. Open Cloud Shell using the Google account that owns `maroon-and-white-c6e17`. Make sure the Firebase project is on Blaze (billing required for deploying Cloud Functions), Email/Password is enabled, and your existing Liam password account exists. Do not put a service account key in the repo.
2. From Cloud Shell:

```bash
git clone https://github.com/liamgundersen/Maroon-vs-White.git
cd Maroon-vs-White
gcloud config set project maroon-and-white-c6e17
gcloud iam service-accounts create mvw-invites --display-name="Maroon White invitations"
gcloud projects add-iam-policy-binding maroon-and-white-c6e17 --member="serviceAccount:mvw-invites@maroon-and-white-c6e17.iam.gserviceaccount.com" --role="roles/firebaseauth.admin"
gcloud projects add-iam-policy-binding maroon-and-white-c6e17 --member="serviceAccount:mvw-invites@maroon-and-white-c6e17.iam.gserviceaccount.com" --role="roles/datastore.user"
cd functions
npm install
gcloud auth application-default login
node bootstrap-admin.js
cd ..
npx firebase-tools deploy --only functions:inviteUser --project maroon-and-white-c6e17
```

If the repository is already cloned, use `git pull` instead. You may be prompted for Firebase CLI authentication or to enable required APIs. Depending on project IAM, the deploying account may need permission to act as the dedicated service account.

3. Sign out and back into the website as Liam. The admin form unlocks once Firebase issues the admin claim. Add an authorized school email and role. The password setup link uses Firebase's built-in password reset template (Authentication > Templates > Password reset).
4. Roles: Student -> submitUpper.html; Teacher -> logIn.html; Admin -> logIn2.html. Existing test login and faculty Google behavior are preserved.
5. Before production, inspect the live Firestore security rules. Use the verified token's `request.auth.token.mvwRole` to enforce scoring permissions server-side and deny direct client access to `mvwUserRoles`. Do not replace existing scoring rules blindly: overlapping wildcard allow rules must also be narrowed. The invitation endpoint itself checks the authenticated caller's actual admin claim, independently of Firestore or page visibility.

Existing accounts cannot be silently promoted by the invitation form. If you need to change or revoke a role after an account exists, add a separately authorized management endpoint later.
