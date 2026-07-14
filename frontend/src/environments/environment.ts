export const environment = {
  production: false,
  /** En dev, el proxy de Angular reescribe /api → API :3001 */
  apiUrl: '/api',
  /** SSE: mismo host dev (proxy /stream) */
  sseUrl: '/stream',
  firebase: {
    apiKey: 'AIzaSyB2WVASOV79NA5QQ8jRjc7_emCiEhHfC9Y',
    authDomain: 'edevcore-base-sort.firebaseapp.com',
    projectId: 'edevcore-base-sort',
    storageBucket: 'edevcore-base-sort.firebasestorage.app',
    messagingSenderId: '256653698143',
    appId: '1:256653698143:web:c81967c6c53d634ed2a7ea',
    measurementId: 'G-JR9JGDNH19',
  },
};
