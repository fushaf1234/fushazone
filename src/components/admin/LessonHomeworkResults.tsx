import React, { useEffect, useMemo, useState } from 'react';
import { ClipboardList, RefreshCw, Trash2, ChevronDown, ChevronUp } from 'lucide-react';
import { LessonHomework, lessonHomeworkService } from '../../services/lessonHomeworkService';

// نتائج واجبات الدروس التفاعلية: تظهر للإدارة والمعلمة
export const LessonHomeworkResults: React.FC<{ isAr: boolean; onNotice?: (m: string) => void }> = ({ isAr, onNotice }) => {
  const tr = (en: string, ar: string) => (isAr ? ar : en);
  const [rows, setRows] = useState<LessonHomework[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState('');
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setErr('');
    try {
      setRows(await lessonHomeworkService.list());
    } catch (e: any) {
      setErr(e?.code === 'permission-denied'
        ? tr('No permission. Publish the latest Firestore rules first.', 'لا توجد صلاحية. انشري قواعد Firestore الأخيرة أولًا.')
        : tr('Could not load the results.', 'تعذّر تحميل النتائج.'));
    }
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const shown = useMemo(() => {
    const q = search.trim();
    return q ? rows.filter((r) => r.name.includes(q) || r.hwTitle.includes(q) || r.pageTitle.includes(q)) : rows;
  }, [rows, search]);

  const del = async (id: string) => {
    if (!window.confirm(tr('Delete this result?', 'حذف هذه النتيجة؟'))) return;
    try {
      await lessonHomeworkService.remove(id);
      setRows((p) => p.filter((r) => r.id !== id));
      onNotice?.(tr('Deleted.', 'تم الحذف.'));
    } catch {
      onNotice?.(tr('Could not delete.', 'تعذّر الحذف.'));
    }
  };

  const fmt = (d: Date | null) => (d ? d.toLocaleString(isAr ? 'ar-EG' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' }) : '');

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#C9A04F]/30 shadow-sm space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-lg text-[#0B3B2C] flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-[#C9A04F]" />
          {tr('Homework results', 'نتائج الواجبات')}
        </h2>
        <div className="flex items-center gap-2">
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tr('Search by name or lesson', 'ابحثي بالاسم أو الدرس')}
            className="px-3 py-2 rounded-xl border border-gray-300 text-xs"
          />
          <button onClick={load} className="p-2 rounded-xl border border-gray-200 hover:bg-gray-50" title={tr('Refresh', 'تحديث')}>
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>
      <p className="text-xs text-gray-500">
        {tr('Every time a student presses “Check my answers” in a lesson, the result appears here, including students who opened a shared link.',
          'كل مرة يضغط فيها الطالب «تحقّق من إجاباتي» في درس، تظهر نتيجته هنا، ومنهم من فتح رابط مشاركة.')}
      </p>
      {loading && <p className="text-sm text-gray-500">{tr('Loading…', 'جارٍ التحميل…')}</p>}
      {err && <p className="text-sm text-red-600">{err}</p>}
      {!loading && !err && shown.length === 0 && <p className="text-sm text-gray-500">{tr('No results yet.', 'لا توجد نتائج بعد.')}</p>}
      <div className="space-y-2">
        {shown.map((r) => {
          const isOpen = open === r.id;
          const pct = r.total ? Math.round((r.score / r.total) * 100) : null;
          return (
            <div key={r.id} className="rounded-2xl border border-gray-200 bg-[#FAF7EF]">
              <button onClick={() => setOpen(isOpen ? null : r.id)} className="w-full flex flex-wrap items-center gap-3 p-3 text-start">
                <span className="font-bold text-sm text-[#0B3B2C] min-w-[110px]">{r.name}</span>
                <span className="text-xs text-gray-600 flex-1">{r.pageTitle} — {r.hwTitle}</span>
                {r.shared && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#C9A04F]/20 text-[#7a5b1c]">{tr('Shared link', 'رابط مشاركة')}</span>}
                <span className={`text-xs font-bold px-2 py-0.5 rounded-full ${pct === null ? 'bg-gray-100 text-gray-600' : pct >= 80 ? 'bg-emerald-100 text-emerald-800' : pct >= 50 ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-700'}`}>
                  {r.total ? `${r.score} / ${r.total}` : tr('Open answers', 'إجابات مفتوحة')}
                </span>
                <span className="text-[11px] text-gray-500">{fmt(r.updatedAt)}</span>
                {isOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              </button>
              {isOpen && (
                <div className="px-3 pb-3 space-y-2">
                  {r.answers.map((a, i) => (
                    <div key={i} className={`rounded-xl p-2 text-xs border ${a.ok === true ? 'bg-emerald-50 border-emerald-200' : a.ok === false ? 'bg-red-50 border-red-200' : 'bg-white border-gray-200'}`}>
                      {a.q && <div className="font-bold text-gray-700">{a.q}</div>}
                      <div className="text-gray-900 whitespace-pre-wrap">{a.a || <span className="text-gray-400">{tr('(empty)', '(فارغ)')}</span>} {a.ok === true ? '✓' : a.ok === false ? '✗' : ''}</div>
                    </div>
                  ))}
                  <button onClick={() => del(r.id)} className="text-xs text-red-600 flex items-center gap-1 mt-1">
                    <Trash2 className="w-3.5 h-3.5" /> {tr('Delete', 'حذف')}
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
