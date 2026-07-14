import { initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { config } from "./config";

let app: FirebaseApp | null = null;
let auth: Auth | null = null;

/** Inicializa Firebase solo si hay apiKey configurada. */
export function getFirebaseAuth(): Auth | null {
  if (!config.firebase.apiKey) return null;
  if (!app) {
    app = initializeApp(config.firebase);
    auth = getAuth(app);
  }
  return auth;
}
