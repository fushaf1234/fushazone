import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from 'firebase/firestore';

// مشروع Firebase منفصل للورش والمعسكرات والشهادات:
// ضغط الزوار في الفعاليات لا يستهلك حصة المنصة الأساسية (الطالبات والواجبات)
const eventsConfig = {
  apiKey: 'AIzaSyBiG5RcrdRi2lxsKxUnqnFT00FY8M6-G1o',
  authDomain: 'fushazone-events.firebaseapp.com',
  projectId: 'fushazone-events',
  storageBucket: 'fushazone-events.firebasestorage.app',
  messagingSenderId: '807174770145',
  appId: '1:807174770145:web:213660d5679673bfeb16a0'
};

export const EVENTS_ADMIN_EMAIL = 'fushazone@gmail.com';

const eventsApp = getApps().find((a) => a.name === 'events') || initializeApp(eventsConfig, 'events');

let fs: Firestore;
try {
  fs = initializeFirestore(eventsApp, { experimentalForceLongPolling: true });
} catch {
  fs = getFirestore(eventsApp);
}
export const eventsDb = fs;
export const eventsAuth = getAuth(eventsApp);

export const eventsAdmin = {
  isIn: (u: User | null = eventsAuth.currentUser) => !!u && (u.email || '').toLowerCase() === EVENTS_ADMIN_EMAIL,
  async signIn() {
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account', login_hint: EVENTS_ADMIN_EMAIL });
    const r = await signInWithPopup(eventsAuth, p);
    return r.user;
  },
  signOut: () => signOut(eventsAuth),
  onChange: (cb: (u: User | null) => void) => onAuthStateChanged(eventsAuth, cb)
};
