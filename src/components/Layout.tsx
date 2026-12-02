import React, { useState } from 'react';
import { Moon, Sun, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCopy } from '../i18n/translations';

export function Layout({
  children,
  hideFooter = false,
}: {
  children: React.ReactNode;
  hideFooter?: boolean;
}) {
  const { route, navigate, lang, setLang, theme, toggleTheme, activeMatch, deleteMyData } = useApp();
  const t = getCopy(lang);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [deletedBanner, setDeletedBanner] = useState(false);

  const handlePrimaryCta = () => {
    if (activeMatch) {
      navigate('/chat');
    } else {
      navigate('/setup');
    }
  };

  const handleDeleteData = async () => {
    await deleteMyData();
    setConfirmingDelete(false);
    setDeletedBanner(true);
    setTimeout(() => setDeletedBanner(false), 4000);
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFF9F8] text-[#1E1216] dark:bg-[#110B0F] dark:text-[#FDF4F5] transition-colors duration-150">
      {/* Strictly 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 border-b border-[#F2E0E0] dark:border-[#2E1E28] bg-[#FFF9F8]/95 dark:bg-[#110B0F]/95 backdrop-blur-sm">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Single text element wordmark */}
          <button
            type="button"
            onClick={() => navigate('/')}
            className="font-display text-2xl font-bold tracking-tight text-rose-700 dark:text-rose-400 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-rose-600"
          >
            {t.brand}
          </button>

          {/* Zone 2: 4 concise single-line navigation links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-[#5C454D] dark:text-[#CDBAC2]">
            <button
              type="button"
              onClick={() => navigate('/safety')}
              className={`hover:text-rose-700 dark:hover:text-rose-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === '/safety' ? 'text-rose-700 dark:text-rose-300 underline' : ''
              }`}
            >
              {t.nav.safety}
            </button>
            <button
              type="button"
              onClick={() => navigate('/privacy')}
              className={`hover:text-rose-700 dark:hover:text-rose-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === '/privacy' ? 'text-rose-700 dark:text-rose-300 underline' : ''
              }`}
            >
              {t.nav.privacy}
            </button>
            <button
              type="button"
              onClick={() => navigate('/terms')}
              className={`hover:text-rose-700 dark:hover:text-rose-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === '/terms' ? 'text-rose-700 dark:text-rose-300 underline' : ''
              }`}
            >
              {t.nav.terms}
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className={`hover:text-rose-700 dark:hover:text-rose-300 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                route === '/contact' ? 'text-rose-700 dark:text-rose-300 underline' : ''
              }`}
            >
              {t.nav.contact}
            </button>
          </nav>

          {/* Zone 3: 1 primary action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handlePrimaryCta}
              className="px-5 py-2.5 text-sm font-semibold rounded-full bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
            >
              {activeMatch ? t.nav.returnChat : t.nav.startChat}
            </button>
          </div>
        </div>
      </header>

      {/* Sub-header toolbar for Language & Dark Mode */}
      <div className="border-b border-[#F4E6E6] dark:border-[#271922] bg-white/70 dark:bg-[#160F14]/70">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex flex-wrap items-center justify-between gap-4 text-xs">
          <div className="flex items-center gap-4 md:hidden">
            <button
              type="button"
              onClick={() => navigate('/safety')}
              className="text-[#5C454D] dark:text-[#CDBAC2] hover:text-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.safety}
            </button>
            <button
              type="button"
              onClick={() => navigate('/privacy')}
              className="text-[#5C454D] dark:text-[#CDBAC2] hover:text-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.privacy}
            </button>
            <button
              type="button"
              onClick={() => navigate('/contact')}
              className="text-[#5C454D] dark:text-[#CDBAC2] hover:text-rose-700 whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.nav.contact}
            </button>
          </div>

          <div className="hidden md:block text-[#7A616A] dark:text-[#A9929B]">
            {t.landing.kicker}
          </div>

          <div className="flex items-center gap-3 ml-auto">
            <div
              role="group"
              aria-label="Language"
              className="inline-flex items-center p-0.5 rounded-full border border-[#EDD7D7] dark:border-[#34222D] bg-[#FAF0F0] dark:bg-[#1E141B]"
            >
              <button
                type="button"
                onClick={() => setLang('en')}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lang === 'en'
                    ? 'bg-white dark:bg-[#2F1F29] text-[#1E1216] dark:text-white shadow-xs'
                    : 'text-[#6E545D] dark:text-[#B39CA5] hover:text-[#1E1216] dark:hover:text-white'
                }`}
              >
                English
              </button>
              <button
                type="button"
                onClick={() => setLang('te')}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  lang === 'te'
                    ? 'bg-white dark:bg-[#2F1F29] text-[#1E1216] dark:text-white shadow-xs'
                    : 'text-[#6E545D] dark:text-[#B39CA5] hover:text-[#1E1216] dark:hover:text-white'
                }`}
              >
                తెలుగు
              </button>
            </div>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full border border-[#EDD7D7] dark:border-[#34222D] bg-white dark:bg-[#1E141B] text-[#453138] dark:text-[#E7D8DE] hover:bg-[#FFF2F2] dark:hover:bg-[#2B1D26] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {theme === 'light' ? (
                <>
                  <Moon className="w-3.5 h-3.5 text-rose-600" aria-hidden="true" />
                  <span>{t.controls.darkMode}</span>
                </>
              ) : (
                <>
                  <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  <span>{t.controls.lightMode}</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>

      {deletedBanner && (
        <div className="bg-emerald-50 dark:bg-emerald-950/60 border-b border-emerald-200 dark:border-emerald-800 text-emerald-900 dark:text-emerald-200 text-sm py-2.5 px-4 text-center">
          {t.controls.dataDeleted}
        </div>
      )}

      <main className="flex-1">{children}</main>

      {!hideFooter && (
        <footer className="border-t border-[#F2E0E0] dark:border-[#2E1E28] bg-white dark:bg-[#150E13] py-10">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
            <div>
              <div className="font-display text-xl font-bold text-rose-700 dark:text-rose-400">
                {t.brand}
              </div>
              <p className="mt-1 text-xs text-[#7A616A] dark:text-[#A9929B] max-w-md">
                {t.safetyBanner}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-5 text-xs text-[#5C454D] dark:text-[#CDBAC2]">
              <button
                type="button"
                onClick={() => navigate('/safety')}
                className="hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer whitespace-nowrap"
              >
                {t.nav.safety}
              </button>
              <button
                type="button"
                onClick={() => navigate('/privacy')}
                className="hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer whitespace-nowrap"
              >
                {t.nav.privacy}
              </button>
              <button
                type="button"
                onClick={() => navigate('/terms')}
                className="hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer whitespace-nowrap"
              >
                {t.nav.terms}
              </button>
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer whitespace-nowrap"
              >
                {t.nav.contact}
              </button>
              <button
                type="button"
                onClick={() => navigate('/admin/login')}
                className="hover:text-rose-700 dark:hover:text-rose-300 cursor-pointer whitespace-nowrap"
              >
                {t.controls.admin}
              </button>

              {!confirmingDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmingDelete(true)}
                  className="inline-flex items-center gap-1.5 text-rose-700 dark:text-rose-400 hover:underline cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{t.controls.deleteMyData}</span>
                </button>
              ) : (
                <div className="inline-flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDeleteData}
                    className="px-3 py-1 rounded-full bg-rose-600 hover:bg-rose-700 text-white font-medium cursor-pointer whitespace-nowrap"
                  >
                    {t.controls.confirmDelete}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(false)}
                    className="px-3 py-1 rounded-full border border-[#E5CECE] dark:border-[#3D2935] cursor-pointer whitespace-nowrap"
                  >
                    {t.controls.cancel}
                  </button>
                </div>
              )}
            </div>
          </div>
        </footer>
      )}
    </div>
  );
}
