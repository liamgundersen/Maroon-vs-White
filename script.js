import { initializeApp, getApps } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-app.js";

import {
getFirestore,
collection,
addDoc,
getDocs,
writeBatch,
updateDoc,
doc,
increment,
getDoc,
getDocFromServer,
runTransaction
} from "https://www.gstatic.com/firebasejs/10.0.0/firebase-firestore.js";
// Import needed Firebase Auth functions
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut, signInWithCredential, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification, setPersistence, inMemoryPersistence, createUserWithEmailAndPassword } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-auth.js";

const firebaseConfig = {
apiKey: "AIzaSyDFEWpNMbfX3NLZGEA96uIW6w5NQeYQCSQ",
authDomain: "maroon-and-white-c6e17.firebaseapp.com",
projectId: "maroon-and-white-c6e17",
storageBucket: "maroon-and-white-c6e17.firebasestorage.app",
messagingSenderId: "370110335257",
appId: "1:370110335257:web:9c759f8de904e547061d88",
measurementId: "G-8DYK8NDFRZ"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Save both teams' scores in the games collection with the event name, grade, and category.
// Use Field for Field Day scores and Upper for Upper School scores.
export const addFieldScore = async function(white, maroon, event, grade) {
if (!["teacher", "admin"].includes(await getRole(auth.currentUser))) throw new Error("Sign in with an authorized account first.");
const docRef = await addDoc(collection(db, "games"), {
white: white,
maroon: maroon,
category: "Field",
event: event,
grade: grade
});


await updateDoc(doc(db, "total", "Maroon"), { score: increment(maroon) });
await updateDoc(doc(db, "total", "White"), { score: increment(white) });
};

export const addUpperScore = async function(white, maroon, event, grade) {
if (!(await getRole(auth.currentUser))) throw new Error("Sign in with an authorized account first.");
const docRef = await addDoc(collection(db, "games"), {
white: white,
maroon: maroon,
category: "Upper",
event: event,
grade: grade
});


await updateDoc(doc(db, "total", "Maroon"), { score: increment(maroon) });
await updateDoc(doc(db, "total", "White"), { score: increment(white) });

};

// Save the event name in FieldEvents or UpperEvents, then reload the event dropdowns.
export const addFieldEvent = async function(event) {
if (!["teacher", "admin"].includes(await getRole(auth.currentUser))) throw new Error("Sign in with an authorized account first.");
const docRef = await addDoc(collection(db, "FieldEvents"), {
event: event
});

await loadEvents();

};

export const addUpperEvent = async function(event) {
if (!(await getRole(auth.currentUser))) throw new Error("Sign in with an authorized account first.");
const docRef = await addDoc(collection(db, "UpperEvents"), {
event: event
});

await loadEvents();

};

// Read the Field Day or Upper School event collection and return its saved event records.
export const getUpperEvents = async function() {
const querySnapshot = await getDocs(
collection(db, "UpperEvents")
);

return querySnapshot;

};

export const getFieldEvents = async function() {
const querySnapshot = await getDocs(
collection(db, "FieldEvents")
);

return querySnapshot;

};

// Read the saved games and add up the points for one team in the requested grade.
export const getMaroonGradeScore = async function(grade) {
const querySnapshot = await getDocs(
collection(db, "games")
);

let m = 0;

querySnapshot.forEach((item) => {
    if (item.data().grade == grade) {
        m += Number(item.data().maroon);
    }
});

return m;

};

export const getWhiteGradeScore = async function(grade) {
const querySnapshot = await getDocs(
collection(db, "games")
);

let w = 0;

querySnapshot.forEach((item) => {
    if (item.data().grade == grade) {
        w += Number(item.data().white);
    }
});

return w;

};

// Read the saved games and add up all the points for one team across every grade and category.
export const getMaroonTotalScore = async function() {
  const snapshot = await getDoc(doc(db, "total", "Maroon"));
  return snapshot.data().score;
};

export const getWhiteTotalScore = async function() {
  const snapshot = await getDoc(doc(db, "total", "White"));
  return snapshot.data().score;
};

// Add up the points for one team, using only games in the Field or Upper category.
export const getWhiteFieldDayScore = async function() {
const querySnapshot = await getDocs(
collection(db, "games")
);

let w = 0;

querySnapshot.forEach((item) => {
    if (item.data().category == "Field") {
        w += Number(item.data().white);
    }
});

return w;

};

export const getMaroonFieldDayScore = async function() {
const querySnapshot = await getDocs(
collection(db, "games")
);

let m = 0;

querySnapshot.forEach((item) => {
    if (item.data().category == "Field") {
        m += Number(item.data().maroon);
    }
});

return m;

};

export const getUpperWhiteScore = async function() {
const querySnapshot = await getDocs(collection(db, "games"));
var w=0;

querySnapshot.forEach((item) => {
if(item.data().category=="Upper"){
w+=Number(item.data().white);
}
});
return w;
}

export const getUpperMaroonScore = async function() {
const querySnapshot = await getDocs(collection(db, "games"));

var m=0;

querySnapshot.forEach((item) => {
if(item.data().category=="Upper"){
m+=Number(item.data().maroon);
}
});
return m;
}

// Find the game with the matching Firestore document ID and return its scores as text, White first and Maroon second.
export const getIDScore = async function(id) {
const querySnapshot = await getDocs(
collection(db, "games")
);

let w = 0;
let m = 0;

querySnapshot.forEach((item) => {
    if (item.id == id) {
        w += Number(item.data().white);
        m += Number(item.data().maroon);
    }
});

return w + ", " + m;

};

// Add up each team's points from games with the matching event name and return both totals as text, White first and Maroon second.
export const getEventScore = async function(event) {
const querySnapshot = await getDocs(
collection(db, "games")
);

let w = 0;
let m = 0;

querySnapshot.forEach((item) => {
    if (item.data().event == event) {
        w += Number(item.data().white);
        m += Number(item.data().maroon);
    }
});

return w + ", " + m;

};

// Delete every game document from Firestore in batches of up to 500.
export const clearScores = async function() {
if (await getRole(auth.currentUser, true) !== "admin") throw new Error("Administrator access required.");
const snapshot = await getDocs(
collection(db, "games")
);

for (let i = 0; i < snapshot.docs.length; i += 500) {
    const batch = writeBatch(db);

    snapshot.docs.slice(i, i + 500).forEach((game) => {
        batch.delete(game.ref);
    });

    await batch.commit();
}

};

// Reload the Field Day and Upper School dropdowns with their saved event names.
export const loadEvents = async function() {
const fieldSnapshot = await getFieldEvents();
const upperSnapshot = await getUpperEvents();

const fieldDropdown = document.getElementById(
    "event1DropdownMenu"
);

const upperDropdown = document.getElementById(
    "event2DropdownMenu"
);

if (fieldDropdown) {
    fieldDropdown.innerHTML = "";

    fieldSnapshot.forEach((item) => {
        const option = document.createElement("button");
        option.type = "button";
        option.textContent = item.data().event;
        fieldDropdown.appendChild(option);
    });
}

if (upperDropdown) {
    upperDropdown.innerHTML = "";

    upperSnapshot.forEach((item) => {
        const option = document.createElement("button");
        option.type = "button";
        option.textContent = item.data().event;
        upperDropdown.appendChild(option);
    });
}

};

window.addUpperScore = addUpperScore;
window.addFieldScore = addFieldScore;
window.addFieldEvent = addFieldEvent;
window.addUpperEvent = addUpperEvent;

const scores = {
  total: { maroon: "", white: "" },
  fieldDay: { maroon: 0, white: 0 },
  upperSchool: { maroon: 0, white: 0 }
};

const grades = ["K", ...Array.from({ length: 12 }, (_, index) => String(index + 1))];
const scoresByGrade = new Map();
for (const grade of grades) {
  scores[grade] = { maroon: 0, white: 0 };
  scoresByGrade.set(`${grade} ⌄`, scores[grade]);
}

const maroonScoreDisplay =
document.getElementById("maroon-score");

const whiteScoreDisplay =
document.getElementById("white-score");

const dropdownButton =
document.getElementById("dropdownButton");

const dropdownMenu =
document.getElementById("dropdownMenu");

const slider =
document.getElementById("slider");

const gradeSlider =
document.getElementById("gradeSlider");

let selectedScore = "total";

// Update the Maroon and White score displays with the numbers passed in.
function displayScores(numbers) {
maroonScoreDisplay.textContent = numbers.maroon;
whiteScoreDisplay.textContent = numbers.white;
}

// Show the selected grade's scores. The slider's 0 position stands for kindergarten.
function updateGradeScores() {
const grade = slider.value === "0"
? "K"
: slider.value;

displayScores(scores[grade]);

}

// Switch between score views and show the slider when the grade view is selected.
if (
dropdownButton &&
dropdownMenu &&
maroonScoreDisplay &&
whiteScoreDisplay &&
slider &&
gradeSlider
) {
dropdownButton.addEventListener("click", () => {
dropdownMenu.hidden = !dropdownMenu.hidden;

    dropdownButton.setAttribute(
        "aria-expanded",
        String(!dropdownMenu.hidden)
    );
});

dropdownMenu
    .querySelectorAll("button")
    .forEach((option) => {
        option.addEventListener("click", () => {
            selectedScore = option.dataset.score;

            dropdownMenu.hidden = true;

            dropdownButton.setAttribute(
                "aria-expanded",
                "false"
            );

            dropdownButton.innerHTML =
                `${option.textContent.trim()} <span>⌄</span>`;

            gradeSlider.hidden =
                selectedScore !== "grade";

            if (selectedScore === "grade") {
                updateGradeScores();
            } else {
                displayScores(scores[selectedScore]);
            }
        });
    });

slider.addEventListener("input", () => {
    if (selectedScore === "grade") {
        updateGradeScores();
    }
});

document.addEventListener("click", (event) => {
    if (
        !dropdownButton.contains(event.target) &&
        !dropdownMenu.contains(event.target)
    ) {
        dropdownMenu.hidden = true;

        dropdownButton.setAttribute(
            "aria-expanded",
            "false"
        );
    }
});

gradeSlider.hidden = true;
displayScores(scores.total);

Promise.all([getMaroonTotalScore(), getWhiteTotalScore()])
  .then(([maroon, white]) => {
    scores.total = { maroon, white };
    if (selectedScore === "total") {
      displayScores(scores.total);
    }
  })
  .catch((error) => console.error("Could not load total scores:", error));

getDocs(collection(db, "games"))
  .then((snapshot) => {
    snapshot.forEach((gameSnapshot) => {
      const game = gameSnapshot.data();
      const maroon = Number(game.maroon);
      const white = Number(game.white);
      const gradeScores = scoresByGrade.get(game.grade);

      if (gradeScores) {
        gradeScores.maroon += maroon;
        gradeScores.white += white;
      }
      if (game.category === "Field") {
        scores.fieldDay.maroon += maroon;
        scores.fieldDay.white += white;
      }
      if (game.category === "Upper") {
        scores.upperSchool.maroon += maroon;
        scores.upperSchool.white += white;
      }
    });

    if (selectedScore === "grade") {
      updateGradeScores();
    } else if (selectedScore !== "total") {
      displayScores(scores[selectedScore]);
    }
  })
  .catch((error) => console.error("Could not load game scores:", error));

}

const editOptionsButton =
document.querySelector(".edit-options-button");

const editOptionsInput =
document.getElementById("editOptionsInput");

const submitEventField =
document.getElementById("submitEventField");

// Let the user pick a grade in either score entry form.
const grade1DropdownButton =
document.getElementById("grade1DropdownButton");

const grade1DropdownMenu =
document.getElementById("grade1DropdownMenu");

let selected1Grade = null;

if (grade1DropdownButton && grade1DropdownMenu) {
grade1DropdownButton.addEventListener("click", () => {
grade1DropdownMenu.hidden =
!grade1DropdownMenu.hidden;

    grade1DropdownButton.setAttribute(
        "aria-expanded",
        String(!grade1DropdownMenu.hidden)
    );
});

grade1DropdownMenu
    .querySelectorAll("button")
    .forEach((option) => {
        option.addEventListener("click", () => {
            selected1Grade =
                option.textContent.trim();

            grade1DropdownButton.innerHTML =
                `${option.textContent.trim()} <span>⌄</span>`;

            grade1DropdownMenu.hidden = true;

            grade1DropdownButton.setAttribute(
                "aria-expanded",
                "false"
            );
        });
    });

document.addEventListener("click", (event) => {
    if (
        !grade1DropdownButton.contains(event.target) &&
        !grade1DropdownMenu.contains(event.target)
    ) {
        grade1DropdownMenu.hidden = true;

        grade1DropdownButton.setAttribute(
            "aria-expanded",
            "false"
        );
    }
});

}

const grade2DropdownButton =
document.getElementById("grade2DropdownButton");

const grade2DropdownMenu =
document.getElementById("grade2DropdownMenu");

let selected2Grade = null;

if (grade2DropdownButton && grade2DropdownMenu) {
grade2DropdownButton.addEventListener("click", () => {
grade2DropdownMenu.hidden =
!grade2DropdownMenu.hidden;

    grade2DropdownButton.setAttribute(
        "aria-expanded",
        String(!grade2DropdownMenu.hidden)
    );
});

grade2DropdownMenu
    .querySelectorAll("button")
    .forEach((option) => {
        option.addEventListener("click", () => {
            selected2Grade =
                option.textContent.trim();

            grade2DropdownButton.innerHTML =
                `${option.textContent.trim()} <span>⌄</span>`;

            grade2DropdownMenu.hidden = true;

            grade2DropdownButton.setAttribute(
                "aria-expanded",
                "false"
            );
        });
    });

document.addEventListener("click", (event) => {
    if (
        !grade2DropdownButton.contains(event.target) &&
        !grade2DropdownMenu.contains(event.target)
    ) {
        grade2DropdownMenu.hidden = true;

        grade2DropdownButton.setAttribute(
            "aria-expanded",
            "false"
        );
    }
});

}

// Let the user pick a saved event in either score entry form.
const event1DropdownButton =
document.getElementById("event1DropdownButton");

const event1DropdownMenu =
document.getElementById("event1DropdownMenu");

let selected1Event = null;

if (event1DropdownButton && event1DropdownMenu) {
event1DropdownButton.addEventListener("click", () => {
event1DropdownMenu.hidden =
!event1DropdownMenu.hidden;

    event1DropdownButton.setAttribute(
        "aria-expanded",
        String(!event1DropdownMenu.hidden)
    );
});

event1DropdownMenu.addEventListener("click", (event) => {
    const option = event.target.closest("button");

    if (!option) {
        return;
    }

    selected1Event = option.textContent.trim();

    event1DropdownButton.innerHTML =
        `${selected1Event} <span>⌄</span>`;

    event1DropdownMenu.hidden = true;

    event1DropdownButton.setAttribute(
        "aria-expanded",
        "false"
    );
});

document.addEventListener("click", (event) => {
    if (
        !event1DropdownButton.contains(event.target) &&
        !event1DropdownMenu.contains(event.target)
    ) {
        event1DropdownMenu.hidden = true;

        event1DropdownButton.setAttribute(
            "aria-expanded",
            "false"
        );
    }
});

}

const event2DropdownButton =
document.getElementById("event2DropdownButton");

const event2DropdownMenu =
document.getElementById("event2DropdownMenu");

let selected2Event = null;

if (event2DropdownButton && event2DropdownMenu) {
event2DropdownButton.addEventListener("click", () => {
event2DropdownMenu.hidden =
!event2DropdownMenu.hidden;

    event2DropdownButton.setAttribute(
        "aria-expanded",
        String(!event2DropdownMenu.hidden)
    );
});

event2DropdownMenu.addEventListener("click", (event) => {
    const option = event.target.closest("button");

    if (!option) {
        return;
    }

    selected2Event = option.textContent.trim();

    event2DropdownButton.innerHTML =
        `${selected2Event} <span>⌄</span>`;

    event2DropdownMenu.hidden = true;

    event2DropdownButton.setAttribute(
        "aria-expanded",
        "false"
    );
});

document.addEventListener("click", (event) => {
    if (
        !event2DropdownButton.contains(event.target) &&
        !event2DropdownMenu.contains(event.target)
    ) {
        event2DropdownMenu.hidden = true;

        event2DropdownButton.setAttribute(
            "aria-expanded",
            "false"
        );
    }
});

}

// loadEvents();



// Function: Handles sign out
// Sign out of Firebase, show an alert, and return to the home page.
export const logout = () => {
signOut(auth).then(() => {
console.log("User signed out.");
alert("not logged in");
window.location.href='index.html'
// document.getElementById("userInfo").innerText = "Not signed in";
});
};


// Account login and administration
const studentEmails = [
    "mvw-student-4b1f@stab.org",
    "mvw-student-8d6c@stab.org",
    "lgundersen28@students.stab.org",
    "gbrowne28@students.stab.org"
];
const adminEmails = [
    "mvw-admin-9f3a@stab.org",
    "mvw-admin-7c2e@stab.org"
];
const rolePages = {
    student: "submitUpper.html",
    teacher: "logIn.html",
    admin: "logIn2.html"
};
// Check for a basic email format before sending it to Firebase.
const emailPattern = /^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/i;
const googleWebClientId = "773646826573-4rjnrhi63q9oktso80j5idjj4b3qbqse.apps.googleusercontent.com";

// Find the account's role in Firestore or use the original school logins.
export async function getRole(user, refresh = false) {
    if (!user || !emailPattern.test(user.email || "")) {
        return null;
    }
    if (refresh) {
        await user.reload();
    }
    await user.getIdToken(refresh);
    const email = user.email.toLowerCase();
    const accessRecord = doc(db, "mvwAccess", email);
    const snapshot = await getDocFromServer(accessRecord).catch(error => {
        // An unverified login may need an email verification link first.
        if (!user.emailVerified && error.code === "permission-denied") {
            return null;
        }
        throw error;
    });

    if (snapshot && snapshot.exists()) {
        const account = snapshot.data();
        const role = account.role;
        const invitedUserId = account.uid;
        if (invitedUserId !== undefined && invitedUserId !== user.uid) {
            throw new Error("Account UID does not match the invitation.");
        }
        if (invitedUserId === undefined && !user.emailVerified) {
            return null;
        }
        if (!Object.hasOwn(rolePages, role)) {
            throw new Error("Invalid account role.");
        }
        return role;
    }

    if (!user.emailVerified) {
        return null;
    }
    if (email === "lgundersen28@students.stab.org") {
        return "admin";
    }
    if (studentEmails.includes(email)) {
        return "student";
    }
    if (email.endsWith("@stab.org")) {
        const token = await user.getIdTokenResult();
        if (token.signInProvider === "google.com") {
            if (adminEmails.includes(email)) {
                return "admin";
            }
            return "teacher";
        }
    }
    return null;
}

// Send the user to the correct page after signing in.
async function routeUser(user) {
    const role = await getRole(user, true);
    if (role) {
        window.location.replace(rolePages[role]);
        return;
    }
    if (user && emailPattern.test(user.email || "") && !user.emailVerified) {
        await sendEmailVerification(user)
            .then(() => alert("Check your inbox for a verification email, then log in again."))
            .catch(() => alert("Please verify your email before logging in. Try again later if the email has not arrived."));
        await signOut(auth);
        return;
    }
    await signOut(auth);
    throw new Error("This account has not been authorized to sign in.");
}

// Use a full-page Google login on iPhones and iPads.
function startGoogleLoginRedirect() {
    // Save these two codes in this tab so we can check Google’s reply.
    const state = crypto.randomUUID();
    const nonce = crypto.randomUUID();
    const request = { state: state, nonce: nonce };
    sessionStorage.setItem("maroon-white-google-login", JSON.stringify(request));
    const googleUrl = new URL("https://accounts.google.com/o/oauth2/v2/auth");
    googleUrl.search = new URLSearchParams({
        client_id: googleWebClientId,
        redirect_uri: new URL("./", window.location.href).href,
        response_type: "id_token",
        scope: "openid email profile",
        prompt: "select_account",
        hd: "stab.org",
        state,
        nonce
    });
    window.location.assign(googleUrl.href);
}

// Finish the Google login when the user returns.
async function finishGoogleLoginRedirect() {
    const responseText = window.location.hash.slice(1);
    const response = new URLSearchParams(responseText);
    if (!response.has("id_token") && !response.has("error")) {
        return;
    }
    // Remove the sign-in response from the address bar and use the saved codes once.
    const pageAddress = window.location.pathname + window.location.search;
    history.replaceState(history.state, "", pageAddress);
    const savedRequest = sessionStorage.getItem("maroon-white-google-login");
    const request = JSON.parse(savedRequest);
    sessionStorage.removeItem("maroon-white-google-login");
    if (!request || response.get("state") !== request.state) {
        return "Google sign-in could not be matched to this tab. Please try again.";
    }
    const idToken = response.get("id_token");
    if (response.has("error") || !idToken) {
        return "Google sign-in did not complete. Please try again.";
    }
    // The middle part of the token contains the sign-in details.
    const tokenParts = idToken.split(".");
    const encodedDetails = tokenParts[1];
    const base64Details = encodedDetails.replace(/-/g, "+").replace(/_/g, "/");
    const detailsText = atob(base64Details);
    const claims = JSON.parse(detailsText);
    if (claims.nonce !== request.nonce || claims.aud !== googleWebClientId) {
        return "Google sign-in could not be verified. Please try again.";
    }
    // Give Firebase the original token to finish signing in.
    const credential = GoogleAuthProvider.credential(idToken);
    const result = await signInWithCredential(auth, credential);
    await routeUser(result.user);
}

// Sign in with Google.
export async function loginWithGoogle() {
    const isIPhoneOrIPad = /iPhone|iPad|iPod/.test(navigator.userAgent);
    const isIPadInDesktopMode = navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1;
    if (isIPhoneOrIPad || isIPadInDesktopMode) {
        startGoogleLoginRedirect();
        return;
    }
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account", hd: "stab.org" });
    await signInWithPopup(auth, provider)
        .then(result => routeUser(result.user))
        .catch(error => alert("Login failed: " + (error.code || error.message)));
}
window.loginWithGoogle = loginWithGoogle;

// Sign in using an email and password.
export async function loginWithStudentPassword(email, password) {
    email = email.trim().toLowerCase();
    if (!emailPattern.test(email)) {
        alert("Please enter your email.");
        return;
    }
    await signInWithEmailAndPassword(auth, email, password)
        .then(result => routeUser(result.user))
        .catch(() => alert("Login failed. Check your email and password, or ask an administrator for access."));
}
window.loginWithStudentPassword = loginWithStudentPassword;

// Send the password reset link.
window.resetSchoolPassword = async (email) => {
    email = email.trim().toLowerCase();
    if (!emailPattern.test(email)) {
        alert("Enter your email first.");
        return;
    }
    await sendPasswordResetEmail(auth, email)
        .catch(() => alert("Could not request a password link. Please contact an administrator."));
};

// Check which pages a logged-in user can open.
export function checkLogin(allowed = ["student", "teacher", "admin"]) {
    onAuthStateChanged(auth, async (user) => {
        const role = await getRole(user, true).catch(() => null);
        if (!allowed.includes(role)) {
            const page = rolePages[role] || "studentLogIn.html";
            window.location.replace(page);
        }
    });
}

// Create an account, save its role and UID, and send the password setup link.
async function addUser(email, role) {
    email = email.trim().toLowerCase();
    if (email.length > 254 || !Object.hasOwn(rolePages, role) || !emailPattern.test(email)) {
        return "Enter a valid email address and select a role.";
    }

    // Wait for Firebase to restore the administrator’s login before reading Firestore.
    await new Promise((resolve, reject) => {
        const unsubscribe = onAuthStateChanged(auth, () => {
            unsubscribe();
            resolve();
        }, reject);
    });

    const ref = doc(db, "mvwAccess", email);
    const existingSnapshot = await getDocFromServer(ref);
    const existing = existingSnapshot.data();
    if (existing && existing.role !== role) {
        return "This email already has a different role.";
    }

    let uid;
    if (existing) {
        uid = existing.uid;
    }
    if (!uid) {
        // Use a second Firebase session so creating a user does not log out the admin.
        let provisioningApp;
        const apps = getApps();
        for (const app of apps) {
            if (app.name === "mvwProvisioning") {
                provisioningApp = app;
                break;
            }
        }
        if (!provisioningApp) {
            provisioningApp = initializeApp(firebaseConfig, "mvwProvisioning");
        }
        const secondaryAuth = getAuth(provisioningApp);
        await setPersistence(secondaryAuth, inMemoryPersistence);
        const temporaryPassword = "Aa1!" + crypto.randomUUID() + crypto.randomUUID();
        uid = await createUserWithEmailAndPassword(secondaryAuth, email, temporaryPassword)
            .then(result => result.user.uid)
            .catch(error => {
                if (error.code === "auth/email-already-in-use") {
                    return null;
                }
                throw error;
            })
            .finally(() => signOut(secondaryAuth));
    }

    // Check the latest role before saving so two admins cannot overwrite each other.
    const problem = await runTransaction(db, async transaction => {
        const accountSnapshot = await transaction.get(ref);
        const account = accountSnapshot.data();
        if (!account) {
            if (uid) {
                transaction.set(ref, { role: role, uid: uid });
            } else {
                transaction.set(ref, { role: role });
            }
            return;
        }

        if (account.role !== role) {
            return "This email already has a different role.";
        }
        if (account.uid && uid && account.uid !== uid) {
            return "The existing account does not match the invitation.";
        }
        if (!account.uid && uid) {
            transaction.update(ref, { uid: uid });
        }
    });
    if (problem) {
        return problem;
    }
    // Send the setup link only after Firestore accepts the role.
    await sendPasswordResetEmail(auth, email);
}

// Connect the admin form only on the admin page.
const inviteForm = document.getElementById("inviteForm");
if (inviteForm) {
    inviteForm.addEventListener("submit", async function (event) {
        event.preventDefault();
        const button = document.getElementById("inviteButton");
        const email = document.getElementById("schoolEmail").value;
        const role = document.getElementById("userRole").value;
        button.disabled = true;

        await addUser(email, role)
            .then(problem => {
                if (problem) {
                    alert(problem);
                } else {
                    inviteForm.reset();
                }
            })
            .catch(error => alert(error.message || "Could not add user."))
            .finally(() => {
                button.disabled = false;
            });
    });
}

if (window.location.hash) {
    finishGoogleLoginRedirect()
        .then(problem => {
            if (problem) {
                alert("Login failed: " + problem);
                window.location.replace("studentLogIn.html");
            }
        })
        .catch(error => {
            alert("Login failed: " + (error.code || error.message));
            window.location.replace("studentLogIn.html");
        });
}
