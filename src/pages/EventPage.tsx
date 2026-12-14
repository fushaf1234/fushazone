import React, { useEffect, useRef, useState } from 'react';
import { ArrowRight, Award, CheckCircle2, Download, FileText, Loader2, Pencil, Star, ShieldCheck } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { eventsReady } from '../services/firebaseEvents';
import {
  CertRecord, EventDoc, MAX_NAME_EDITS, formatDate, isEmail, kindAr, kindEn, normEmail, publicEvents, renderCertificate, verifyUrl
} from '../services/eventsService';
import { canvasToPdfBlob } from '../utils/imagePdf';

// صفحة الورشة/الدورة العامة:
// #/event/ID           تسجيل فقط (بلا شهادة وبلا مربع كود)
// #/event/ID?code=XXX  استلام الشهادة بالبريد (ومن لم يسجّل يسجّل ثم تظهر شهادته)
// #/event/ID?cert=1    مثل السابق للفعاليات غير المحجوبة
export const EventPage: React.FC<{ eventId: string; params: string; navigate: (r: string) => void }> = ({ eventId, params, navigate }) => {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const tr = (en: string, ar: string) => (isAr ? ar : en);
  const qs = new URLSearchParams(params || '');
  const code = (qs.get('code') || '').trim().toUpperCase();
  const certMode = !!code || qs.get('cert') === '1';

  const [ev, setEv] = useState<EventDoc | null>(null);
  const [loading, setLoading] = useState(true);
  const [stage, setStage] = useState<'form' | 'done' | 'email' | 'notReg' | 'cert' | 'badCode'>(certMode ? 'email' : 'form');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [already, setAlready] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState(() => {
    try {
      return localStorage.getItem(`fz_ev_email_${eventId}`) || '';
    } catch {
      return '';
    }
  });
  const [whatsapp, setWhatsapp] = useState('');
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');

  const [cert, setCert] = useState<CertRecord | null>(null);
  const [img, setImg] = useState('');
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [edits, setEdits] = useState(0);
  const [editMsg, setEditMsg] = useState('');

  useEffect(() => {
    if (!eventsReady) {
      setLoading(false);
      return;
    }
    publicEvents
      .event(eventId)
      .then(setEv)
      .catch(() => setEv(null))
      .finally(() => setLoading(false));
  }, [eventId]);

  // رسم الشهادة كلما تغيّرت
  useEffect(() => {
    if (!cert || !ev || !canvasRef.current) return;
    renderCertificate(canvasRef.current, ev, cert).then(() => setImg(canvasRef.current!.toDataURL('image/jpeg', 0.9))).catch(() => setImg(''));
  }, [cert, ev]);

  const remember = (e: string) => {
    try {
      localStorage.setItem(`fz_ev_email_${eventId}`, normEmail(e));
    } catch {
      /* ignore */
    }
  };

  const showCert = async () => {
    if (!ev) return;
    const c = await publicEvents.issue(ev, email, code);
    const cl = await publicEvents.claim(ev.id, email);
    setEdits(cl?.nameEdits || 0);
    setCert(c);
    setStage('cert');
  };

  const validForm = () => {
    if (name.trim().replace(/\s+/g, ' ').length < 3) return tr('Please write your full name as it should appear on the certificate.', 'اكتب اسمك الكامل كما تريده في الشهادة.');
    if (!isEmail(email)) return tr('Please write a valid email.', 'اكتب بريدًا إلكترونيًا صحيحًا.');
    if (whatsapp.replace(/[^0-9]/g, '').length < 6) return tr('Please write your WhatsApp number.', 'اكتب رقم الواتساب.');
    if (!rating) return tr('Please rate with the stars.', 'اختر تقييمك بالنجوم.');
    return '';
  };

  const submitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ev) return;
    const v = validForm();
    if (v) return setErr(v);
    setErr('');
    setBusy(true);
    try {
      const r = await publicEvents.register(ev, { name, email, whatsapp, rating, review });
      remember(email);
      if (certMode) await showCert();
      else {
        setAlready(r === 'exists');
        setStage('done');
      }
    } catch (x: any) {
      setErr(tr('Registration failed. Check your connection and try again.', 'تعذّر التسجيل، تأكّد من الإنترنت وحاول مرة أخرى.'));
    }
    setBusy(false);
  };

  const submitEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ev) return;
    if (!isEmail(email)) return setErr(tr('Please write a valid email.', 'اكتب بريدًا إلكترونيًا صحيحًا.'));
    setErr('');
    setBusy(true);
    try {
      if (ev.hold && !(await publicEvents.codeOk(ev.id, code))) {
        setStage('badCode');
      } else {
        const cl = await publicEvents.claim(ev.id, email);
        remember(email);
        if (!cl) {
          if (!ev.active) setErr(tr('Registration for this event is closed.', 'التسجيل في هذه الفعالية مغلق.'));
          else setStage('notReg');
        } else await showCert();
      }
    } catch {
      setErr(tr('Something went wrong. Check your connection and try again.', 'حدث خطأ، تأكّد من الإنترنت وحاول مرة أخرى.'));
    }
    setBusy(false);
  };

  const saveName = async () => {
    if (!ev || !cert) return;
    setEditMsg('');
    setBusy(true);
    try {
      const r = await publicEvents.selfRename(ev, email, cert, newName);
      setEdits(r.edits);
      setCert({ ...cert, name: r.name });
      setEditOpen(false);
      setEditMsg(tr('Your name has been updated on the certificate and the verification page ✅', 'تم تعديل اسمك في الشهادة وصفحة التحقق ✅'));
    } catch (x: any) {
      setEditMsg(
        x?.message === 'name'
          ? tr('Please write your full name.', 'اكتب اسمك الكامل.')
          : x?.message === 'limit'
            ? tr('You have used both name corrections.', 'استخدمت مرّتي التعديل المتاحتين.')
            : tr('Could not update the name. Try again.', 'تعذّر تعديل الاسم، حاول مرة أخرى.')
      );
    }
    setBusy(false);
  };

  const fileBase = cert ? `FushaZone-Certificate-${cert.serial}` : 'certificate';
  const downloadBlob = (blob: Blob, nameFile: string) => {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = nameFile;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  };
  const downloadPng = () => canvasRef.current?.toBlob((b) => b && downloadBlob(b, `${fileBase}.png`), 'image/png');
  const downloadPdf = () => canvasRef.current && downloadBlob(canvasToPdfBlob(canvasRef.current), `${fileBase}.pdf`);

  const inputCls = 'w-full px-4 py-3 rounded-xl border border-gray-300 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#C9A04F]';
  const evTitle = ev ? (isAr ? ev.title : ev.titleEn || ev.title) : '';

  const back = (
    <button onClick={() => navigate('home')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B3B2C] hover:underline">
      <ArrowRight className={`w-4 h-4 ${isAr ? '' : 'rotate-180'}`} />
      {tr('Back to home', 'الرجوع للرئيسية')}
    </button>
  );

  const registerForm = (
    <form onSubmit={submitForm} className="space-y-4">
      <div>
        <label className="block text-xs font-bold text-gray-700 mb-1">{tr('Full name (exactly as on the certificate)', 'الاسم الكامل (كما يُكتب في الشهادة)')}</label>
        <input value={name} onChange={(e) => setName(e.target.value)} className={inputCls} maxLength={80} />
      </div>
      <div>
        <label className="block text-xs font-bold text-gray-700 mb-1">{tr('Email', 'البريد الإلكتروني')}</label>
        <input value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} dir="ltr" type="email" maxLength={150} />
      </div>
      <div>
        <label className="block text-xs font-bold text-gray-700 mb-1">{tr('WhatsApp number', 'رقم الواتساب')}</label>
        <input value={whatsapp} onChange={(e) => setWhatsapp(e.target.value)} className={inputCls} dir="ltr" inputMode="tel" maxLength={30} placeholder="+966…" />
      </div>
      <div>
        <label className="block text-xs font-bold text-gray-700 mb-1">{tr('Your rating', 'تقييمك')}</label>
        <div className="flex gap-1" dir="ltr">
          {[1, 2, 3, 4, 5].map((n) => (
            <button type="button" key={n} onClick={() => setRating(n)} aria-label={`${n}`}>
              <Star className={`w-8 h-8 ${n <= rating ? 'fill-[#C9A04F] text-[#C9A04F]' : 'text-gray-300'}`} />
            </button>
          ))}
        </div>
      </div>
      <div>
        <label className="block text-xs font-bold text-gray-700 mb-1">{tr('Your opinion', 'رأيك')}</label>
        <textarea value={review} onChange={(e) => setReview(e.target.value)} className={`${inputCls} min-h-[100px]`} maxLength={1500} />
      </div>
      {err && <p className="text-sm text-red-600 font-semibold">{err}</p>}
      <button disabled={busy} className="w-full py-3 rounded-xl bg-[#0B3B2C] text-[#F3E3B8] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
        {busy && <Loader2 className="w-4 h-4 animate-spin" />}
        {tr('Register', 'تسجيل')}
      </button>
    </form>
  );

  return (
    <div className="min-h-[75vh] bg-[#FAF7EF] py-10">
      <div className="max-w-2xl mx-auto px-4 space-y-5">
        {back}
        {loading ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-8 h-8 animate-spin text-[#C9A04F]" />
          </div>
        ) : !eventsReady || !ev ? (
          <div className="bg-white rounded-3xl p-8 text-center border border-gray-200">
            <p className="font-bold text-[#0B3B2C]">{tr('This event was not found.', 'لم نجد هذه الفعالية.')}</p>
          </div>
        ) : (
          <div className="bg-white rounded-3xl p-6 sm:p-8 border border-[#C9A04F]/30 shadow-md space-y-6">
            <div className="text-center space-y-1">
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-3 py-1 rounded-full bg-[#C9A04F]/15 text-[#7a5b1c]">
                <Award className="w-3.5 h-3.5" />
                {isAr ? kindAr(ev.kind) : kindEn(ev.kind).replace(/^./, (c) => c.toUpperCase())}
              </span>
              <h1 className="font-serif-luxury font-bold text-2xl text-[#0B3B2C]">{evTitle}</h1>
              <p className="text-xs text-gray-500">
                {formatDate(ev.date, isAr ? 'ar' : 'en')}
                {(ev.trainer || ev.trainerEn) && ` • ${tr('Trainer', 'المدرّبة')}: ${isAr ? ev.trainer || ev.trainerEn : ev.trainerEn || ev.trainer}`}
              </p>
            </div>

            {/* الرابط العادي: تسجيل فقط */}
            {stage === 'form' &&
              (ev.active ? (
                registerForm
              ) : (
                <p className="text-center text-sm font-bold text-gray-600">{tr('Registration for this event is closed.', 'التسجيل في هذه الفعالية مغلق.')}</p>
              ))}
            {stage === 'done' && (
              <div className="text-center space-y-3 py-6">
                <CheckCircle2 className="w-14 h-14 text-emerald-600 mx-auto" />
                {already && <p className="text-sm font-bold text-[#0B3B2C]">{tr('This email was already registered.', 'هذا البريد مسجّل من قبل.')}</p>}
                <p className="text-lg font-bold text-[#0B3B2C] leading-relaxed">
                  {ev.hold
                    ? tr('Thank you, registration completed successfully ✅ The activation code will be sent to you within two days at most.', 'شكرًا لكم، تم التسجيل بنجاح ✅ سيتم إرسال كود التفعيل لكم في مدة أقصاها يومان')
                    : tr('Thank you, registration completed successfully ✅ The certificate link will be sent to you within two days at most.', 'شكرًا لكم، تم التسجيل بنجاح ✅ سيتم إرسال رابط الشهادة لكم في مدة أقصاها يومان')}
                </p>
              </div>
            )}

            {/* رابط الشهادة: البريد فقط */}
            {stage === 'email' && (
              <form onSubmit={submitEmail} className="space-y-4">
                <p className="text-sm text-gray-700 text-center">{tr('Write the email you registered with to receive your certificate.', 'اكتب البريد الذي سجّلت به لتظهر شهادتك.')}</p>
                <input value={email} onChange={(e) => setEmail(e.target.value)} className={inputCls} dir="ltr" type="email" placeholder="name@example.com" />
                {err && <p className="text-sm text-red-600 font-semibold">{err}</p>}
                <button disabled={busy} className="w-full py-3 rounded-xl bg-[#0B3B2C] text-[#F3E3B8] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-60">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {tr('Show my certificate', 'إظهار شهادتي')}
                </button>
              </form>
            )}
            {stage === 'badCode' && (
              <p className="text-center text-sm font-bold text-red-600">{tr('This certificate link is not valid. Please ask for the correct link.', 'رابط الشهادة غير صحيح، اطلب الرابط الصحيح.')}</p>
            )}
            {stage === 'notReg' && (
              <div className="space-y-4">
                <p className="text-center font-bold text-[#7a5b1c] bg-[#C9A04F]/10 rounded-xl p-3">{tr("You haven't registered before, register now.", 'لم تسجّل من قبل، سجّل الآن.')}</p>
                {registerForm}
              </div>
            )}

            {/* الشهادة */}
            {stage === 'cert' && cert && (
              <div className="space-y-4">
                <canvas ref={canvasRef} className="hidden" />
                {img ? (
                  <img src={img} alt={tr('Certificate', 'الشهادة')} className="w-full rounded-xl border border-gray-200 shadow" />
                ) : (
                  <div className="flex justify-center py-16">
                    <Loader2 className="w-8 h-8 animate-spin text-[#C9A04F]" />
                  </div>
                )}
                <div className="grid grid-cols-2 gap-3">
                  <button onClick={downloadPdf} disabled={!img} className="py-3 rounded-xl bg-[#0B3B2C] text-[#F3E3B8] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50">
                    <FileText className="w-4 h-4" /> {tr('Download PDF', 'تحميل PDF')}
                  </button>
                  <button onClick={downloadPng} disabled={!img} className="py-3 rounded-xl border-2 border-[#0B3B2C] text-[#0B3B2C] font-bold text-sm flex items-center justify-center gap-2 disabled:opacity-50">
                    <Download className="w-4 h-4" /> {tr('Download image', 'تحميل صورة')}
                  </button>
                </div>
                <a href={verifyUrl(cert.serial)} className="flex items-center justify-center gap-1.5 text-xs font-bold text-[#0B3B2C] hover:underline">
                  <ShieldCheck className="w-4 h-4" /> {tr('Verification page', 'صفحة التحقق')} — <span dir="ltr">{cert.serial}</span>
                </a>

                {edits < MAX_NAME_EDITS && !editOpen && (
                  <button onClick={() => { setNewName(cert.name); setEditOpen(true); setEditMsg(''); }} className="w-full text-xs font-bold text-[#7a5b1c] flex items-center justify-center gap-1.5 hover:underline">
                    <Pencil className="w-3.5 h-3.5" /> {tr('Is there a mistake in your name? Edit it', 'هل يوجد خطأ في اسمك؟ عدّله')}
                  </button>
                )}
                {editOpen && (
                  <div className="rounded-xl border border-[#C9A04F]/40 bg-[#FAF7EF] p-4 space-y-3">
                    <p className="text-xs text-gray-600">
                      {tr(`You can correct your name ${MAX_NAME_EDITS - edits} more time(s).`, `يمكنك تعديل اسمك ${MAX_NAME_EDITS - edits === 1 ? 'مرة واحدة' : 'مرتين'} فقط.`)}
                    </p>
                    <input value={newName} onChange={(e) => setNewName(e.target.value)} className={inputCls} maxLength={80} />
                    <div className="flex gap-2">
                      <button onClick={saveName} disabled={busy} className="flex-1 py-2.5 rounded-xl bg-[#0B3B2C] text-[#F3E3B8] font-bold text-sm disabled:opacity-60">
                        {tr('Save the name', 'حفظ الاسم')}
                      </button>
                      <button onClick={() => setEditOpen(false)} className="px-4 py-2.5 rounded-xl border border-gray-300 text-sm font-bold">
                        {tr('Cancel', 'إلغاء')}
                      </button>
                    </div>
                  </div>
                )}
                {editMsg && <p className="text-center text-xs font-bold text-[#0B3B2C]">{editMsg}</p>}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
