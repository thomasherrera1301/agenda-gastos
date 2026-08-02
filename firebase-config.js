// Configuración de tu proyecto Firebase
// IMPORTANTE: reemplazá estos valores por los de TU PROPIO proyecto de Firebase.
// Podés crear uno gratis en https://console.firebase.google.com/
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "TU_API_KEY_ACA",
  authDomain: "tu-proyecto.firebaseapp.com",
  projectId: "tu-proyecto",
  storageBucket: "tu-proyecto.firebasestorage.app",
  messagingSenderId: "000000000000",
  appId: "1:000000000000:web:0000000000000000000000"
};

const app = initializeApp(firebaseConfig);

// Dejamos "db" disponible globalmente para que script.js lo use
window.db = getFirestore(app);