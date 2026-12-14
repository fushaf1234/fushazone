import {
  collection, deleteDoc, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch
} from 'firebase/firestore';
import { eventsDb as db, eventsReady } from './firebaseEvents';
import { drawQR } from './qr';

/* ------------------------------------------------------------------------------------ */
/*  الورش والدورات والشهادات — مشروع Firebase منفصل (fushazone-events)                    */
/*  events/{id}               إعدادات الفعالية وتصميم الشهادة (قراءة عامة، كتابة للإدارة)   */
/*  codes/{eventId}_{CODE}    أكواد التفعيل (لا يمكن سردها، يُتحقق من الكود بكتابته)        */
/*  regs/{eventId}_e_{email}  بيانات التسجيل الخاصة: البريد والواتساب والتقييم (الإدارة فقط) */
/*  claims/{نفس المعرّف}      الاسم ورقم الشهادة (يقرؤه صاحب البريد ليستلم شهادته)          */
/*  certs/{serial}            بيانات التحقق العامة: الاسم والفعالية والتاريخ                */
/*  public_reviews/{id}       التقييمات المنشورة في صفحة المنصة                              */
/* ------------------------------------------------------------------------------------ */

export type EventKind = 'workshop' | 'course';
export type CertTheme = 'green' | 'burgundy' | 'navy';

export interface EventDoc {
  id: string;
  kind: EventKind;
  title: string;
  titleEn: string;
  date: string; // YYYY-MM-DD
  trainer: string;
  trainerEn: string;
  certTitle: string;
  certTitleEn: string;
  theme: CertTheme;
  template: string; // صورة قالب خاص (اختياري) — data URL
  nameY: number; // موضع الاسم على القالب الخاص ٪ من الارتفاع
  nameColor: string;
  hold: boolean; // حجب الشهادة حتى كود التفعيل
  active: boolean; // التسجيل مفتوح
  createdAt: string;
}

export interface Registration {
  id: string;
  eventId: string;
  name: string;
  email: string;
  whatsapp: string;
  rating: number;
  review: string;
  createdAt: Date | null;
  serial?: string;
  nameEdits?: number;
  published?: boolean;
}

export interface Claim {
  eventId: string;
  name: string;
  serial: string;
  certAt: string;
  nameEdits: number;
  code: string;
}

export interface CertRecord {
  serial: string;
  eventId: string;
  claimId: string;
  name: string;
  title: string;
  titleEn: string;
  date: string;
  trainer: string;
  trainerEn: string;
  issuedAt: string;
}

export interface PublicReview {
  id: string;
  name: string;
  rating: number;
  review: string;
  eventTitle: string;
  eventTitleEn: string;
  createdAt: string;
}

export const MAX_NAME_EDITS = 2;

const need = () => {
  if (!eventsReady) throw new Error('events-not-ready');
};

const rid = (n: number) => {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const a = new Uint32Array(n);
  crypto.getRandomValues(a);
  return Array.from(a, (v) => chars[v % chars.length]).join('');
};
export const newSerial = () => `FZ-${new Date().getFullYear()}-${rid(6)}`;
const newEventId = () => `EV${rid(7)}`;

export const normEmail = (e: string) => String(e || '').trim().toLowerCase();
export const isEmail = (e: string) => /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(normEmail(e));
// معرّف التسجيل: نفس الحساب في قواعد Firestore
export const regId = (eventId: string, email: string) => `${eventId}_e_${normEmail(email).replace(/[^a-z0-9]/g, '_')}`;

const todayIso = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

const origin = () => window.location.origin;
export const eventUrl = (id: string) => `${origin()}/#/event/${id}`;
export const certUrl = (id: string, code: string) => `${origin()}/#/event/${id}?code=${encodeURIComponent(code)}`;
export const certUrlNoCode = (id: string) => `${origin()}/#/event/${id}?cert=1`;
export const verifyUrl = (serial: string) => `${origin()}/#/verify/${serial}`;

export const formatDate = (iso: string, lang: 'ar' | 'en') => {
  if (!iso) return '';
  const [y, m, d] = iso.split('-').map(Number);
  const date = new Date(y, (m || 1) - 1, d || 1);
  return lang === 'ar'
    ? date.toLocaleDateString('ar-EG-u-nu-latn', { year: 'numeric', month: 'long', day: 'numeric' })
    : date.toLocaleDateString('en-GB', { year: 'numeric', month: 'long', day: 'numeric' });
};

export const kindAr = (k: EventKind) => (k === 'course' ? 'دورة' : 'ورشة');
export const kindEn = (k: EventKind) => (k === 'course' ? 'course' : 'workshop');

export const blankEvent = (): EventDoc => ({
  id: '',
  kind: 'workshop',
  title: '',
  titleEn: '',
  date: todayIso(),
  trainer: '',
  trainerEn: '',
  certTitle: 'شهادة حضور',
  certTitleEn: 'Certificate of Attendance',
  theme: 'green',
  template: '',
  nameY: 50,
  nameColor: '#0B3B2C',
  hold: true,
  active: true,
  createdAt: ''
});

const fromEvent = (id: string, x: any): EventDoc => ({ ...blankEvent(), ...x, id });

/* ------------------------------ الإدارة ------------------------------ */
export const eventsService = {
  async list(): Promise<EventDoc[]> {
    need();
    const snap = await getDocs(collection(db, 'events'));
    return snap.docs.map((d) => fromEvent(d.id, d.data())).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  },
  async get(id: string): Promise<EventDoc | null> {
    need();
    const s = await getDoc(doc(db, 'events', id));
    return s.exists() ? fromEvent(s.id, s.data()) : null;
  },
  async save(e: EventDoc): Promise<string> {
    need();
    const id = e.id || newEventId();
    const clean = (v: string, n: number) => String(v || '').trim().slice(0, n);
    await setDoc(doc(db, 'events', id), {
      kind: e.kind === 'course' ? 'course' : 'workshop',
      title: clean(e.title, 150),
      titleEn: clean(e.titleEn, 150),
      date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) ? e.date : todayIso(),
      trainer: clean(e.trainer, 80),
      trainerEn: clean(e.trainerEn, 80),
      certTitle: clean(e.certTitle, 60) || 'شهادة حضور',
      certTitleEn: clean(e.certTitleEn, 60),
      theme: ['green', 'burgundy', 'navy'].includes(e.theme) ? e.theme : 'green',
      template: e.template || '',
      nameY: Math.max(10, Math.min(90, Number(e.nameY) || 50)),
      nameColor: /^#[0-9a-f]{6}$/i.test(e.nameColor) ? e.nameColor : '#0B3B2C',
      hold: !!e.hold,
      active: e.active !== false,
      createdAt: e.createdAt || new Date().toISOString()
    });
    return id;
  },
  async remove(id: string) {
    need();
    await deleteDoc(doc(db, 'events', id));
  },
  async codes(eventId: string): Promise<string[]> {
    need();
    const snap = await getDocs(query(collection(db, 'codes'), where('eventId', '==', eventId)));
    return snap.docs.map((d) => d.data() as any).sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt))).map((x) => x.code);
  },
  async newCode(eventId: string): Promise<string> {
    need();
    const code = 'FZ' + rid(5);
    await setDoc(doc(db, 'codes', `${eventId}_${code}`), { eventId, code, createdAt: new Date().toISOString() });
    return code;
  },
  async registrations(eventId: string): Promise<Registration[]> {
    need();
    const [r, c, p] = await Promise.all([
      getDocs(query(collection(db, 'regs'), where('eventId', '==', eventId))),
      getDocs(query(collection(db, 'claims'), where('eventId', '==', eventId))),
      getDocs(collection(db, 'public_reviews'))
    ]);
    const claims = new Map(c.docs.map((d) => [d.id, d.data() as Claim]));
    const pub = new Set(p.docs.map((d) => d.id));
    return r.docs
      .map((d) => {
        const x = d.data() as any;
        const cl = claims.get(d.id);
        return {
          id: d.id,
          eventId: x.eventId,
          name: x.name,
          email: x.email,
          whatsapp: x.whatsapp,
          rating: Number(x.rating) || 0,
          review: x.review || '',
          createdAt: x.createdAt?.toDate ? x.createdAt.toDate() : null,
          serial: cl?.serial || '',
          nameEdits: cl?.nameEdits || 0,
          published: pub.has(d.id)
        } as Registration;
      })
      .sort((a, b) => (b.createdAt?.getTime() || 0) - (a.createdAt?.getTime() || 0));
  },
  async rename(r: Registration, name: string): Promise<string> {
    need();
    const n = name.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (n.length < 3) throw new Error('name');
    const b = writeBatch(db);
    b.update(doc(db, 'regs', r.id), { name: n });
    b.update(doc(db, 'claims', r.id), { name: n });
    if (r.serial) b.update(doc(db, 'certs', r.serial), { name: n });
    await b.commit();
    return n;
  },
  async removeRegistration(r: Registration) {
    need();
    const b = writeBatch(db);
    b.delete(doc(db, 'regs', r.id));
    b.delete(doc(db, 'claims', r.id));
    b.delete(doc(db, 'public_reviews', r.id));
    if (r.serial) b.delete(doc(db, 'certs', r.serial));
    await b.commit();
  },
  async publishReview(r: Registration, ev: EventDoc, on: boolean) {
    need();
    if (!on) return deleteDoc(doc(db, 'public_reviews', r.id));
    await setDoc(doc(db, 'public_reviews', r.id), {
      name: r.name,
      rating: r.rating,
      review: r.review,
      eventTitle: ev.title,
      eventTitleEn: ev.titleEn || '',
      createdAt: new Date().toISOString()
    });
  }
};

/* ------------------------------ الصفحات العامة ------------------------------ */
export const publicEvents = {
  async event(id: string): Promise<EventDoc | null> {
    need();
    const s = await getDoc(doc(db, 'events', id));
    return s.exists() ? fromEvent(s.id, s.data()) : null;
  },
  async claim(eventId: string, email: string): Promise<Claim | null> {
    need();
    const s = await getDoc(doc(db, 'claims', regId(eventId, email)));
    return s.exists() ? (s.data() as Claim) : null;
  },
  async codeOk(eventId: string, code: string): Promise<boolean> {
    need();
    const c = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c.length < 4) return false;
    return (await getDoc(doc(db, 'codes', `${eventId}_${c}`))).exists();
  },
  // تسجيل بلا حساب: يعيد 'ok' أو 'exists' (البريد مسجّل من قبل)
  async register(ev: EventDoc, p: { name: string; email: string; whatsapp: string; rating: number; review: string }): Promise<'ok' | 'exists'> {
    need();
    const email = normEmail(p.email);
    const id = regId(ev.id, email);
    if ((await getDoc(doc(db, 'claims', id))).exists()) return 'exists';
    const name = p.name.trim().replace(/\s+/g, ' ').slice(0, 80);
    const b = writeBatch(db);
    b.set(doc(db, 'regs', id), {
      eventId: ev.id,
      name,
      email,
      whatsapp: p.whatsapp.trim().slice(0, 30),
      rating: Math.min(5, Math.max(1, Math.round(p.rating))),
      review: p.review.trim().slice(0, 1500),
      createdAt: serverTimestamp()
    });
    b.set(doc(db, 'claims', id), { eventId: ev.id, name, serial: '', certAt: '', nameEdits: 0, code: '' });
    await b.commit();
    return 'ok';
  },
  // استلام الشهادة: يصدرها مرة واحدة (بالكود إن كانت محجوبة) ثم يعيدها دائمًا
  async issue(ev: EventDoc, email: string, code: string): Promise<CertRecord> {
    need();
    const id = regId(ev.id, email);
    const cs = await getDoc(doc(db, 'claims', id));
    if (!cs.exists()) throw new Error('not-registered');
    const cl = cs.data() as Claim;
    if (cl.serial) {
      const c = await this.cert(cl.serial);
      if (c) return c;
    }
    const c = String(code || '').trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 20);
    for (let attempt = 0; attempt < 4; attempt++) {
      const serial = newSerial();
      const issuedAt = todayIso();
      const cert: CertRecord = {
        serial,
        eventId: ev.id,
        claimId: id,
        name: cl.name,
        title: ev.title,
        titleEn: ev.titleEn,
        date: ev.date,
        trainer: ev.trainer,
        trainerEn: ev.trainerEn,
        issuedAt
      };
      const b = writeBatch(db);
      b.update(doc(db, 'claims', id), { serial, certAt: issuedAt, code: c });
      b.set(doc(db, 'certs', serial), cert);
      try {
        await b.commit();
        return cert;
      } catch (e) {
        // نادرًا: الرقم التسلسلي مستخدم، نجرّب رقمًا آخر
        if (attempt === 3) throw e;
      }
    }
    throw new Error('issue-failed');
  },
  async cert(serial: string): Promise<CertRecord | null> {
    need();
    const s = await getDoc(doc(db, 'certs', serial));
    return s.exists() ? (s.data() as CertRecord) : null;
  },
  // المتدرب يصحّح اسمه بنفسه (مرتان كحد أقصى): الاسم في التسجيل والشهادة وصفحة التحقق
  async selfRename(ev: EventDoc, email: string, cert: CertRecord, name: string): Promise<{ name: string; edits: number }> {
    need();
    const n = name.trim().replace(/\s+/g, ' ').slice(0, 80);
    if (n.length < 3) throw new Error('name');
    const id = regId(ev.id, email);
    const cs = await getDoc(doc(db, 'claims', id));
    const edits = Number((cs.data() as any)?.nameEdits) || 0;
    if (edits >= MAX_NAME_EDITS) throw new Error('limit');
    const b = writeBatch(db);
    b.update(doc(db, 'claims', id), { name: n, nameEdits: edits + 1 });
    b.update(doc(db, 'regs', id), { name: n });
    b.update(doc(db, 'certs', cert.serial), { name: n });
    await b.commit();
    return { name: n, edits: edits + 1 };
  },
  async reviews(): Promise<PublicReview[]> {
    need();
    const snap = await getDocs(collection(db, 'public_reviews'));
    return snap.docs
      .map((d) => ({ id: d.id, ...(d.data() as any) } as PublicReview))
      .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  }
};

/* ------------------------------ رسم الشهادة ------------------------------ */
const THEMES: Record<CertTheme, { main: string; gold: string; bg: string; soft: string }> = {
  green: { main: '#0B3B2C', gold: '#C9A04F', bg: '#FBF7EC', soft: '#F1E6C8' },
  burgundy: { main: '#6B1F2E', gold: '#C9A04F', bg: '#FCF6F0', soft: '#F2E1D3' },
  navy: { main: '#12305A', gold: '#C9A04F', bg: '#F8F8F3', soft: '#E4E8EF' }
};

const loadImage = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('template-load-failed'));
    img.src = src;
  });

const AR = `'Amiri', 'Tajawal', serif`;
const ARS = `'Tajawal', Tahoma, Arial, sans-serif`;
const EN = `'Cinzel', Georgia, serif`;
const ENS = `'Plus Jakarta Sans', Arial, sans-serif`;

export const renderCertificate = async (canvas: HTMLCanvasElement, ev: EventDoc, cert: CertRecord) => {
  try {
    await Promise.all(['700 60px Amiri', '700 40px Tajawal', '700 40px Cinzel', '600 30px "Plus Jakarta Sans"'].map((f) => (document as any).fonts?.load(f)));
  } catch {
    /* الخط الاحتياطي */
  }
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const fit = (text: string, font: (px: number) => string, px: number, maxW: number) => {
    let p = px;
    ctx.font = font(p);
    while (ctx.measureText(text).width > maxW && p > 12) {
      p -= 2;
      ctx.font = font(p);
    }
    return p;
  };
  const write = (text: string, x: number, y: number, font: (px: number) => string, px: number, color: string, maxW: number) => {
    if (!text) return;
    fit(text, font, px, maxW);
    ctx.fillStyle = color;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.direction = /[؀-ۿ]/.test(text) ? 'rtl' : 'ltr';
    ctx.fillText(text, x, y);
  };

  // قالب خاص: الصورة + الاسم + التاريخ + الرقم + QR
  if (ev.template) {
    const img = await loadImage(ev.template);
    canvas.width = img.naturalWidth;
    canvas.height = img.naturalHeight;
    const W = canvas.width;
    const H = canvas.height;
    ctx.drawImage(img, 0, 0, W, H);
    write(cert.name, W / 2, (ev.nameY / 100) * H, (p) => `700 ${p}px ${AR}`, W * 0.05, ev.nameColor, W * 0.8);
    write(`${formatDate(cert.date, 'ar')}  •  ${cert.serial}`, W / 2, H * 0.92, (p) => `600 ${p}px ${ARS}`, W * 0.016, ev.nameColor, W * 0.7);
    drawQR(ctx, verifyUrl(cert.serial), W * 0.04, H * 0.78, W * 0.09, ev.nameColor);
    return;
  }

  // التصميم الجاهز (عربي + إنجليزي) — A4 أفقي
  const W = 2000;
  const H = 1414;
  canvas.width = W;
  canvas.height = H;
  const t = THEMES[ev.theme] || THEMES.green;

  ctx.fillStyle = t.bg;
  ctx.fillRect(0, 0, W, H);
  // زخرفة هندسية خفيفة في الخلفية
  ctx.save();
  ctx.globalAlpha = 0.05;
  ctx.strokeStyle = t.main;
  ctx.lineWidth = 2;
  for (let x = 0; x < W; x += 90) {
    for (let y = 0; y < H; y += 90) {
      ctx.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (Math.PI / 4) * k;
        const r = k % 2 ? 18 : 30;
        const px = x + 45 + r * Math.cos(a);
        const py = y + 45 + r * Math.sin(a);
        if (k === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.stroke();
    }
  }
  ctx.restore();
  // إطار مزدوج
  ctx.strokeStyle = t.main;
  ctx.lineWidth = 26;
  ctx.strokeRect(40, 40, W - 80, H - 80);
  ctx.strokeStyle = t.gold;
  ctx.lineWidth = 6;
  ctx.strokeRect(78, 78, W - 156, H - 156);
  ctx.lineWidth = 2;
  ctx.strokeRect(94, 94, W - 188, H - 188);
  // زوايا ذهبية
  const corner = (cx: number, cy: number, sx: number, sy: number) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(sx, sy);
    ctx.fillStyle = t.gold;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(110, 0);
    ctx.lineTo(0, 110);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = t.main;
    ctx.beginPath();
    ctx.arc(34, 34, 14, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };
  corner(94, 94, 1, 1);
  corner(W - 94, 94, -1, 1);
  corner(94, H - 94, 1, -1);
  corner(W - 94, H - 94, -1, -1);

  // الشعار النصي
  write('فصحى زون', W / 2, 190, (p) => `700 ${p}px ${AR}`, 56, t.main, 600);
  write('FUSHA ZONE', W / 2, 250, (p) => `700 ${p}px ${EN}`, 26, t.gold, 600);
  // عنوان الشهادة
  write(ev.certTitle || 'شهادة حضور', W / 2, 360, (p) => `700 ${p}px ${AR}`, 110, t.main, W * 0.7);
  write((ev.certTitleEn || '').toUpperCase(), W / 2, 450, (p) => `700 ${p}px ${EN}`, 42, t.gold, W * 0.7);
  // تُمنح إلى
  write('تُمنح هذه الشهادة إلى', W / 2, 545, (p) => `500 ${p}px ${ARS}`, 38, '#4B5563', W * 0.6);
  write('This certificate is proudly presented to', W / 2, 598, (p) => `500 ${p}px ${ENS}`, 26, '#6B7280', W * 0.6);
  // الاسم
  write(cert.name, W / 2, 715, (p) => `700 ${p}px ${AR}`, 112, t.main, W * 0.78);
  ctx.strokeStyle = t.gold;
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(W * 0.27, 800);
  ctx.lineTo(W * 0.73, 800);
  ctx.stroke();
  // الفعالية
  write(`تقديرًا لحضور ${kindAr(ev.kind)}: «${cert.title}»`, W / 2, 875, (p) => `600 ${p}px ${ARS}`, 44, '#1F2937', W * 0.8);
  if (cert.titleEn) write(`for attending the ${kindEn(ev.kind)}: “${cert.titleEn}”`, W / 2, 940, (p) => `500 ${p}px ${ENS}`, 30, '#4B5563', W * 0.8);

  // التاريخ والمدرّبة
  const by = 1105;
  write(formatDate(cert.date, 'ar'), W * 0.72, by, (p) => `700 ${p}px ${ARS}`, 36, t.main, 520);
  write(formatDate(cert.date, 'en'), W * 0.72, by + 50, (p) => `500 ${p}px ${ENS}`, 26, '#4B5563', 520);
  write('التاريخ  •  Date', W * 0.72, by + 105, (p) => `600 ${p}px ${ARS}`, 24, t.gold, 520);
  if (cert.trainer || cert.trainerEn) {
    write(cert.trainer || cert.trainerEn, W * 0.42, by, (p) => `700 ${p}px ${AR}`, 40, t.main, 520);
    if (cert.trainerEn && cert.trainer) write(cert.trainerEn, W * 0.42, by + 50, (p) => `500 ${p}px ${ENS}`, 26, '#4B5563', 520);
    write('المدرّبة  •  Trainer', W * 0.42, by + 105, (p) => `600 ${p}px ${ARS}`, 24, t.gold, 520);
  }
  // QR والرقم التسلسلي
  drawQR(ctx, verifyUrl(cert.serial), 150, 1000, 200, t.main);
  write(cert.serial, 250, 1235, (p) => `700 ${p}px ${ENS}`, 24, t.main, 300);
  write('للتحقق امسح الرمز  •  Scan to verify', W / 2, 1290, (p) => `500 ${p}px ${ARS}`, 22, '#6B7280', W * 0.6);
};

// ضغط صورة القالب الخاص لتناسب مستند Firestore
export const compressTemplate = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      let w = Math.min(2400, img.naturalWidth);
      for (let attempt = 0; attempt < 8; attempt++) {
        const h = Math.round((img.naturalHeight / img.naturalWidth) * w);
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d')!;
        ctx.fillStyle = '#fff';
        ctx.fillRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        for (const q of [0.9, 0.82, 0.74, 0.66]) {
          const d = c.toDataURL('image/jpeg', q);
          if (d.length <= 900000) return resolve(d);
        }
        w = Math.round(w * 0.85);
      }
      reject(new Error('template-too-large'));
    };
    img.onerror = () => reject(new Error('image-read-failed'));
    img.src = url;
  });
