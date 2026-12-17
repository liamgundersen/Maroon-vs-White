# Spark admin setup (no Blaze or Cloud Functions)

The admin page approves an email and role in Firestore, creates a Firebase Auth user in a separate in-memory session with a random temporary password, and sends a Firebase password reset email. The recipient sets the password through Firebase. Newly created accounts are authorized by their unique Firebase Auth UID; previously existing email-only accounts require verified email ownership. Firestore Security Rules—not browser JavaScript—authorize access.

## One-time setup on your Firebase computer

1. In Firebase Authentication, ensure Email/Password is enabled. Keep the existing Liam password account.
2. In Firestore Database > Rules, copy your current rules somewhere safe. Review [firestore.rules](firestore.rules) in this repository: it preserves public reads of games, totals and event lists, and restricts writes by role. If these are your only collections, replace the rules with that file and Publish. Otherwise merge the rules carefully. Do not keep a broad wildcard allow rule: overlapping allow rules bypass restrictions. Never use the admin form until these rules are published.
3. No separate role document is necessary for the existing verified Liam admin account or the two existing verified Google admin accounts. New users receive their role from the `mvwAccess` collection automatically when an administrator adds them. An explicit role document, if present, takes priority over legacy routing.
4. Log into the site. If prompted, verify your email before logging in again. Login routes approved accounts to their role's page. The admin page opens without a client-side permission gate; Firestore rules enforce admin-only changes.
5. Add a test user using any valid email address and select Student, Teacher, or Admin. Personal email addresses must be explicitly approved; the existing faculty Google sign-in still applies only to school accounts. The default Firebase password-reset email contains the secure password setup link; newly created UID-bound accounts need only the password setup link. Existing accounts without a UID binding may still need to verify their email on first login. No other users' passwords are displayed to the administrator.

The Spark plan currently permits up to 150 password-reset emails and 1,000 verification emails per day; new account creation also has per-IP limits. If provisioning or sending fails, submit the same email and role to retry. Existing role changes are deliberately blocked.

## Security and scope

Firebase's client Auth signup API is available publicly when Email/Password is enabled. An account alone does not grant scoring or admin access; an administrator-created UID binding (or verified email for legacy accounts) plus the rules above are required. The existing verified faculty Google sign-in and verified legacy test accounts are preserved for compatibility. To revoke or modify those permissions or existing roles, extend the admin workflow and rules deliberately. The existing score system still permits authorized score submitters to update totals; tighter score integrity checks would require changing the scoring-write model. Review any other collections before replacing live rules.

No deployment, billing, or service-account keys are needed.
