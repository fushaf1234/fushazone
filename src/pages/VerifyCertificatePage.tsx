import React, { useEffect, useState } from 'react';
import { ShieldCheck, ShieldX, Loader2, GraduationCap } from 'lucide-react';
import { Logo } from '../components/common/Logo';
import { LanguageSwitcher } from '../components/common/LanguageSwitcher';
import { useLanguage } from '../context/LanguageContext';
import { workshopService, CertificateRecord, formatCertDate } from '../services/workshopService';

// صفحة التحقق العامة: يفتحها رمز QR على الشهادة
export const VerifyCertificatePage: React.FC<{ serial: string; navigate: (r: string) => void }> = ({ serial }) => {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const tr = (en: string, ar: string) => (isAr ? ar : en);
  const [cert, setCert] = useState<CertificateRecord | null>(null);
  const [loading, setLoading] = useState(!!serial);
  // نوع الشهادة: ورشة أو شهادة إنجاز (لا تُكتب «الورشة» لشهادة الإنجاز)
  const [kind, setKind] = useState<'workshop' | 'certificate' | ''>('');

  useEffect(() => {
    if (!serial) return;
    setLoading(true);
    workshopService
      .getCertificate(serial.trim().toUpperCase())
      .then((c) => {
        setCert(c);
        if (c?.workshopId)
          workshopService
            .get(c.workshopId)
            .then((w) => setKind(w?.type === 'certificate' ? 'certificate' : 'workshop'))
            .catch(() => setKind(''));
      })
      .catch(() => setCert(null))
      .finally(() => setLoading(false));
  }, [serial]);

  // صفحة مستقلة: لا يُضغط فيها إلا «المناهج» وتغيير اللغة (بلا قوائم الموقع ولا الأسعار)
  return (
    <div className="min-h-screen bg-[#FAF8F5]">
      <header className="bg-[#0B3B2C] px-4 py-3 flex items-center justify-between gap-3" dir="ltr">
        <Logo variant="dark" size="sm" showSlogan={false} className="min-w-0 shrink pointer-events-none" />
        <div className="flex items-center gap-2 shrink-0">
          <a
            href="https://english-zone-academy.englishzoneabc123.workers.dev/#/durus"
            target="_blank"
            rel="noopener noreferrer"
            className="px-3 py-1.5 text-xs rounded-xl font-bold bg-gradient-to-r from-[#7F1414] to-[#B91C1C] border border-[#C9A04F] text-[#F3E3B8] flex items-center gap-1.5 whitespace-nowrap"
          >
            <GraduationCap className="w-4 h-4" />
            {tr('Curricula', 'المناهج')}
          </a>
          <LanguageSwitcher />
        </div>
      </header>
      <div className="py-12">
      <div className="max-w-xl mx-auto px-4 space-y-6">
        <h1 className="font-serif-luxury font-bold text-2xl text-center text-[#0B3B2C]">{tr('Certificate verification', 'التحقق من الشهادة')}</h1>


        {loading ? (
          <div className="flex justify-center py-10">
            <Loader2 className="w-7 h-7 animate-spin text-[#C9A04F]" />
          </div>
        ) : serial && cert ? (
          <div className="bg-white rounded-3xl p-6 border-2 border-emerald-500 shadow-md space-y-3 text-center">
            <ShieldCheck className="w-14 h-14 mx-auto text-emerald-600" />
            <div className="font-bold text-emerald-700">{tr('Valid certificate issued by Fusha Zone', 'شهادة صحيحة صادرة رسميًا عن منصة فصحى زون')}</div>
            <div className="text-sm text-gray-700 space-y-1.5">
              <div>
                {tr('Name:', 'الاسم:')} <b>{cert.name}</b>
              </div>
              <div>
                {cert.percent !== undefined ? tr('Course:', 'الكورس:') : kind === 'workshop' ? tr('Workshop:', 'الورشة:') : tr('Certificate:', 'الشهادة:')} <b>{cert.workshopTitle}</b>
              </div>
              {cert.percent !== undefined && (
                <div>
                  {tr('Assessment percentage:', 'النسبة:')} <b>{cert.percent}%</b>
                </div>
              )}
              <div>
                {tr('Issued on:', 'تاريخ الإصدار:')} <b>{formatCertDate(cert.issuedAt, isAr ? 'ar' : 'en')}</b>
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
            <p className="text-xs text-gray-500">{tr('Check the serial number and try again.', '{تأكد|تأكدي} من الرقم التسلسلي {وحاول|وحاولي} مرة أخرى.')}</p>
          </div>
        ) : (
          <p className="text-sm text-center text-gray-600">{tr('Open this page by scanning the QR code on the certificate.', 'افتح هذه الصفحة بمسح رمز QR الموجود على الشهادة.')}</p>
        )}
      </div>
      </div>
    </div>
  );
};
