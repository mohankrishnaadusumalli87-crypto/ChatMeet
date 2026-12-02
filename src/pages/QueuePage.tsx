import React, { useEffect, useState } from 'react';
import { Heart, RefreshCw, XCircle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCopy } from '../i18n/translations';

function formatElapsed(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function QueuePage() {
  const {
    lang,
    guest,
    inQueue,
    queueStatus,
    joinQueue,
    leaveQueue,
    retryQueue,
    navigate,
    chatWarning,
  } = useApp();
  const t = getCopy(lang);
  const [elapsed, setElapsed] = useState(0);
  const [retryingNote, setRetryingNote] = useState(false);

  useEffect(() => {
    if (!guest?.ageConfirmed) {
      navigate('/setup');
      return;
    }
    if (!inQueue) {
      joinQueue();
    }
  }, [guest?.ageConfirmed]);

  useEffect(() => {
    if (queueStatus?.waitingSeconds !== undefined) {
      setElapsed(queueStatus.waitingSeconds);
    }
  }, [queueStatus?.waitingSeconds]);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsed((prev) => prev + 1);
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const handleRetry = () => {
    setRetryingNote(true);
    retryQueue();
    setTimeout(() => setRetryingNote(false), 1200);
  };

  const handleLeave = () => {
    leaveQueue();
    navigate('/setup');
  };

  const matchingRule =
    guest?.gender === 'male'
      ? `${t.setup.genderMale} ↔ ${t.setup.genderFemale}`
      : guest?.gender === 'female'
      ? `${t.setup.genderFemale} ↔ ${t.setup.genderMale}`
      : `${t.setup.genderOther} ↔ ${t.setup.genderOther}`;

  return (
    <div className="max-w-xl mx-auto px-4 sm:px-6 py-14 lg:py-20">
      <div className="rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-7 sm:p-9">
        <div className="flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-full bg-rose-100 dark:bg-rose-950/60 flex items-center justify-center shrink-0">
            <Heart className="w-5 h-5 text-rose-600 dark:text-rose-400 animate-pulse fill-current" aria-hidden="true" />
          </div>
          <h1 className="font-display text-2xl font-semibold text-[#1E1216] dark:text-white">
            {t.queue.waitingTitle}
          </h1>
        </div>

        <p className="mt-3 text-sm text-[#5C454D] dark:text-[#CDBAC2] leading-relaxed">
          {t.queue.waitingNote}
        </p>

        <div className="mt-8 grid grid-cols-3 gap-4 border-y border-[#F2E0E0] dark:border-[#2E1E28] py-5">
          <div>
            <div className="text-xs text-[#7A616A] dark:text-[#A9929B]">
              {t.queue.positionLabel}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#1E1216] dark:text-white tabular-nums">
              #{queueStatus?.position ?? 1}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#7A616A] dark:text-[#A9929B]">
              {t.queue.elapsedLabel}
            </div>
            <div className="mt-1 font-mono text-2xl font-semibold text-[#1E1216] dark:text-white tabular-nums">
              {formatElapsed(elapsed)}
            </div>
          </div>

          <div>
            <div className="text-xs text-[#7A616A] dark:text-[#A9929B]">
              {t.queue.matchingRuleLabel}
            </div>
            <div className="mt-1 text-sm font-semibold text-rose-700 dark:text-rose-300">
              {matchingRule}
            </div>
          </div>
        </div>

        {chatWarning && (
          <div className="mt-5 rounded-xl border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-4 py-3 text-xs text-amber-900 dark:text-amber-200">
            {chatWarning}
          </div>
        )}

        {retryingNote && (
          <div className="mt-4 text-xs text-rose-700 dark:text-rose-400">
            {t.queue.retrying}
          </div>
        )}

        <div className="mt-7 flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleRetry}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 text-white text-sm font-semibold transition-colors cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" aria-hidden="true" />
            <span>{t.queue.retryBtn}</span>
          </button>

          <button
            type="button"
            onClick={handleLeave}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF0F0] dark:hover:bg-[#261820] text-sm font-medium transition-colors cursor-pointer"
          >
            <XCircle className="w-4 h-4" aria-hidden="true" />
            <span>{t.queue.leaveBtn}</span>
          </button>
        </div>
      </div>
    </div>
  );
}
