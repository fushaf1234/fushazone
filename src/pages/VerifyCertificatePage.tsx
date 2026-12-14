import React, { useEffect, useState } from 'react';
import { ShieldCheck, ShieldX, Loader2, Search, ArrowRight } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { workshopService, formatCertDate } from '../services/workshopService';
import { eventsReady } from '../services/firebaseEvents';
import { publicEvents, formatDate } from '../services/eventsService';

interface VCert { serial: string; name: string; title: string; titleEn?: string; date: string; trainer?: string; trainerEn?: string; issuedAt: string; isNew: boolean }

// صفحة التحقق العامة: يفتحها رمز QR على الشهادة
export const VerifyCertificatePage: React.FC<{ serial: string; navigate: (r: string) => void }> = ({ serial, navigate }) => {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const tr = (en: string, ar: string) => (isAr ? ar : en);
  const [cert, setCert] = useState<VCert | null>(null);
  const [loading, setLoading] = useState(!!serial);
  const [q, setQ] = useState(serial);

  useEffect(() => {
    if (!serial) return;
    setLoading(true);
    const sn = serial.trim().toUpperCase();
    (async () => {
      // شهادات الورش والدورات الجديدة (مشروع الفعاليات)، ثم الشهادات القديمة في المنصة
      if (eventsReady && sn.startsWith('FZ-')) {
        const c = await publicEvents.cert(sn).catch(() => null);
        if (c) return { serial: c.serial, name: c.name, title: c.title, titleEn: c.titleEn, date: c.date, trainer: c.trainer, trainerEn: c.trainerEn, issuedAt: c.issuedAt, isNew: true } as VCert;
      }
      const o = await workshopService.getCertificate(sn).catch(() => null);
      return o ? ({ serial: o.serial, name: o.name, title: o.workshopTitle, date: o.issuedAt, issuedAt: o.issuedAt, isNew: false } as VCert) : null;
    })()
      .then(setCert)
      .catch(() => setCert(null))
      .finally(() => setLoading(false));
  }, [serial]);

  return (
    <div className="min-h-[70vh] bg-[#FAF7EF] py-12">
      <div className="max-w-xl mx-auto px-4 space-y-6">
        <button onClick={() => navigate('home')} className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0B3B2C] hover:underline">
          <ArrowRight className={`w-4 h-4 ${isAr ? '' : 'rotate-180'}`} />
          {tr('Back to home', 'الرجوع للرئيسية')}
        </button>
        <h1 className="font-serif-luxury font-bold text-2xl text-center text-[#0B3B2C]">{tr('Certificate verification', 'التحقق من الشهادة')}</h1>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (q.trim()) navigate(`verify/${q.trim().toUpperCase()}`);
          }}
          className="flex gap-2"
        >
          <input value={q} onChange={(e) => setQ(e.target.value)} dir="ltr" placeholder="FZ-2026-XXXXXX" className="flex-1 px-4 py-3 rounded-xl border border-gray-300 text-sm font-mono" />
          <button className="px-4 rounded-xl bg-[#0B3B2C] text-[#F3E3B8]" title={tr('Check', 'تحقق')}>
            <Search className="w-4 h-4" />
          </button>
        </form>

        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-7 h-7 animate-spin text-[#C9A04F]" />
          </div>
        ) : serial && cert ? (
          <div className="bg-white rounded-3xl p-6 border-2 border-emerald-500 shadow-md space-y-3 text-center">
            <ShieldCheck className="w-14 h-14 mx-auto text-emerald-600" />
            <div className="font-bold text-emerald-700">{tr('Valid certificate officially issued by Fusha Zone', 'شهادة صحيحة صادرة رسميًا عن منصة فصحى زون')}</div>
            <div className="text-sm text-gray-700 space-y-1.5">
              <div>
                {tr('Name:', 'الاسم:')} <b>{cert.name}</b>
              </div>
              <div>
                {tr('Workshop / course:', 'الورشة / الدورة:')} <b>{isAr ? cert.title : cert.titleEn || cert.title}</b>
              </div>
              {(cert.trainer || cert.trainerEn) && (
                <div>
                  {tr('Trainer:', 'المدرّبة:')} <b>{isAr ? cert.trainer || cert.trainerEn : cert.trainerEn || cert.trainer}</b>
                </div>
              )}
              <div>
                {tr('Date:', 'التاريخ:')} <b>{cert.isNew ? formatDate(cert.date, isAr ? 'ar' : 'en') : formatCertDate(cert.issuedAt, isAr ? 'ar' : 'en')}</b>
              </div>
              <div>
                {tr('Serial number:', 'الرقم التسلسلي:')} <b dir="ltr" className="font-mono">{cert.serial}</b>
              </div>
            </div>
          </div>
        ) : serial ? (
          <div className="bg-white rounded-3xl p-6 border-2 border-red-400 shadow-md space-y-2 text-center">
            <ShieldX className="w-14 h-14 mx-auto text-red-500" />
            <div className="font-bold text-red-600">{tr('No certificate found with this number', 'لا توجد شهادة بهذا الرقم')}</div>
            <p className="text-xs text-gray-500">{tr('Check the serial number and try again.', 'تأكّد من الرقم التسلسلي وحاول مرة أخرى.')}</p>
          </div>
        ) : null}
      </div>
    </div>
  );
};
