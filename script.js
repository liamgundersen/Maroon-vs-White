import { initializeApp } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-app.js";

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
getDocFromServer
} from "https://www.gstatic.com/firebasejs/10.0.0/firebase-firestore.js";
// Import needed Firebase Auth functions
import { getAuth, GoogleAuthProvider, signInWithPopup, onAuthStateChanged, signOut, signInWithCredential, signInWithEmailAndPassword, sendPasswordResetEmail, sendEmailVerification } from "https://www.gstatic.com/firebasejs/10.0.0/firebase-auth.js";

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
export { app, auth, db };

// Replace these four placeholder addresses when the actual accounts are chosen.
const studentEmails = new Set([
    "mvw-student-4b1f@stab.org",
    "mvw-student-8d6c@stab.org",
    "lgundersen28@students.stab.org",
    "gbrowne28@students.stab.org"
]);
const adminEmails = new Set([
    "mvw-admin-9f3a@stab.org",
    "mvw-admin-7c2e@stab.org"
]);
const googleWebClientId = "773646826573-4rjnrhi63q9oktso80j5idjj4b3qbqse.apps.googleusercontent.com";
const googleLoginRequestKey = "maroon-white-google-login";

function isSchoolAccount(user) {
    return user?.email?.toLowerCase().endsWith("@stab.org") === true;
}

const rolePages = { student: "submitUpper.html", teacher: "logIn.html", admin: "logIn2.html" };
const emailPattern = /^[^@\s/]+@[^@\s/]+\.[^@\s/]+$/i;

export async function getManagedRole(user, refresh = false) {
    if (!user || !emailPattern.test(user.email || "")) return null;
    if (refresh) await user.reload();
    await user.getIdToken(refresh);
    let snapshot;
    try {
        snapshot = await getDocFromServer(doc(db, "mvwAccess", user.email.toLowerCase()));
    } catch (error) {
        // Unverified legacy accounts have no UID binding and must verify ownership.
        if (!user.emailVerified && error.code === "permission-denied") return null;
        throw error;
    }
    if (!snapshot.exists()) return null;
    const { role, uid } = snapshot.data();
    if (uid !== undefined && uid !== user.uid) throw new Error("Account UID does not match the invitation.");
    if (uid === undefined && !user.emailVerified) return null;
    if (!Object.hasOwn(rolePages, role)) throw new Error("Invalid account role.");
    return role;
}

// New invitations are bound to the Auth UID; legacy email-only roles still require verification.
export async function getRole(user, refresh = false) {
    if (!user || !emailPattern.test(user.email || "")) return null;
    const managed = await getManagedRole(user, refresh);
    if (managed) return managed;
    if (!user.emailVerified) return null;
    const email = user.email.toLowerCase();
    const token = await user.getIdTokenResult();
    if (email === "lgundersen28@students.stab.org") return "admin";
    if (isSchoolAccount(user) && token.signInProvider === "google.com") {
        if (adminEmails.has(email)) return "admin";
        if (studentEmails.has(email)) return "student";
        return "teacher";
    }
    if (studentEmails.has(email)) return "student";
    return null;
}

async function isAllowedScoreUser(user, allowed = ["student", "teacher", "admin"]) {
    return allowed.includes(await getRole(user));
}

async function routeUser(user) {
    const role = await getRole(user, true);
    if (!role && user && emailPattern.test(user.email || "") && !user.emailVerified) {
        try {
            await sendEmailVerification(user);
            alert("Check your inbox for a verification email, then log in again.");
        } catch (error) {
            alert("Please verify your email before logging in. Try again later if your verification email has not arrived.");
        }
        await signOut(auth);
        return;
    }
    if (!role) {
        await signOut(auth);
        throw new Error("This account has not been authorized to sign in.");
    }
    window.location.replace(rolePages[role]);
}

async function routeGoogleUser(user) {
    await routeUser(user);
}

function startGoogleLoginRedirect() {
    const state = crypto.randomUUID();
    const nonce = crypto.randomUUID();
    sessionStorage.setItem(googleLoginRequestKey, JSON.stringify({ state, nonce }));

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

async function finishGoogleLoginRedirect() {
    const response = new URLSearchParams(window.location.hash.slice(1));
    if (!response.has("id_token") && !response.has("error")) {
        return;
    }

    history.replaceState(history.state, "", window.location.pathname + window.location.search);

    try {
        const savedRequest = sessionStorage.getItem(googleLoginRequestKey);
        sessionStorage.removeItem(googleLoginRequestKey);
        const request = JSON.parse(savedRequest);
        if (!request || response.get("state") !== request.state) {
            throw new Error("Google sign-in could not be matched to this tab. Please try again.");
        }

        const idToken = response.get("id_token");
        if (response.has("error") || !idToken) {
            throw new Error("Google sign-in did not complete. Please try again.");
        }

        const payload = idToken.split(".")[1].replace(/-/g, "+").replace(/_/g, "/");
        const claims = JSON.parse(atob(payload));
        if (claims.nonce !== request.nonce || claims.aud !== googleWebClientId) {
            throw new Error("Google sign-in could not be verified. Please try again.");
        }

        const result = await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
        await routeGoogleUser(result.user);
    } catch (error) {
        console.error("Login failed:", error);
        alert(`Login failed: ${error.code || error.message}`);
        window.location.replace("studentLogIn.html");
    }
}

if (window.location.hash) {
    void finishGoogleLoginRedirect();
}

export const loginWithGoogle = async () => {
    const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) ||
        (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
    if (isIOS) {
        startGoogleLoginRedirect();
        return;
    }

    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account", hd: "stab.org" });

    try {
        const result = await signInWithPopup(auth, provider);
        await routeGoogleUser(result.user);
    } catch (error) {
        console.error("Login failed:", error);
        alert(`Login failed: ${error.code || error.message}`);
    }
};
window.loginWithGoogle = loginWithGoogle;

export const loginWithStudentPassword = async (email, password) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!emailPattern.test(normalizedEmail)) {
        alert("Please enter your email.");
        return;
    }
    try {
        const result = await signInWithEmailAndPassword(auth, normalizedEmail, password);
        await routeUser(result.user);
    } catch (error) {
        console.error("Login failed:", error);
        alert("Login failed. Check your email and password, or ask an administrator for access.");
    }
};
window.loginWithStudentPassword = loginWithStudentPassword;

window.resetSchoolPassword = async (email) => {
    const normalizedEmail = email.trim().toLowerCase();
    if (!emailPattern.test(normalizedEmail)) {
        alert("Enter your email first.");
        return;
    }
    try {
        await sendPasswordResetEmail(auth, normalizedEmail);
    } catch (error) {
        console.error("Password reset failed:", error.code);
        alert("Could not request a password link. Please contact an administrator.");
    }
};

export const checkLogin = (allowed = ["student", "teacher", "admin"]) => {
    onAuthStateChanged(auth, async (user) => {
        try {
            const role = await getRole(user, true);
            if (!allowed.includes(role)) {
                window.location.replace(role ? rolePages[role] : "studentLogIn.html");
            }
        } catch (error) {
            console.error("Access check failed:", error);
            window.location.replace("studentLogIn.html");
        }
    });
};

// Save both teams' scores in the games collection with the event name, grade, and category.
// Use Field for Field Day scores and Upper for Upper School scores.
export const addFieldScore = async function(white, maroon, event, grade) {
if (!(await isAllowedScoreUser(auth.currentUser, ["teacher", "admin"]))) throw new Error("Sign in with an authorized account first.");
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
if (!(await isAllowedScoreUser(auth.currentUser))) throw new Error("Sign in with an authorized account first.");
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
if (!(await isAllowedScoreUser(auth.currentUser, ["teacher", "admin"]))) throw new Error("Sign in with an authorized account first.");
const docRef = await addDoc(collection(db, "FieldEvents"), {
event: event
});

await loadEvents();

};

export const addUpperEvent = async function(event) {
if (!(await isAllowedScoreUser(auth.currentUser))) throw new Error("Sign in with an authorized account first.");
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
const loadEvents = async function() {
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

