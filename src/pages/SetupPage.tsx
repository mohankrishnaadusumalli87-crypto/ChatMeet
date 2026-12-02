import React, { useEffect, useState } from 'react';
import { AlertCircle, ArrowRight, Heart, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCopy } from '../i18n/translations';
import type { Gender } from '../types/chat';

export function SetupPage() {
  const { lang, guest, saveProfile, joinQueue, navigate, bannedReason } = useApp();
  const t = getCopy(lang);

  const [gender, setGender] = useState<Gender>(guest?.gender ?? 'male');
  const [ageConfirmed, setAgeConfirmed] = useState<boolean>(guest?.ageConfirmed ?? false);
  const [nickname, setNickname] = useState<string>(
    guest?.nickname && !guest.nickname.startsWith('Guest_') ? guest.nickname : ''
  );
  const [interests, setInterests] = useState<string>(guest?.interests ?? '');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (guest) {
      setGender(guest.gender);
      setAgeConfirmed(guest.ageConfirmed);
      if (guest.interests && !interests) setInterests(guest.interests);
    }
  }, [guest]);

  const toggleTopic = (topic: string) => {
    const current = interests
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (current.includes(topic)) {
      setInterests(current.filter((item) => item !== topic).join(', '));
    } else if (current.length < 6) {
      setInterests([...current, topic].join(', '));
    }
  };

  const selectedTopics = interests
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const matchingRuleText =
    gender === 'male'
      ? t.setup.genderRuleMale
      : gender === 'female'
      ? t.setup.genderRuleFemale
      : t.setup.genderRuleOther;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!ageConfirmed) {
      setError(t.setup.ageError);
      return;
    }

    setSaving(true);
    const result = await saveProfile({
      gender,
      ageConfirmed: true,
      nickname,
      interests,
    });
    setSaving(false);

    if (!result.ok) {
      setError(result.error || 'Could not start matching.');
      return;
    }

    joinQueue();
    navigate('/queue');
  };

  if (bannedReason || guest?.isBanned) {
    return (
      <div className="max-w-xl mx-auto px-4 py-16">
        <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/30 p-8 text-center">
          <AlertCircle className="w-8 h-8 text-rose-600 dark:text-rose-400 mx-auto mb-3" aria-hidden="true" />
          <h1 className="font-display text-2xl font-bold text-[#1E1216] dark:text-white">
            {t.banned.title}
          </h1>
          <p className="mt-2 text-sm text-[#5C454D] dark:text-[#CDBAC2]">
            {bannedReason || t.banned.description}
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-10 lg:py-14">
      <div className="rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-6 sm:p-9">
        <h1 className="font-display text-3xl font-semibold tracking-tight text-[#1E1216] dark:text-white">
          {t.setup.title}
        </h1>
        <p className="mt-2 text-sm text-[#5C454D] dark:text-[#CDBAC2]">{t.setup.subtitle}</p>

        <form onSubmit={handleSubmit} className="mt-8 space-y-7">
          {/* 1. Gender Selection */}
          <div>
            <label className="block text-sm font-semibold text-[#1E1216] dark:text-white mb-3">
              {t.setup.genderLabel}
            </label>
            <div className="grid grid-cols-3 gap-3">
              {(['male', 'female', 'other'] as Gender[]).map((option) => {
                const label =
                  option === 'male'
                    ? t.setup.genderMale
                    : option === 'female'
                    ? t.setup.genderFemale
                    : t.setup.genderOther;
                const active = gender === option;
                return (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setGender(option)}
                    className={`py-3.5 px-4 rounded-xl border text-sm font-semibold transition-colors cursor-pointer ${
                      active
                        ? 'border-rose-600 bg-rose-600 text-white dark:border-rose-500 dark:bg-rose-600'
                        : 'border-[#E7CECE] dark:border-[#3A2532] bg-[#FFFDFD] dark:bg-[#22161E] text-[#3B262D] dark:text-[#EAD8DF] hover:bg-[#FFF2F2] dark:hover:bg-[#2A1B24]'
                    }`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
            <p className="mt-2.5 text-xs text-[#7A616A] dark:text-[#A9929B]">
              {matchingRuleText}
            </p>
          </div>

          {/* 2. Mandatory 18+ Confirmation */}
          <div className="rounded-xl border border-[#F2E0E0] dark:border-[#32202B] bg-[#FFF8F8] dark:bg-[#21151D] p-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={ageConfirmed}
                onChange={(e) => {
                  setAgeConfirmed(e.target.checked);
                  if (e.target.checked) setError(null);
                }}
                className="mt-0.5 w-4 h-4 rounded border-[#D8B6B9] text-rose-600 focus:ring-rose-600"
              />
              <span className="text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5]">
                {t.setup.ageCheckbox}
              </span>
            </label>
          </div>

          {/* 3. Optional Nickname & Interests */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
            <div>
              <label
                htmlFor="setup-nickname"
                className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-1.5"
              >
                {t.setup.nicknameLabel}
              </label>
              <input
                id="setup-nickname"
                type="text"
                maxLength={24}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                placeholder={t.setup.nicknamePlaceholder}
                className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3.5 py-2.5 text-sm text-[#1E1216] dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-600"
              />
            </div>

            <div>
              <label
                htmlFor="setup-interests"
                className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-1.5"
              >
                {t.setup.interestsLabel}
              </label>
              <input
                id="setup-interests"
                type="text"
                maxLength={120}
                value={interests}
                onChange={(e) => setInterests(e.target.value)}
                placeholder={t.setup.interestsPlaceholder}
                className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3.5 py-2.5 text-sm text-[#1E1216] dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-600"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            {t.setup.suggestedTopics.map((topic) => {
              const active = selectedTopics.includes(topic);
              return (
                <button
                  key={topic}
                  type="button"
                  onClick={() => toggleTopic(topic)}
                  className={`px-3.5 py-1.5 rounded-full border text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-rose-600 bg-rose-50 dark:bg-rose-950/60 text-rose-800 dark:text-rose-200'
                      : 'border-[#EED9D9] dark:border-[#32202B] text-[#6E545D] dark:text-[#B39CA5] hover:bg-[#FFF0F0] dark:hover:bg-[#261820]'
                  }`}
                >
                  {topic}
                </button>
              );
            })}
          </div>

          {error && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-sm text-rose-800 dark:text-rose-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          <div className="pt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-t border-[#F2E0E0] dark:border-[#2E1E28]">
            <div className="flex items-center gap-2 text-xs text-[#7A616A] dark:text-[#A9929B]">
              <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              <span>{t.safetyBanner}</span>
            </div>

            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center justify-center gap-2 px-7 py-3 rounded-full bg-rose-600 hover:bg-rose-700 dark:bg-rose-600 dark:hover:bg-rose-500 disabled:opacity-60 text-white font-semibold text-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Heart className="w-4 h-4 fill-current" aria-hidden="true" />
              <span>{saving ? t.setup.saving : t.setup.enterQueue}</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
