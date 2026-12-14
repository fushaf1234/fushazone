import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Award, Check, Copy, Download, Edit3, Eye, EyeOff, KeyRound, Link as LinkIcon, Loader2, LogIn, Plus, Save, Star, Trash2, Upload, X
} from 'lucide-react';
import { eventsAdmin, eventsReady, EVENTS_ADMIN_EMAIL } from '../../services/firebaseEvents';
import {
  CertRecord, EventDoc, Registration, blankEvent, certUrl, certUrlNoCode, compressTemplate, eventUrl, eventsService, formatDate, renderCertificate
} from '../../services/eventsService';
import { copyText } from '../../utils/copyText';
import { xlsxBlob } from '../../utils/xlsx';

// الإدارة فقط: الورش والدورات، أكواد التفعيل، المسجّلون، ونشر التقييمات
export const AdminEvents: React.FC<{ isAr: boolean; onNotice: (m: string) => void }> = ({ isAr, onNotice }) => {
  const tr = (en: string, ar: string) => (isAr ? ar : en);
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [events, setEvents] = useState<EventDoc[]>([]);
  const [loading, setLoading] = useState(false);
  const [editing, setEditing] = useState<EventDoc | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);

  useEffect(() => eventsAdmin.onChange((u) => setAdmin(eventsAdmin.isIn(u))), []);

  const load = async () => {
    setLoading(true);
    try {
      setEvents(await eventsService.list());
    } catch {
      onNotice(tr('Could not load events. Make sure the events rules are published.', 'تعذّر تحميل الفعاليات. تأكدي من نشر قواعد قاعدة الفعاليات.'));
    }
    setLoading(false);
  };
  useEffect(() => {
    if (admin) load();
  }, [admin]);

  if (!eventsReady) {
    return (
      <div className="bg-white rounded-3xl p-6 border border-amber-300 text-sm text-gray-700">
        {tr('The events database is not connected yet. Send the Firebase settings of the new project (fushazone-events) so it can be linked.',
          'قاعدة الفعاليات لم تُربط بعد. أرسلي إعدادات مشروع Firebase الجديد (fushazone-events) ليتم ربطه.')}
      </div>
    );
  }
  if (admin === null) return <Loader2 className="w-6 h-6 animate-spin text-[#C9A04F] mx-auto" />;
  if (!admin) {
    return (
      <div className="bg-white rounded-3xl p-6 border border-[#C9A04F]/30 text-center space-y-3">
        <p className="text-sm text-gray-700">
          {tr(`Sign in to the events database with ${EVENTS_ADMIN_EMAIL}.`, `ادخلي إلى قاعدة الفعاليات بحساب ${EVENTS_ADMIN_EMAIL}.`)}
        </p>
        <button
          onClick={() => eventsAdmin.signIn().then((u) => !eventsAdmin.isIn(u) && (eventsAdmin.signOut(), onNotice(tr('This account is not allowed.', 'هذا الحساب غير مسموح.')))).catch(() => onNotice(tr('Sign-in was cancelled.', 'لم يكتمل الدخول.')))}
          className="px-5 py-2.5 rounded-xl bg-[#0B3B2C] text-[#F3E3B8] text-sm font-bold inline-flex items-center gap-2"
        >
          <LogIn className="w-4 h-4" /> {tr('Sign in with Google', 'الدخول بحساب Google')}
        </button>
      </div>
    );
  }

  if (editing) {
    return <EventEditor isAr={isAr} initial={editing} onCancel={() => setEditing(null)} onSaved={() => { setEditing(null); load(); onNotice(tr('Saved.', 'تم الحفظ.')); }} onNotice={onNotice} />;
  }

  return (
    <div className="space-y-4">
      <div className="bg-white rounded-3xl p-5 border border-[#C9A04F]/30 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-lg text-[#0B3B2C] flex items-center gap-2">
          <Award className="w-5 h-5 text-[#C9A04F]" /> {tr('Workshops, courses & certificates', 'الورش والدورات والشهادات')}
        </h2>
        <button onClick={() => setEditing(blankEvent())} className="px-4 py-2 rounded-xl bg-[#0B3B2C] text-[#F3E3B8] text-xs font-bold flex items-center gap-1.5">
          <Plus className="w-4 h-4" /> {tr('New workshop / course', 'ورشة / دورة جديدة')}
        </button>
      </div>
      {loading && <Loader2 className="w-6 h-6 animate-spin text-[#C9A04F] mx-auto" />}
      {!loading && events.length === 0 && <p className="text-sm text-gray-500 text-center">{tr('No events yet.', 'لا توجد فعاليات بعد.')}</p>}
      {events.map((ev) => (
        <EventCard
          key={ev.id}
          isAr={isAr}
          ev={ev}
          open={openId === ev.id}
          onToggle={() => setOpenId(openId === ev.id ? null : ev.id)}
          onEdit={() => setEditing(ev)}
          onChanged={load}
          onNotice={onNotice}
        />
      ))}
    </div>
  );
};

/* ------------------------------ بطاقة الفعالية ------------------------------ */
const EventCard: React.FC<{
  isAr: boolean; ev: EventDoc; open: boolean; onToggle: () => void; onEdit: () => void; onChanged: () => void; onNotice: (m: string) => void;
}> = ({ isAr, ev, open, onToggle, onEdit, onChanged, onNotice }) => {
  const tr = (en: string, ar: string) => (isAr ? ar : en);
  const [code, setCode] = useState('');
  const [regs, setRegs] = useState<Registration[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmDel, setConfirmDel] = useState('');
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  useEffect(() => {
    if (!open) return;
    eventsService.codes(ev.id).then((c) => setCode(c[0] || '')).catch(() => undefined);
    eventsService.registrations(ev.id).then(setRegs).catch(() => onNotice(tr('Could not load registrations.', 'تعذّر تحميل المسجّلين.')));
  }, [open, ev.id]);

  const copy = async (text: string, msg: string) => {
    await copyText(text);
    onNotice(msg);
  };
  const newCode = async () => {
    setBusy(true);
    try {
      const c = await eventsService.newCode(ev.id);
      setCode(c);
      onNotice(tr(`New activation code: ${c}`, `كود تفعيل جديد: ${c}`));
    } catch {
      onNotice(tr('Could not create the code.', 'تعذّر إنشاء الكود.'));
    }
    setBusy(false);
  };
  const toggleActive = async () => {
    await eventsService.save({ ...ev, active: !ev.active });
    onChanged();
  };
  const removeEvent = async () => {
    if (confirmDel !== 'event') return setConfirmDel('event');
    await eventsService.remove(ev.id);
    onChanged();
  };
  const exportXlsx = () => {
    if (!regs) return;
    const head = isAr
      ? ['الاسم', 'البريد', 'الواتساب', 'التقييم', 'الرأي', 'رقم الشهادة', 'تاريخ التسجيل']
      : ['Name', 'Email', 'WhatsApp', 'Rating', 'Opinion', 'Certificate', 'Registered'];
    const rows = regs.map((r) => [r.name, r.email, r.whatsapp, r.rating, r.review, r.serial || '', r.createdAt ? r.createdAt.toISOString().slice(0, 16).replace('T', ' ') : '']);
    const blob = xlsxBlob([head, ...rows], isAr ? 'المسجلون' : 'Registrations', isAr);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${ev.title.replace(/[\\/:*?"<>|]/g, '').slice(0, 60) || ev.id}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  };
  const saveRename = async (r: Registration) => {
    if (!renaming) return;
    try {
      const n = await eventsService.rename(r, renaming.name);
      setRegs((p) => (p || []).map((x) => (x.id === r.id ? { ...x, name: n } : x)));
      setRenaming(null);
      onNotice(tr('Name updated (registration, certificate and verification page).', 'تم تعديل الاسم (التسجيل والشهادة وصفحة التحقق).'));
    } catch {
      onNotice(tr('Could not update the name.', 'تعذّر تعديل الاسم.'));
    }
  };
  const delReg = async (r: Registration) => {
    if (confirmDel !== r.id) return setConfirmDel(r.id);
    try {
      await eventsService.removeRegistration(r);
      setRegs((p) => (p || []).filter((x) => x.id !== r.id));
      setConfirmDel('');
    } catch {
      onNotice(tr('Could not delete.', 'تعذّر الحذف.'));
    }
  };
  const togglePublish = async (r: Registration) => {
    try {
      await eventsService.publishReview(r, ev, !r.published);
      setRegs((p) => (p || []).map((x) => (x.id === r.id ? { ...x, published: !r.published } : x)));
    } catch {
      onNotice(tr('Could not update.', 'تعذّر التحديث.'));
    }
  };

  const certLink = ev.hold ? (code ? certUrl(ev.id, code) : '') : certUrlNoCode(ev.id);
  const btn = 'px-3 py-2 rounded-xl text-[11px] font-bold flex items-center gap-1.5 border';

  return (
    <div className="bg-white rounded-3xl border border-[#C9A04F]/30 shadow-sm">
      <button onClick={onToggle} className="w-full p-4 flex flex-wrap items-center gap-3 text-start">
        <span className="font-bold text-[#0B3B2C]">{ev.title}</span>
        <span className="text-[11px] text-gray-500">{formatDate(ev.date, isAr ? 'ar' : 'en')}</span>
        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#C9A04F]/15 text-[#7a5b1c]">{ev.kind === 'course' ? tr('Course', 'دورة') : tr('Workshop', 'ورشة')}</span>
        {ev.hold && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">{tr('Held until code', 'محجوبة حتى الكود')}</span>}
        {!ev.active && <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{tr('Registration closed', 'التسجيل مغلق')}</span>}
      </button>
      {open && (
        <div className="px-4 pb-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            <button onClick={() => copy(eventUrl(ev.id), tr('Registration link copied.', 'تم نسخ رابط التسجيل العادي.'))} className={`${btn} bg-[#0B3B2C] text-[#F3E3B8] border-[#0B3B2C]`}>
              <LinkIcon className="w-3.5 h-3.5" /> {tr('Copy registration link', 'نسخ رابط التسجيل العادي')}
            </button>
            {ev.hold && (
              <button onClick={newCode} disabled={busy} className={`${btn} border-[#C9A04F] text-[#7a5b1c]`}>
                <KeyRound className="w-3.5 h-3.5" /> {tr('Create activation code', 'إنشاء كود تفعيل')}
              </button>
            )}
            {certLink && (
              <button onClick={() => copy(certLink, tr('Certificate link copied.', 'تم نسخ رابط استلام الشهادة.'))} className={`${btn} border-[#0B3B2C] text-[#0B3B2C]`}>
                <Award className="w-3.5 h-3.5" /> {ev.hold ? tr('Copy certificate link (with code)', 'نسخ رابط استلام الشهادة مع الكود') : tr('Copy certificate link', 'نسخ رابط استلام الشهادة')}
              </button>
            )}
            <button onClick={onEdit} className={`${btn} border-gray-300 text-gray-700`}>
              <Edit3 className="w-3.5 h-3.5" /> {tr('Edit', 'تعديل')}
            </button>
            <button onClick={toggleActive} className={`${btn} border-gray-300 text-gray-700`}>
              {ev.active ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {ev.active ? tr('Close registration', 'إغلاق التسجيل') : tr('Open registration', 'فتح التسجيل')}
            </button>
            <button onClick={removeEvent} className={`${btn} border-red-200 text-red-600`}>
              <Trash2 className="w-3.5 h-3.5" /> {confirmDel === 'event' ? tr('Press again to delete', 'اضغطي مرة أخرى للحذف') : tr('Delete event', 'حذف الفعالية')}
            </button>
          </div>
          {ev.hold && (
            <p className="text-xs text-gray-600">
              {code ? (
                <>
                  {tr('Current activation code:', 'كود التفعيل الحالي:')} <b dir="ltr" className="font-mono text-[#0B3B2C]">{code}</b>
                </>
              ) : (
                tr('No activation code yet. Create one to get the certificate link.', 'لا يوجد كود تفعيل بعد. أنشئي كودًا ليظهر رابط استلام الشهادة.')
              )}
            </p>
          )}

          {/* المسجّلون */}
          <div className="rounded-2xl border border-gray-200 p-3 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold text-sm text-[#0B3B2C]">
                {tr('Registrations', 'المسجّلون')} {regs ? `(${regs.length})` : ''}
              </h3>
              <div className="flex flex-wrap gap-2">
                <button disabled={!regs?.length} onClick={() => copy(regs!.map((r) => r.email).join(', '), tr('Emails copied.', 'تم نسخ الإيميلات.'))} className={`${btn} border-gray-300 disabled:opacity-40`}>
                  <Copy className="w-3.5 h-3.5" /> {tr('Copy emails', 'نسخ الإيميلات')}
                </button>
                <button disabled={!regs?.length} onClick={() => copy(regs!.map((r) => r.whatsapp).join('\n'), tr('WhatsApp numbers copied.', 'تم نسخ أرقام الواتساب.'))} className={`${btn} border-gray-300 disabled:opacity-40`}>
                  <Copy className="w-3.5 h-3.5" /> {tr('Copy WhatsApp numbers', 'نسخ أرقام الواتساب')}
                </button>
                <button disabled={!regs?.length} onClick={exportXlsx} className={`${btn} border-gray-300 disabled:opacity-40`}>
                  <Download className="w-3.5 h-3.5" /> {tr('Download Excel', 'تحميل Excel')}
                </button>
              </div>
            </div>
            {!regs && <Loader2 className="w-5 h-5 animate-spin text-[#C9A04F] mx-auto" />}
            {regs && regs.length === 0 && <p className="text-xs text-gray-500">{tr('No registrations yet.', 'لا يوجد مسجّلون بعد.')}</p>}
            <div className="space-y-2">
              {regs?.map((r) => (
                <div key={r.id} className="rounded-xl bg-[#FAF7EF] border border-gray-200 p-3 text-xs space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {renaming?.id === r.id ? (
                      <>
                        <input value={renaming.name} onChange={(e) => setRenaming({ id: r.id, name: e.target.value })} className="px-2 py-1 rounded-lg border border-gray-300 text-xs flex-1 min-w-[160px]" />
                        <button onClick={() => saveRename(r)} className="p-1.5 rounded-lg bg-[#0B3B2C] text-[#F3E3B8]" title={tr('Save', 'حفظ')}>
                          <Save className="w-3.5 h-3.5" />
                        </button>
                        <button onClick={() => setRenaming(null)} className="p-1.5 rounded-lg border border-gray-300" title={tr('Cancel', 'إلغاء')}>
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </>
                    ) : (
                      <>
                        <b className="text-sm text-[#0B3B2C]">{r.name}</b>
                        <button onClick={() => setRenaming({ id: r.id, name: r.name })} className="p-1 rounded-lg hover:bg-white" title={tr('Edit name', 'تعديل الاسم')}>
                          <Edit3 className="w-3.5 h-3.5 text-gray-500" />
                        </button>
                      </>
                    )}
                    <span className="flex" dir="ltr">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <Star key={n} className={`w-3.5 h-3.5 ${n <= r.rating ? 'fill-[#C9A04F] text-[#C9A04F]' : 'text-gray-300'}`} />
                      ))}
                    </span>
                    {r.serial ? (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800" dir="ltr">{r.serial}</span>
                    ) : (
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-500">{tr('Certificate not received yet', 'لم يستلم الشهادة بعد')}</span>
                    )}
                  </div>
                  <div className="text-gray-600 flex flex-wrap gap-x-4 gap-y-1" dir="ltr">
                    <span>{r.email}</span>
                    <span>{r.whatsapp}</span>
                  </div>
                  {r.review && <p className="text-gray-800 whitespace-pre-wrap">{r.review}</p>}
                  <div className="flex flex-wrap gap-2 pt-1">
                    <button disabled={!r.review} onClick={() => togglePublish(r)} className={`${btn} ${r.published ? 'bg-emerald-600 text-white border-emerald-600' : 'border-gray-300'} disabled:opacity-40`}>
                      {r.published ? <Check className="w-3.5 h-3.5" /> : <Upload className="w-3.5 h-3.5" />}
                      {r.published ? tr('Published on the site', 'منشور في المنصة') : tr('Publish the review', 'نشر التقييم')}
                    </button>
                    <button onClick={() => delReg(r)} className={`${btn} border-red-200 text-red-600`}>
                      <Trash2 className="w-3.5 h-3.5" /> {confirmDel === r.id ? tr('Press again to delete', 'اضغطي مرة أخرى للحذف') : tr('Delete', 'حذف')}
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

/* ------------------------------ إنشاء/تعديل الفعالية وتصميم الشهادة ------------------------------ */
const EventEditor: React.FC<{ isAr: boolean; initial: EventDoc; onCancel: () => void; onSaved: () => void; onNotice: (m: string) => void }> = ({
  isAr, initial, onCancel, onSaved, onNotice
}) => {
  const tr = (en: string, ar: string) => (isAr ? ar : en);
  const [e, setE] = useState<EventDoc>(initial);
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const set = <K extends keyof EventDoc>(k: K, v: EventDoc[K]) => setE((p) => ({ ...p, [k]: v }));

  // معاينة التصميم (لا تُحفظ في القاعدة)
  const sample: CertRecord = useMemo(
    () => ({
      serial: 'FZ-0000-PREVIEW',
      eventId: e.id || 'preview',
      claimId: '',
      name: tr('Trainee name', 'اسم المتدرّب'),
      title: e.title || tr('Workshop title', 'عنوان الورشة'),
      titleEn: e.titleEn,
      date: e.date,
      trainer: e.trainer,
      trainerEn: e.trainerEn,
      issuedAt: e.date
    }),
    [e, isAr]
  );
  useEffect(() => {
    const t = setTimeout(() => {
      if (!canvasRef.current) return;
      renderCertificate(canvasRef.current, e, sample).then(() => setPreview(canvasRef.current!.toDataURL('image/jpeg', 0.8))).catch(() => setPreview(''));
    }, 300);
    return () => clearTimeout(t);
  }, [e, sample]);

  const save = async () => {
    if (e.title.trim().length < 3) return onNotice(tr('Write the title.', 'اكتبي العنوان.'));
    setBusy(true);
    try {
      await eventsService.save(e);
      onSaved();
    } catch {
      onNotice(tr('Could not save.', 'تعذّر الحفظ.'));
    }
    setBusy(false);
  };
  const upload = async (f?: File) => {
    if (!f) return;
    try {
      set('template', await compressTemplate(f));
    } catch {
      onNotice(tr('This image could not be used.', 'تعذّر استخدام هذه الصورة.'));
    }
  };

  const inp = 'w-full px-3 py-2 rounded-xl border border-gray-300 text-xs bg-white focus:outline-none focus:ring-1 focus:ring-[#C9A04F]';
  const lbl = 'block text-[11px] font-bold text-gray-600 mb-1';

  return (
    <div className="bg-white rounded-3xl p-5 border border-[#C9A04F]/30 shadow-sm space-y-5">
      <div className="flex items-center justify-between">
        <h2 className="font-bold text-lg text-[#0B3B2C]">{initial.id ? tr('Edit event', 'تعديل الفعالية') : tr('New workshop / course', 'ورشة / دورة جديدة')}</h2>
        <button onClick={onCancel} className="text-xs font-bold text-gray-600 flex items-center gap-1">
          <X className="w-4 h-4" /> {tr('Back', 'رجوع')}
        </button>
      </div>
      <div className="grid sm:grid-cols-2 gap-3">
        <div>
          <label className={lbl}>{tr('Type', 'النوع')}</label>
          <select value={e.kind} onChange={(x) => set('kind', x.target.value as any)} className={inp}>
            <option value="workshop">{tr('Workshop', 'ورشة')}</option>
            <option value="course">{tr('Course', 'دورة')}</option>
          </select>
        </div>
        <div>
          <label className={lbl}>{tr('Date', 'التاريخ')}</label>
          <input type="date" value={e.date} onChange={(x) => set('date', x.target.value)} className={inp} />
        </div>
        <div>
          <label className={lbl}>{tr('Title (Arabic)', 'العنوان (عربي)')}</label>
          <input value={e.title} onChange={(x) => set('title', x.target.value)} className={inp} />
        </div>
        <div>
          <label className={lbl}>{tr('Title (English, optional)', 'العنوان (إنجليزي، اختياري)')}</label>
          <input value={e.titleEn} onChange={(x) => set('titleEn', x.target.value)} className={inp} dir="ltr" />
        </div>
        <div>
          <label className={lbl}>{tr('Trainer name (Arabic)', 'اسم المدرّبة (عربي)')}</label>
          <input value={e.trainer} onChange={(x) => set('trainer', x.target.value)} className={inp} />
        </div>
        <div>
          <label className={lbl}>{tr('Trainer name (English, optional)', 'اسم المدرّبة (إنجليزي، اختياري)')}</label>
          <input value={e.trainerEn} onChange={(x) => set('trainerEn', x.target.value)} className={inp} dir="ltr" />
        </div>
        <div>
          <label className={lbl}>{tr('Certificate title (Arabic)', 'عنوان الشهادة (عربي)')}</label>
          <input value={e.certTitle} onChange={(x) => set('certTitle', x.target.value)} className={inp} />
        </div>
        <div>
          <label className={lbl}>{tr('Certificate title (English)', 'عنوان الشهادة (إنجليزي)')}</label>
          <input value={e.certTitleEn} onChange={(x) => set('certTitleEn', x.target.value)} className={inp} dir="ltr" />
        </div>
      </div>

      <div className="rounded-2xl border border-gray-200 p-4 space-y-3">
        <h3 className="font-bold text-sm text-[#0B3B2C]">{tr('Certificate design', 'تصميم الشهادة')}</h3>
        {!e.template ? (
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs text-gray-600">{tr('Ready design colour:', 'لون التصميم الجاهز:')}</span>
            {(['green', 'burgundy', 'navy'] as const).map((th) => (
              <button key={th} onClick={() => set('theme', th)} className={`px-3 py-1.5 rounded-xl text-[11px] font-bold border-2 ${e.theme === th ? 'border-[#C9A04F]' : 'border-transparent'}`} style={{ background: th === 'green' ? '#0B3B2C' : th === 'burgundy' ? '#6B1F2E' : '#12305A', color: '#F3E3B8' }}>
                {th === 'green' ? tr('Green', 'أخضر') : th === 'burgundy' ? tr('Burgundy', 'عنابي') : tr('Navy', 'كحلي')}
              </button>
            ))}
          </div>
        ) : (
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className={lbl}>{tr('Name position (top → bottom)', 'موضع الاسم (من الأعلى للأسفل)')}: {e.nameY}%</label>
              <input type="range" min={10} max={90} value={e.nameY} onChange={(x) => set('nameY', Number(x.target.value))} className="w-full" />
            </div>
            <div>
              <label className={lbl}>{tr('Name colour', 'لون الاسم')}</label>
              <input type="color" value={e.nameColor} onChange={(x) => set('nameColor', x.target.value)} />
            </div>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <label className="px-3 py-2 rounded-xl text-[11px] font-bold border border-gray-300 cursor-pointer flex items-center gap-1.5">
            <Upload className="w-3.5 h-3.5" /> {tr('Use my own template image (optional)', 'استخدام صورة قالب خاص بي (اختياري)')}
            <input type="file" accept="image/*" className="hidden" onChange={(x) => upload(x.target.files?.[0])} />
          </label>
          {e.template && (
            <button onClick={() => set('template', '')} className="px-3 py-2 rounded-xl text-[11px] font-bold border border-gray-300">
              {tr('Back to the ready design', 'الرجوع للتصميم الجاهز')}
            </button>
          )}
        </div>
        <canvas ref={canvasRef} className="hidden" />
        {preview && <img src={preview} alt="" className="w-full rounded-xl border border-gray-200" />}
        <p className="text-[11px] text-gray-500">{tr('Preview only: the name and serial number here are examples.', 'معاينة فقط: الاسم والرقم هنا للتوضيح.')}</p>
      </div>

      <label className="flex items-center gap-2 text-sm font-bold text-[#0B3B2C]">
        <input type="checkbox" checked={e.hold} onChange={(x) => set('hold', x.target.checked)} className="w-4 h-4" />
        {tr('Hold the certificate until the activation code', 'حجب الشهادة حتى كود التفعيل')}
      </label>
      <label className="flex items-center gap-2 text-sm font-bold text-[#0B3B2C]">
        <input type="checkbox" checked={e.active} onChange={(x) => set('active', x.target.checked)} className="w-4 h-4" />
        {tr('Registration open', 'التسجيل مفتوح')}
      </label>

      <button onClick={save} disabled={busy} className="w-full py-3 rounded-xl bg-[#0B3B2C] text-[#F3E3B8] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
        {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />} {tr('Save', 'حفظ')}
      </button>
    </div>
  );
};
