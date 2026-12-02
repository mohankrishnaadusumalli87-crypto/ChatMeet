import React, { useState } from 'react';
import { Flag, X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCopy } from '../i18n/translations';
import type { ReportReason } from '../types/chat';

const REASONS: ReportReason[] = [
  'harassment',
  'nudity_sexual',
  'scam_fraud',
  'impersonation',
  'threats',
  'minor',
  'spam',
  'other',
];

export function ReportModal({
  open,
  sessionId,
  onClose,
  onReported,
}: {
  open: boolean;
  sessionId: number;
  onClose: () => void;
  onReported: (alsoBlocked: boolean) => void;
}) {
  const { lang, guest } = useApp();
  const t = getCopy(lang);
  const [reason, setReason] = useState<ReportReason>('harassment');
  const [details, setDetails] = useState('');
  const [alsoBlock, setAlsoBlock] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const headers: Record<string, string> = {
        'Content-Type': 'application/json',
        'X-Requested-With': 'ChatMatch',
      };
      if (guest?.sessionToken) {
        headers['x-guest-token'] = guest.sessionToken;
      }

      const res = await fetch('/api/chat/report', {
        method: 'POST',
        credentials: 'include',
        headers,
        body: JSON.stringify({
          sessionId,
          reason,
          details,
          alsoBlock,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Could not submit report.');
        setSubmitting(false);
        return;
      }
      setSubmitted(true);
      setTimeout(() => {
        setSubmitted(false);
        setDetails('');
        onReported(alsoBlock);
        onClose();
      }, 1100);
    } catch {
      setError('Network error while submitting report.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="report-modal-title"
    >
      <div className="w-full max-w-lg rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-6 shadow-xl">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#F2E0E0] dark:border-[#2E1E28]">
          <div>
            <h2
              id="report-modal-title"
              className="font-display text-xl font-semibold text-[#1E1216] dark:text-white flex items-center gap-2"
            >
              <Flag className="w-5 h-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
              <span>{t.report.title}</span>
            </h2>
            <p className="mt-1 text-sm text-[#5C454D] dark:text-[#CDBAC2]">{t.report.subtitle}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="p-2 rounded-full text-[#7A616A] hover:text-[#1E1216] dark:hover:text-white hover:bg-[#FFF0F0] dark:hover:bg-[#2A1B24] cursor-pointer"
          >
            <X className="w-5 h-5" aria-hidden="true" />
          </button>
        </div>

        {submitted ? (
          <div className="py-10 text-center text-sm font-medium text-emerald-700 dark:text-emerald-300">
            {t.report.submitted}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-2">
                {t.report.reasonLabel}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {REASONS.map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setReason(r)}
                    className={`text-left px-3.5 py-2.5 rounded-xl border text-xs font-medium transition-colors cursor-pointer ${
                      reason === r
                        ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/60 text-rose-900 dark:text-rose-200'
                        : 'border-[#EED9D9] dark:border-[#32202B] text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF6F6] dark:hover:bg-[#24171F]'
                    }`}
                  >
                    {t.report.reasons[r]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="report-details"
                className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-1.5"
              >
                {t.report.detailsLabel}
              </label>
              <textarea
                id="report-details"
                rows={3}
                maxLength={500}
                value={details}
                onChange={(e) => setDetails(e.target.value)}
                placeholder={t.report.detailsPlaceholder}
                className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3.5 py-2 text-sm text-[#1E1216] dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-600"
              />
            </div>

            <label className="flex items-center gap-2.5 text-sm text-[#3B262D] dark:text-[#EAD8DF] cursor-pointer">
              <input
                type="checkbox"
                checked={alsoBlock}
                onChange={(e) => setAlsoBlock(e.target.checked)}
                className="w-4 h-4 rounded border-[#D8B6B9] text-rose-600 focus:ring-rose-600"
              />
              <span>{t.report.alsoBlock}</span>
            </label>

            {error && (
              <div className="text-sm text-rose-700 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800 rounded-xl px-3 py-2">
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 text-sm font-medium rounded-full border border-[#E7CECE] dark:border-[#3A2532] text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF0F0] dark:hover:bg-[#2A1B24] cursor-pointer"
              >
                {t.controls.cancel}
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2 text-sm font-semibold rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white cursor-pointer"
              >
                {submitting ? t.report.submitting : t.report.submit}
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
