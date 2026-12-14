import { initializeApp, getApps } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, onAuthStateChanged, User } from 'firebase/auth';
import { initializeFirestore, getFirestore, Firestore } from 'firebase/firestore';

// مشروع Firebase منفصل للورش والدورات والشهادات (fushazone-events):
// ضغط الزوار في الفعاليات لا يستهلك حصة المنصة الأساسية
export const eventsConfig = {
  apiKey: '',
  authDomain: '',
  projectId: '',
  storageBucket: '',
  messagingSenderId: '',
  appId: ''
};

// بريد الإدارة الوحيد الذي يدير الفعاليات (نفسه في قواعد firestore.events.rules)
export const EVENTS_ADMIN_EMAIL = 'fushazone@gmail.com';

// قبل إضافة إعدادات المشروع تبقى الفعاليات متوقفة
export const eventsReady = !!eventsConfig.apiKey && !!eventsConfig.projectId;

const eventsApp = eventsReady ? getApps().find((a) => a.name === 'events') || initializeApp(eventsConfig, 'events') : null;

let fs: Firestore | null = null;
if (eventsApp) {
  try {
    fs = initializeFirestore(eventsApp, { experimentalForceLongPolling: true });
  } catch {
    fs = getFirestore(eventsApp);
  }
}
export const eventsDb = fs as Firestore;
export const eventsAuth = eventsApp ? getAuth(eventsApp) : (null as any);

export const eventsAdmin = {
  isIn: (u: User | null = eventsAuth?.currentUser || null) => !!u && (u.email || '').toLowerCase() === EVENTS_ADMIN_EMAIL,
  async signIn() {
    const p = new GoogleAuthProvider();
    p.setCustomParameters({ prompt: 'select_account', login_hint: EVENTS_ADMIN_EMAIL });
    const r = await signInWithPopup(eventsAuth, p);
    return r.user;
  },
  signOut: () => signOut(eventsAuth),
  onChange: (cb: (u: User | null) => void) => (eventsAuth ? onAuthStateChanged(eventsAuth, cb) : (cb(null), () => undefined))
};
