import { collection, deleteDoc, doc, getDocs, limit, orderBy, query } from 'firebase/firestore';
import { db } from './firebase';

// نتائج واجبات الدروس التفاعلية (تكتبها الصفحات الثابتة في public/quran-kids، ولو بلا تسجيل دخول عبر رابط المشاركة)
export interface LessonHomeworkAnswer {
  q: string;
  a: string;
  ok: boolean | null;
}
export interface LessonHomework {
  id: string;
  page: string;
  pageTitle: string;
  hw: string;
  hwTitle: string;
  name: string;
  score: number;
  total: number;
  answers: LessonHomeworkAnswer[];
  shared: boolean;
  updatedAt: Date | null;
}

const COL = 'lessonHomework';

export const lessonHomeworkService = {
  async list(max = 500): Promise<LessonHomework[]> {
    const snap = await getDocs(query(collection(db, COL), orderBy('updatedAt', 'desc'), limit(max)));
    return snap.docs.map((d) => {
      const x = d.data() as any;
      return {
        id: d.id,
        page: x.page || '',
        pageTitle: x.pageTitle || '',
        hw: x.hw || '',
        hwTitle: x.hwTitle || '',
        name: x.name || '',
        score: Number(x.score) || 0,
        total: Number(x.total) || 0,
        answers: Array.isArray(x.answers) ? x.answers : [],
        shared: !!x.shared,
        updatedAt: x.updatedAt?.toDate ? x.updatedAt.toDate() : null
      };
    });
  },
  async remove(id: string) {
    await deleteDoc(doc(db, COL, id));
  }
};

// رمز رابط المشاركة لكل صفحة درس (نفس الحساب في public/quran-kids/access.js)
export function shareToken(pageId: string): string {
  const s = pageId + '|fz-share-2026';
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(36);
}

export function shareLink(href: string): string {
  const path = href.split('#')[0];
  const id = (path.split('/').pop() || 'index').replace(/\.html.*$/, '') || 'index';
  return `${window.location.origin}${path}?s=${shareToken(id)}`;
}
