// Configuración de tu proyecto Firebase (agenda-gastos)
import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyDFnL_5_gxdOhGrclMhDnDPjJnZYRDr2RE",
  authDomain: "agenda-gastos-fc8a7.firebaseapp.com",
  projectId: "agenda-gastos-fc8a7",
  storageBucket: "agenda-gastos-fc8a7.firebasestorage.app",
  messagingSenderId: "440333594099",
  appId: "1:440333594099:web:3c62e6e9e1ef20ed3b7686"
};

const app = initializeApp(firebaseConfig);

// Dejamos "db" disponible globalmente para que script.js lo use
window.db = getFirestore(app);
