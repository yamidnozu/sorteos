/**
 * Configuración del front.
 * La URL de la API se inyecta en build time (Vite) — al cambiar de local → VPS
 * solo hay que actualizar VITE_API_URL y redeployar el hosting.
 */
export const config = {
  apiUrl: (import.meta.env.VITE_API_URL || "").replace(/\/$/, ""),
  firebase: {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY ?? "",
    authDomain:
      import.meta.env.VITE_FIREBASE_AUTH_DOMAIN ??
      "edevcore-base-sort.firebaseapp.com",
    projectId:
      import.meta.env.VITE_FIREBASE_PROJECT_ID ?? "edevcore-base-sort",
    storageBucket:
      import.meta.env.VITE_FIREBASE_STORAGE_BUCKET ??
      "edevcore-base-sort.firebasestorage.app",
    messagingSenderId:
      import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID ?? "",
    appId: import.meta.env.VITE_FIREBASE_APP_ID ?? "",
    measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID ?? "",
  },
} as const;

export function apiPath(path: string): string {
  const p = path.startsWith("/") ? path : `/${path}`;
  // En dev con proxy, VITE_API_URL=/api → /api/health
  if (!config.apiUrl) return p;
  return `${config.apiUrl}${p}`;
}
