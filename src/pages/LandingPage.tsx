import React, { useState } from 'react';
import { ArrowRight, Heart, ShieldAlert } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCopy } from '../i18n/translations';

const HERO_CAFE_IMAGE = '/src/assets/images/dating_hero_cafe_1796227011788.jpg';
const LOUNGE_IMAGE = '/src/assets/images/dating_lounge_vibe_1796227012655.jpg';

export function LandingPage() {
  const { navigate, lang } = useApp();
  const t = getCopy(lang);
  const [heroErr, setHeroErr] = useState(false);
  const [loungeErr, setLoungeErr] = useState(false);

  return (
    <div>
      {/* Hero Split */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 pt-10 pb-14 lg:pt-16 lg:pb-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
          <div className="lg:col-span-6 flex flex-col justify-center">
            <p className="text-xs font-medium text-rose-700 dark:text-rose-400 tracking-wide">
              {t.landing.kicker}
            </p>
            <h1 className="mt-4 font-display text-4xl sm:text-5xl lg:text-[3.4rem] font-semibold tracking-tight text-[#1E1216] dark:text-white leading-[1.1] text-balance">
              {t.landing.headline}
            </h1>
            <p className="mt-5 text-base sm:text-lg text-[#5C454D] dark:text-[#CDBAC2] leading-relaxed max-w-xl">
              {t.landing.subheadline}
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => navigate('/setup')}
                className="inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white font-semibold text-base transition-colors cursor-pointer whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-rose-600"
              >
                <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>{t.landing.ctaPrimary}</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => navigate('/safety')}
                className="px-6 py-3.5 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF0F0] dark:hover:bg-[#1F141B] font-medium text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                {t.landing.ctaSecondary}
              </button>
            </div>

            <div className="mt-7 flex flex-wrap items-center gap-3 text-xs text-[#7A616A] dark:text-[#A9929B]">
              <span>{t.setup.genderMale} ↔ {t.setup.genderFemale}</span>
              <span aria-hidden="true">·</span>
              <span>{t.setup.genderOther} ↔ {t.setup.genderOther}</span>
              <span aria-hidden="true">·</span>
              <span>18+</span>
            </div>
          </div>

          <div className="lg:col-span-6 flex flex-col">
            <div className="relative flex-1 min-h-[280px] rounded-2xl overflow-hidden border border-[#EED9D9] dark:border-[#32202B] bg-[#F7E8E8] dark:bg-[#1A1116]">
              {!heroErr ? (
                <img
                  src={HERO_CAFE_IMAGE}
                  alt="Warm candlelit cafe table for two on a rainy evening"
                  referrerPolicy="no-referrer"
                  onError={() => setHeroErr(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center p-8 bg-gradient-to-br from-rose-50 to-amber-50 dark:from-[#23141C] dark:to-[#180F14] text-center">
                  <Heart className="w-10 h-10 text-rose-600 dark:text-rose-400 mb-3" aria-hidden="true" />
                  <p className="font-display text-xl font-semibold text-[#1E1216] dark:text-white">
                    ChatMatch
                  </p>
                </div>
              )}
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-5 py-4">
                <p className="text-xs sm:text-sm text-white/95 font-medium">
                  {t.landing.heroCaption}
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width Safety Warning Strip */}
        <div className="mt-10 rounded-2xl border border-amber-300/90 dark:border-amber-800/70 bg-amber-50/75 dark:bg-amber-950/30 px-5 py-4 flex items-start sm:items-center gap-3.5">
          <ShieldAlert
            className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5 sm:mt-0"
            aria-hidden="true"
          />
          <p className="text-sm font-medium text-amber-950 dark:text-amber-200">
            {t.safetyBanner}
          </p>
        </div>
      </section>

      {/* Rooftop Lounge Spotlight & Editorial Highlights */}
      <section className="border-t border-[#F2E0E0] dark:border-[#2E1E28] bg-white dark:bg-[#160E13] py-16">
        <div className="max-w-6xl mx-auto px-4 sm:px-6">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-[#EED9D9] dark:border-[#32202B] bg-[#F7E8E8] dark:bg-[#1A1116] aspect-[4/3]">
                {!loungeErr ? (
                  <img
                    src={LOUNGE_IMAGE}
                    alt="Warm sunset rooftop lounge seating for two"
                    referrerPolicy="no-referrer"
                    onError={() => setLoungeErr(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-rose-100 to-amber-50 dark:from-[#26161F] dark:to-[#180F14]">
                    <Heart className="w-8 h-8 text-rose-500" aria-hidden="true" />
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7">
              <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#1E1216] dark:text-white text-balance">
                {t.landing.spotlightHeading}
              </h2>
              <p className="mt-3 text-sm sm:text-base text-[#5C454D] dark:text-[#CDBAC2] leading-relaxed">
                {t.landing.spotlightSub}
              </p>

              <div className="mt-8 grid grid-cols-1 sm:grid-cols-2 gap-x-8 gap-y-7">
                {t.landing.rules.map((rule) => (
                  <div
                    key={rule.num}
                    className="pt-4 border-t border-[#F2E0E0] dark:border-[#2E1E28]"
                  >
                    <div className="font-mono text-xs font-medium text-rose-600 dark:text-rose-400">
                      {rule.num}
                    </div>
                    <h3 className="mt-1.5 font-display text-lg font-semibold text-[#1E1216] dark:text-white">
                      {rule.title}
                    </h3>
                    <p className="mt-1.5 text-sm text-[#5C454D] dark:text-[#CDBAC2] leading-relaxed">
                      {rule.body}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
