import React, { useEffect, useState } from 'react';
import { Star, Award } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { eventsReady } from '../../services/firebaseEvents';
import { PublicReview, publicEvents } from '../../services/eventsService';

// آراء المتدربين في الورش والدورات (تنشرها الإدارة من لوحة الفعاليات)
export const EventReviews: React.FC<{ limit?: number }> = ({ limit }) => {
  const { language } = useLanguage();
  const isAr = language === 'ar';
  const [rows, setRows] = useState<PublicReview[]>([]);

  useEffect(() => {
    if (!eventsReady) return;
    publicEvents.reviews().then(setRows).catch(() => setRows([]));
  }, []);

  const shown = limit ? rows.slice(0, limit) : rows;
  if (!shown.length) return null;

  return (
    <section className="py-14 bg-[#FAF7EF]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-8">
        <h2 className="font-serif-luxury font-bold text-2xl sm:text-3xl text-center text-[#0B3B2C] flex items-center justify-center gap-2">
          <Award className="w-7 h-7 text-[#C9A04F]" />
          {isAr ? 'آراء المتدرّبين في الورش والدورات' : 'What trainees say about our workshops & courses'}
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {shown.map((r) => (
            <div key={r.id} className="bg-white rounded-3xl p-5 border border-[#C9A04F]/30 shadow-sm space-y-3">
              <div className="flex" dir="ltr">
                {[1, 2, 3, 4, 5].map((n) => (
                  <Star key={n} className={`w-4 h-4 ${n <= r.rating ? 'fill-[#C9A04F] text-[#C9A04F]' : 'text-gray-300'}`} />
                ))}
              </div>
              <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">{r.review}</p>
              <div className="text-xs">
                <b className="text-[#0B3B2C]">{r.name}</b>
                <span className="text-gray-500"> — {isAr ? r.eventTitle : r.eventTitleEn || r.eventTitle}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
