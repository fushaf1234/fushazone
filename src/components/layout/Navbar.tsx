import React, { useState, useEffect } from 'react';
import { usePlacementLink } from '../../hooks/usePlacementLink';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { Logo } from '../common/Logo';
import { LanguageSwitcher } from '../common/LanguageSwitcher';
import { useAcademySettings } from '../../hooks/useAcademySettings';
import { WhatsAppIcon, whatsappLabel } from '../common/WhatsAppIcon';
import {
  Gift, 
  Menu, 
  X, 
  Sparkles, 
  BookOpen, 
  HelpCircle, 
  FileText, 
  Phone, 
  ChevronDown,
  UserCheck,
  GraduationCap,
  User,
  MessageSquare
} from 'lucide-react';

interface NavbarProps {
  currentRoute: string;
  navigate: (route: string) => void;
}

export const Navbar: React.FC<NavbarProps> = ({ currentRoute, navigate }) => {
  const contacts = useAcademySettings();
  const pt = usePlacementLink();
  const { t, language } = useLanguage();
  const { user } = useAuth();
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [isMoreDropdownOpen, setIsMoreDropdownOpen] = useState(false);
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };
    window.addEventListener('scroll', handleScroll);
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  const handleNav = (route: string) => {
    navigate(route);
    setIsMobileMenuOpen(false);
    setIsMoreDropdownOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navLinks = [
    { id: 'home', label: t.nav.home },
    { id: 'programs', label: t.nav.programs },
    { id: 'english-club', label: t.nav.englishClub, highlight: true },
    { id: 'curriculum', label: t.nav.curriculum },
    { id: 'pricing', label: t.nav.pricing },
    { id: 'offers', label: t.nav.offers },
    { id: 'about', label: t.nav.about },
    { id: 'contact', label: t.nav.contact },
  ].filter((l) => !((user as any)?.role === 'teacher' && ['pricing', 'offers', 'programs', 'curriculum'].includes(l.id)));

  const moreLinks = [
    { id: 'english-club', label: t.nav.englishClub, icon: MessageSquare, badge: 'New' },
    { id: 'placement-test', label: t.nav.placementTest, icon: Sparkles, badge: 'Free', externalUrl: pt.href },
    { id: 'faq', label: t.nav.faq, icon: HelpCircle },
    { id: 'testimonials', label: t.nav.testimonials, icon: UserCheck },
    { id: 'blog', label: t.nav.blog, icon: FileText },
    { id: 'library', label: language === 'ar' ? 'المكتبة والمجلة' : 'Library & Magazine', icon: BookOpen },
    { id: 'quran-kids', label: language === 'ar' ? 'دروس القرآن للأطفال' : "Kids' Qur'an Lessons", icon: BookOpen, badge: 'New', externalUrl: '/quran-kids/' },
    ...(user ? [] : [{ id: 'join', label: language === 'ar' ? '{سجّل|سجّلي} مجانًا' : 'Sign up free', icon: Gift, badge: 'Free' }]),
  ];

  // على الشاشات الكبيرة: «من نحن» و«تواصل معنا» داخل «المزيد» حتى لا تتزاحم القائمة مع الشعار
  const desktopLinks = navLinks.filter((l) => !['about', 'contact'].includes(l.id));
  const desktopMore = [
    ...navLinks.filter((l) => ['about', 'contact'].includes(l.id)).map((l) => ({ ...l, icon: l.id === 'contact' ? Phone : UserCheck, badge: undefined as string | undefined, externalUrl: undefined as string | undefined })),
    ...moreLinks.filter((l) => l.id !== 'english-club')
  ];

  return (
    <header className={`sticky top-0 z-50 transition-all duration-300 ${
      isScrolled 
        ? 'bg-[#0B3B2C]/95 backdrop-blur-md border-b border-[#C9A04F]/30 py-3 shadow-xl' 
        : 'bg-[#0B3B2C] border-b border-[#C9A04F]/20 py-4'
    }`}>
      {/* Top micro announcement bar */}
      <div className="hidden lg:block border-b border-white/5 pb-2 mb-2 text-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between text-gray-300">
          <div className="flex items-center gap-4">
            <span className="inline-flex items-center gap-1.5 text-[#F3E3B8]">
              <span className="w-2 h-2 rounded-full bg-[#C9A04F] animate-pulse"></span>
              {t.brand.slogan}
            </span>
            <span className="text-gray-500">|</span>
            <span className="text-gray-400">{t.brand.onlineOnlyBadge}</span>
          </div>
          <div className="flex items-center gap-4">
            {(
            <a
              href={pt.href}
              target={pt.target}
              rel={pt.rel}
              className="text-[#F3E3B8] hover:text-[#C9A04F] transition-colors flex items-center gap-1 font-medium"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C9A04F]" />
              <span>{pt.label(language === 'ar')}</span>
            </a>
            )}
            <span className="text-gray-500">|</span>
            {contacts.whatsapp && (
            <a 
              href={contacts.whatsapp}
              target="_blank" 
              rel="noopener noreferrer"
              className="hover:text-[#25D366] transition-colors flex items-center gap-1"
            >
              <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
              <span>{whatsappLabel(language === 'ar')}</span>
            </a>
            )}
          </div>
        </div>
      </div>

      <div className="max-w-7xl 2xl:max-w-[1500px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-4 min-w-0">
          {/* Brand Logo */}
          <Logo variant="dark" className="min-w-0 shrink 2xl:shrink-0" onClick={() => handleNav('home')} />

          {/* Desktop Navigation: تظهر فقط حين تتسع الشاشة لها كاملة، وإلا تظهر القائمة الجانبية */}
          <nav className="hidden 2xl:flex items-center gap-0.5 whitespace-nowrap">
            {desktopLinks.map((link) => {
              const isActive = currentRoute === link.id;
              return (
                <button
                  key={link.id}
                  onClick={() => handleNav(link.id)}
                  className={`px-2.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap transition-all ${
                    isActive
                      ? 'text-[#F3E3B8] bg-white/10 font-semibold'
                      : 'text-gray-200 hover:text-white hover:bg-white/5'
                  }`}
                >
                  <span className="flex items-center gap-1.5">
                    <span>{link.label}</span>
                    {link.id === 'english-club' && (
                      <span className="px-1.5 py-0.5 rounded-full bg-[#C9A04F] text-[#0B3B2C] text-[10px] font-extrabold tracking-wider uppercase leading-none shadow-xs">
                        New
                      </span>
                    )}
                  </span>
                </button>
              );
            })}

            {/* "More" Dropdown Menu */}
            <div className="relative">
              <button
                onClick={() => setIsMoreDropdownOpen(!isMoreDropdownOpen)}
                className="flex items-center gap-1 px-2.5 py-2 rounded-lg text-sm font-medium whitespace-nowrap text-gray-200 hover:text-white hover:bg-white/5 transition-all"
              >
                <span>{language === 'ar' ? 'المزيد' : 'More'}</span>
                <ChevronDown className={`w-3.5 h-3.5 transition-transform ${isMoreDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {isMoreDropdownOpen && (
                <div 
                  className={`absolute ${language === 'ar' ? 'left-0' : 'right-0'} mt-2 w-56 rounded-xl bg-[#0B3B2C] border border-[#C9A04F]/30 shadow-2xl p-2 z-50`}
                  onMouseLeave={() => setIsMoreDropdownOpen(false)}
                >
                  {desktopMore.map((item) => {
                    const IconComponent = item.icon;
                    const isActive = currentRoute === item.id;
                    if (item.externalUrl) {
                      return (
                        <a
                          key={item.id}
                          href={item.externalUrl}
                          target={pt.target}
                          rel={pt.rel}
                          onClick={() => setIsMoreDropdownOpen(false)}
                          className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm text-left transition-colors text-gray-200 hover:bg-white/10 hover:text-white"
                        >
                          <div className="flex items-center gap-2.5">
                            <IconComponent className="w-4 h-4 text-[#C9A04F]" />
                            <span>{item.label}</span>
                          </div>
                          {item.badge && (
                            <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#C9A04F] text-[#0B3B2C]">
                              {item.badge}
                            </span>
                          )}
                        </a>
                      );
                    }
                    return (
                      <button
                        key={item.id}
                        onClick={() => handleNav(item.id)}
                        className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm text-left transition-colors ${
                          isActive
                            ? 'bg-[#C9A04F]/20 text-[#F3E3B8] font-semibold'
                            : 'text-gray-200 hover:bg-white/10 hover:text-white'
                        }`}
                      >
                        <div className="flex items-center gap-2.5">
                          <IconComponent className="w-4 h-4 text-[#C9A04F]" />
                          <span>{item.label}</span>
                        </div>
                        {item.badge && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#C9A04F] text-[#0B3B2C]">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          </nav>

          {/* Action CTAs & Language Switcher */}
          <div className="hidden 2xl:flex items-center gap-2 shrink-0 whitespace-nowrap">
            {/* منصة «دروس زون»: المناهج الدراسية */}
            <a
              href="https://english-zone-academy.englishzoneabc123.workers.dev/#/durus"
              target="_blank"
              rel="noopener noreferrer"
              className="px-3.5 py-2 text-xs rounded-xl font-bold bg-gradient-to-r from-[#7F1414] to-[#B91C1C] border border-[#D4AF37] text-[#F3E5AB] flex items-center gap-1.5 shadow-[0_0_14px_rgba(185,28,28,0.5)] whitespace-nowrap"
            >
              <GraduationCap className="w-4 h-4" />
              {language === 'ar' ? 'المناهج الدراسية' : 'School curricula'}
            </a>
            <LanguageSwitcher />

            {user ? (
              <button
                onClick={() => handleNav('portal')}
                className="px-4 py-2 rounded-xl text-xs font-bold bg-[#14523C] border border-[#C9A04F]/40 text-[#F3E3B8] hover:bg-[#C9A04F] hover:text-[#0B3B2C] transition-all flex items-center gap-2 shadow"
              >
                <div className="w-5 h-5 rounded-full bg-[#C9A04F] text-[#0B3B2C] flex items-center justify-center font-bold text-[10px]">
                  {user.fullName.charAt(0)}
                </div>
                <span>
                  {user.role === 'super-admin' || user.role === 'super_admin' || user.role === 'admin'
                    ? 'Admin Console'
                    : user.role === 'teacher'
                    ? 'Teacher Portal'
                    : 'Student Portal'}
                </span>
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleNav('login')}
                  className="px-4 py-2 text-sm font-semibold text-gray-200 hover:text-white transition-colors"
                >
                  {t.nav.login}
                </button>

                <button
                  onClick={() => handleNav('join-us')}
                  className="relative group overflow-hidden px-5 py-2.5 rounded-xl font-bold text-sm tracking-wide bg-gradient-to-r from-[#C9A04F] via-[#F3E3B8] to-[#C9A04F] text-[#0B3B2C] shadow-lg hover:shadow-[#C9A04F]/20 transition-all active:scale-95"
                >
                  <span className="relative z-10 flex items-center gap-1.5">
                    <GraduationCap className="w-4 h-4" />
                    {t.nav.register}
                  </span>
                </button>
              </>
            )}
          </div>

          {/* Mobile Menu Button */}
          <div className="flex items-center gap-1.5 2xl:hidden shrink-0">
            <a
              href="https://english-zone-academy.englishzoneabc123.workers.dev/#/durus"
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 text-[11px] rounded-xl font-bold bg-gradient-to-r from-[#7F1414] to-[#B91C1C] border border-[#D4AF37] text-[#F3E5AB] flex items-center gap-1.5 shadow-[0_0_14px_rgba(185,28,28,0.5)] whitespace-nowrap"
            >
              <GraduationCap className="w-3.5 h-3.5" />
              {language === 'ar' ? 'المناهج' : 'Curricula'}
            </a>
            <LanguageSwitcher />
            <button
              onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
              className="p-2 rounded-lg text-gray-300 hover:text-white hover:bg-white/10"
              aria-label="Toggle Menu"
            >
              {isMobileMenuOpen ? <X className="w-6 h-6 text-[#C9A04F]" /> : <Menu className="w-6 h-6 text-gray-200" />}
            </button>
          </div>
        </div>
      </div>

      {/* Mobile Drawer */}
      {isMobileMenuOpen && (
        <div className="2xl:hidden border-t border-[#C9A04F]/20 bg-[#0B3B2C] px-4 pt-4 pb-6 space-y-2 max-h-[85vh] overflow-y-auto">
          <div className="grid grid-cols-2 gap-2 mb-4">
            {user ? (
              <button
                onClick={() => handleNav('portal')}
                className="col-span-2 w-full py-2.5 rounded-xl font-bold text-sm bg-gradient-to-r from-[#C9A04F] to-[#9A772E] text-[#0B3B2C] text-center"
              >
                {language === 'ar' ? 'حسابي' : 'My account'}
              </button>
            ) : (
              <>
                <button
                  onClick={() => handleNav('join-us')}
                  className="w-full py-2.5 rounded-xl font-bold text-sm bg-gradient-to-r from-[#C9A04F] to-[#9A772E] text-[#0B3B2C] text-center"
                >
                  {t.nav.register}
                </button>
                <button
                  onClick={() => handleNav('login')}
                  className="w-full py-2.5 rounded-xl font-bold text-sm border border-white/30 text-white text-center hover:bg-white/10"
                >
                  {t.nav.login}
                </button>
              </>
            )}
            {(
            <a
              href={pt.href}
              target={pt.target}
              rel={pt.rel}
              onClick={() => setIsMobileMenuOpen(false)}
              className="col-span-2 w-full py-2.5 rounded-xl font-semibold text-xs border border-[#C9A04F]/50 text-[#F3E3B8] flex items-center justify-center gap-1"
            >
              <Sparkles className="w-3.5 h-3.5 text-[#C9A04F]" />
              {t.nav.placementTest}
            </a>
            )}
          </div>

          <div className="border-t border-white/10 pt-2 space-y-1">
            {navLinks.map((link) => (
              <button
                key={link.id}
                onClick={() => handleNav(link.id)}
                className={`w-full text-left py-2.5 px-3 rounded-lg text-sm font-medium ${
                  currentRoute === link.id
                    ? 'bg-[#C9A04F]/20 text-[#F3E3B8] font-bold'
                    : 'text-gray-200 hover:bg-white/5'
                }`}
              >
                {link.label}
              </button>
            ))}

            <div className="pt-2 pb-1 text-xs uppercase tracking-wider text-[#C9A04F] font-bold px-3">
              {language === 'ar' ? 'صفحات إضافية' : 'Academy Explorations'}
            </div>

            {moreLinks.map((item) =>
              item.externalUrl ? (
                <a
                  key={item.id}
                  href={item.externalUrl}
                  target={pt.target}
                  rel={pt.rel}
                  onClick={() => setIsMobileMenuOpen(false)}
                  className="w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-sm font-medium text-gray-300 hover:bg-white/5"
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#C9A04F] text-[#0B3B2C]">
                      {item.badge}
                    </span>
                  )}
                </a>
              ) : (
                <button
                  key={item.id}
                  onClick={() => handleNav(item.id)}
                  className={`w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-sm font-medium ${
                    currentRoute === item.id
                      ? 'bg-[#C9A04F]/20 text-[#F3E3B8] font-bold'
                      : 'text-gray-300 hover:bg-white/5'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.badge && (
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#C9A04F] text-[#0B3B2C]">
                      {item.badge}
                    </span>
                  )}
                </button>
              )
            )}

          </div>
        </div>
      )}
    </header>
  );
};
