// Firebase SDK v10 (ES Modules via CDN with graceful offline fallback)
// Configuration provided for project: alll-a09ae
const firebaseConfig = {
  apiKey: "AIzaSyDG58qbGTuY8olCjebnCUfpWG_LKUQMmI0",
  authDomain: "alll-a09ae.firebaseapp.com",
  projectId: "alll-a09ae",
  storageBucket: "alll-a09ae.firebasestorage.app",
  messagingSenderId: "332587579688",
  appId: "1:332587579688:web:e2444bbae66e4717f0f81d",
  measurementId: "G-5YHBYQL9CZ"
};

// Cloudinary Configuration
const CLOUDINARY_CONFIG = {
  cloudName: "zmcu4oem",
  uploadPreset: "ml_default",
  uploadUrl: "https://api.cloudinary.com/v1_1/zmcu4oem/image/upload"
};

const unavailable = () => {
  throw new Error("Firebase SDK unavailable");
};

let app = null;
let auth = null;
let db = null;
let signInWithEmailAndPassword = unavailable;
let onAuthStateChanged = (_auth, cb) => {
  if (typeof cb === "function") cb(null);
  return () => {};
};
let signOut = async () => {};
let collection = unavailable;
let doc = unavailable;
let getDocs = async () => ({ empty: true, docs: [] });
let getDoc = async () => ({ exists: () => false, data: () => null });
let setDoc = unavailable;
let addDoc = unavailable;
let updateDoc = unavailable;
let deleteDoc = unavailable;
let query = unavailable;
let where = unavailable;
let orderBy = unavailable;
let limit = unavailable;

try {
  const [appMod, authMod, fsMod] = await Promise.race([
    Promise.all([
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js"),
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js"),
      import("https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js")
    ]),
    new Promise((_, reject) => setTimeout(() => reject(new Error("Firebase SDK timeout")), 4500))
  ]);

  app = appMod.initializeApp(firebaseConfig);
  auth = authMod.getAuth(app);
  db = fsMod.getFirestore(app);

  ({ signInWithEmailAndPassword, onAuthStateChanged, signOut } = authMod);
  ({
    collection, doc, getDocs, getDoc, setDoc, addDoc, updateDoc, deleteDoc, query, where, orderBy, limit
  } = fsMod);
} catch (err) {
  console.warn("Firebase SDK failed to load, running in offline/local mode:", err);
}

export {
  app,
  auth,
  db,
  CLOUDINARY_CONFIG,
  signInWithEmailAndPassword,
  onAuthStateChanged,
  signOut,
  collection,
  doc,
  getDocs,
  getDoc,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  orderBy,
  limit
};

