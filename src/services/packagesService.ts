import { collection, deleteDoc, doc, getDocs, setDoc, writeBatch } from 'firebase/firestore';
import { db } from './firebase';

/* ------------------------------------------------------------------ */
/*  الباقات والأسعار: تُدار بالكامل من لوحة الإدارة (مجموعة packages)  */
/* ------------------------------------------------------------------ */

export type ProgramId = 'combo' | 'arabic' | 'conversation' | 'quran' | 'kids' | 'single';

export const PROGRAMS: { id: ProgramId; ar: string; en: string }[] = [
  { id: 'combo', ar: 'العربية والقرآن معًا', en: 'Arabic & Quran Together' },
  { id: 'arabic', ar: 'اللغة العربية (فُصحى)', en: 'Arabic Language (Fusha)' },
  { id: 'conversation', ar: 'المحادثات التفاعلية لتنمية اللغة', en: 'Interactive Conversation for Language Development' },
  { id: 'quran', ar: 'القرآن الكريم والتجويد', en: 'Quran & Tajweed' },
  { id: 'kids', ar: 'العربية والقرآن للأطفال', en: 'Arabic & Quran for Kids' },
  { id: 'single', ar: 'تقييم المستوى', en: 'Level Assessment' }
];

export interface PricePackage {
  id: string;
  program: ProgramId;
  titleAr: string;
  titleEn: string;
  descAr?: string;
  descEn?: string;
  sessionsPerMonth?: number; // 0 أو فارغ = جلسة منفردة
  minutes?: number;
  individualPrice?: number; // للمتعلم الواحد
  groupPrice?: number; // لكل طالب في المجموعة (شهريًا)
  individualOriginal?: number; // السعر قبل الخصم (يُشطب)
  groupOriginal?: number;
  offer?: boolean; // يظهر في فقاعة «العرض الحالي»
  offerBadgeAr?: string; // مثل: خصم 30%
  offerBadgeEn?: string;
  offerMonths?: number; // مدة السعر المخفّض بالأشهر من بداية الاشتراك (فارغ = شهران)
  unit: 'month' | 'session' | 'hour';
  free?: boolean;
  featured?: boolean;
  order: number;
  active: boolean;
  updatedAt?: string;
}

const clean = <T extends object>(obj: T): T => JSON.parse(JSON.stringify(obj));

/** مدة العرض: السعر المخفّض لأول أشهر الاشتراك فقط (الافتراضي شهران) */
export const offerMonthsOf = (p: PricePackage): number => (p.offerMonths && p.offerMonths > 0 ? p.offerMonths : 2);
const monthsAr = (n: number) => (n === 1 ? 'شهر واحد' : n === 2 ? 'شهرين' : n <= 10 ? `${n} أشهر` : `${n} شهرًا`);
export const offerDurationNote = (p: PricePackage, ar: boolean): string => {
  const n = offerMonthsOf(p);
  return ar
    ? `السعر المخفّض لأول ${monthsAr(n)} فقط من الاشتراك، ثم يعود السعر العادي.`
    : `Discounted price for the first ${n === 1 ? 'month' : `${n} months`} of the subscription only, then the regular price applies.`;
};

// الباقات التي اعتمدتها الإدارة (تُضاف بضغطة زر من لوحة الإدارة عندما تكون القائمة فارغة، ثم تُعدَّل من هناك)
// الباقات التي اعتمدتها الإدارة (ديسمبر 2026) — تُطبَّق بضغطة زر من لوحة الإدارة، ثم تُعدَّل من هناك
export const APPROVED_PACKAGES: Omit<PricePackage, 'updatedAt'>[] = [
  {
    id: 'arabic-quran-offer',
    program: 'combo',
    titleAr: 'عرض العربية + القرآن',
    titleEn: 'Arabic + Quran Bundle',
    descAr: 'الباقة الشهرية للغة العربية مع باقة القرآن الكريم معًا بسعر أقل: دراسة أكاديمية للعربية مع التلاوة والتجويد والتفسير وضبط مخارج الحروف.',
    descEn: 'The monthly Arabic package and the Quran package together for less: academic Arabic study with recitation, Tajweed, tafsir and correct pronunciation.',
    individualPrice: 260,
    individualOriginal: 300,
    groupPrice: 170,
    groupOriginal: 200,
    unit: 'month',
    offer: false,
    offerBadgeAr: 'وفّر 40$',
    offerBadgeEn: 'Save $40',
    featured: true,
    order: 0,
    active: true
  },
  {
    id: 'arabic-flex',
    program: 'arabic',
    titleAr: 'الباقة الشهرية للغة العربية',
    titleEn: 'Monthly Arabic Package',
    descAr: 'دراسة أكاديمية شاملة للعربية الفصحى: مخارج الحروف وسلامة النطق، والمحادثة، والقواعد والإملاء، والقراءة والكتابة، وجماليات اللغة وبلاغتها. كل الدروس متاحة أونلاين على المنصة، مع ألعاب تفاعلية، وواجبات إلكترونية تُصحَّح فورًا، وتقارير متابعة، وشهادة إتمام موثّقة برمز تحقق.',
    descEn: 'A complete academic Fusha Arabic program: correct pronunciation of letters, speaking, grammar and spelling, reading and writing, and the beauty and eloquence of the language. All lessons are online on the platform, with interactive games, instantly corrected online homework, progress reports, and a completion certificate verified by a QR code.',
    sessionsPerMonth: 8,
    minutes: 50,
    individualPrice: 180,
    groupPrice: 120,
    unit: 'month',
    featured: true,
    order: 1,
    active: true
  },
  {
    id: 'conversation-single',
    program: 'arabic',
    titleAr: 'حصة عربية منفردة',
    titleEn: 'Single Arabic Lesson',
    descAr: 'حصة واحدة في اللغة العربية الفصحى، تُحجز وتُدفع منفردة دون اشتراك شهري.',
    descEn: 'One Fusha Arabic lesson, booked and paid on its own without a monthly subscription.',
    minutes: 50,
    individualPrice: 25,
    unit: 'session',
    order: 2,
    active: true
  },
  {
    id: 'conversation-pack',
    program: 'conversation',
    titleAr: 'باقة المحادثة بالعربية الفصحى',
    titleEn: 'Fusha Arabic Conversation Package',
    descAr: 'تعتمد كليًّا على الحديث بالعربية الفصحى: نقاش موضوعات دينية وثقافية وأدبية وشعرية، لبناء الطلاقة والثقة في التعبير.',
    descEn: 'Based entirely on speaking Fusha Arabic: discussing religious, cultural, literary and poetic topics to build fluency and confidence.',
    sessionsPerMonth: 6,
    minutes: 50,
    individualPrice: 110,
    groupPrice: 75,
    unit: 'month',
    order: 3,
    active: true
  },
  {
    id: 'quran-full',
    program: 'quran',
    titleAr: 'باقة القرآن الكريم الشهرية',
    titleEn: 'Monthly Quran Package',
    descAr: 'تلاوة وحفظ مع أحكام التجويد، وضبط مخارج الحروف، وشرح معاني الآيات وتفسيرها.',
    descEn: 'Recitation and memorization with Tajweed rules, correct pronunciation of letters, and explanation and tafsir of the verses.',
    sessionsPerMonth: 8,
    minutes: 40,
    individualPrice: 120,
    groupPrice: 80,
    unit: 'month',
    featured: true,
    order: 4,
    active: true
  },
  {
    id: 'single-session',
    program: 'quran',
    titleAr: 'حصة قرآن منفردة',
    titleEn: 'Single Quran Lesson',
    descAr: 'حصة قرآن وتجويد فردية واحدة، تُدفع للحصة دون اشتراك شهري.',
    descEn: 'One private Quran & Tajweed lesson, paid per lesson without a monthly subscription.',
    minutes: 40,
    individualPrice: 18,
    unit: 'session',
    order: 5,
    active: true
  },
  {
    id: 'level-assessment',
    program: 'single',
    titleAr: 'تقييم المستوى',
    titleEn: 'Level Assessment',
    descAr: 'جلسة مجانية لتحديد مستوى الطالب في العربية أو التلاوة قبل التسجيل.',
    descEn: 'A free session to find the student’s level in Arabic or Quran recitation before enrolling.',
    unit: 'session',
    free: true,
    order: 6,
    active: true
  }
];

/** هل تختلف الباقات المحفوظة عن الأسعار المعتمدة؟ */
export const differsFromApproved = (list: PricePackage[]) =>
  APPROVED_PACKAGES.some((a) => {
    const p = list.find((x) => x.id === a.id);
    // يظهر زر التطبيق ما دامت أي باقة معتمدة ناقصة أو مختلفة، ويختفي بعد الضغط عليه
    return (
      !p ||
      (p.individualPrice !== a.individualPrice || p.groupPrice !== a.groupPrice || p.sessionsPerMonth !== a.sessionsPerMonth ||
        p.individualOriginal !== a.individualOriginal || p.groupOriginal !== a.groupOriginal || p.titleAr !== a.titleAr || p.descAr !== a.descAr)
    );
  });

export const packagesService = {
  async list(): Promise<PricePackage[]> {
    const snap = await getDocs(collection(db, 'packages'));
    return snap.docs
      .map((d) => ({ ...(d.data() as any), id: d.id } as PricePackage))
      .sort((a, b) => (a.order || 0) - (b.order || 0));
  },

  async save(p: PricePackage): Promise<void> {
    await setDoc(doc(db, 'packages', p.id), clean({ ...p, updatedAt: new Date().toISOString() }));
  },

  async remove(id: string): Promise<void> {
    await deleteDoc(doc(db, 'packages', id));
  },

  // يطبّق الأسعار والنصوص المعتمدة على الباقات المعتمدة (يستبدلها كاملة)
  async applyApproved(): Promise<number> {
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    APPROVED_PACKAGES.forEach((p) => batch.set(doc(db, 'packages', p.id), clean({ ...p, updatedAt: now })));
    await batch.commit();
    return APPROVED_PACKAGES.length;
  },

  // يضيف الباقات المعتمدة الناقصة فقط، ولا يغيّر ما عدّلته الإدارة
  async addApproved(existingIds: string[] = []): Promise<number> {
    const missing = APPROVED_PACKAGES.filter((p) => !existingIds.includes(p.id));
    if (!missing.length) return 0;
    const batch = writeBatch(db);
    const now = new Date().toISOString();
    missing.forEach((p) => batch.set(doc(db, 'packages', p.id), clean({ ...p, updatedAt: now })));
    await batch.commit();
    return missing.length;
  }
};

export const programName = (id: ProgramId, isAr: boolean) => {
  const p = PROGRAMS.find((x) => x.id === id);
  return p ? (isAr ? p.ar : p.en) : '';
};

// نوع الاشتراك: شهري، أو حصة بحصة
export const billingLabel = (p: PricePackage, isAr: boolean) =>
  p.free ? (isAr ? 'مجانًا' : 'Free') : p.unit === 'month' ? (isAr ? 'اشتراك شهري' : 'Monthly subscription') : isAr ? 'حصة بحصة' : 'Pay per lesson';

export const unitLabel = (u: PricePackage['unit'], isAr: boolean) =>
  u === 'month' ? (isAr ? 'شهريًا' : 'per month') : u === 'hour' ? (isAr ? 'للساعة' : 'per hour') : isAr ? 'للجلسة' : 'per session';
