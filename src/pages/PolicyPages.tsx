import React, { useState } from 'react';
import { CheckCircle2, Mail, ShieldAlert, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { getCopy } from '../i18n/translations';

export function SafetyPage() {
  const { lang, navigate } = useApp();
  const t = getCopy(lang);
  const isTe = lang === 'te';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="font-display text-3xl font-semibold text-[#1E1216] dark:text-white">
        {isTe ? 'భద్రతా మార్గదర్శకాలు (Safety Guidelines)' : 'Safety Guidelines'}
      </h1>
      <p className="mt-3 text-sm text-[#5C454D] dark:text-[#CDBAC2] leading-relaxed">
        {isTe
          ? 'ChatMatch 18 ఏళ్లు మరియు అంతకంటే ఎక్కువ వయస్సు ఉన్న పెద్దల కోసం రూపొందించబడిన అనామక సంభాషణ వేదిక.'
          : 'ChatMatch is built for adults aged 18 and older to enjoy respectful, anonymous 1-to-1 conversations.'}
      </p>

      <div className="mt-6 rounded-2xl border border-amber-300 dark:border-amber-800 bg-amber-50/80 dark:bg-amber-950/30 p-5 flex items-start gap-3">
        <ShieldAlert className="w-5 h-5 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="text-sm font-medium text-amber-950 dark:text-amber-200">{t.safetyBanner}</p>
      </div>

      <div className="mt-8 space-y-6 text-sm text-[#3B262D] dark:text-[#EAD8DF] leading-relaxed">
        <section className="pt-5 border-t border-[#F2E0E0] dark:border-[#2E1E28]">
          <h2 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
            {isTe ? '01. ఖచ్చితమైన నియమాలు' : '01. Zero-Tolerance Rules'}
          </h2>
          <ul className="mt-2 list-disc pl-5 space-y-1.5">
            <li>
              {isTe
                ? '18 ఏళ్లలోపు వారికి పూర్తిగా నిషేధం.'
                : 'Strictly 18+ only. Any suspected minor activity is immediately reported and banned.'}
            </li>
            <li>
              {isTe
                ? 'వేధింపులు, ద్వేషపూరిత ప్రసంగం, బెదిరింపులు లేదా అశ్లీలతకు అనుమతి లేదు.'
                : 'No harassment, hate speech, threats, nudity, or unwanted sexual solicitation.'}
            </li>
            <li>
              {isTe
                ? 'ఫిషింగ్ లింక్‌లు, స్పామ్ లేదా డబ్బు/UPI మోసాలు నిషేధించబడ్డాయి.'
                : 'No spam links, phishing, impersonation, or requests for OTPs, UPI transfers, or money.'}
            </li>
          </ul>
        </section>

        <section className="pt-5 border-t border-[#F2E0E0] dark:border-[#2E1E28]">
          <h2 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
            {isTe ? '02. రిపోర్ట్ మరియు బ్లాక్' : '02. Reporting & Blocking'}
          </h2>
          <p className="mt-2">
            {isTe
              ? 'ఏదైనా అనుచిత ప్రవర్తన ఎదురైతే వెంటనే "Report" లేదా "Block" నొక్కండి. బ్లాక్ చేసిన వినియోగదారులతో మీరు ఎప్పటికీ మళ్ళీ జత చేయబడరు.'
              : 'Use "Report" or "Block" at any time during a chat. Blocked users are permanently excluded from matching with your session again, and repeated reports trigger automated suspensions.'}
          </p>
        </section>
      </div>

      <div className="mt-10">
        <button
          type="button"
          onClick={() => navigate('/setup')}
          className="px-6 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
        >
          {t.nav.startChat}
        </button>
      </div>
    </div>
  );
}

export function PrivacyPage() {
  const { lang, deleteMyData } = useApp();
  const t = getCopy(lang);
  const isTe = lang === 'te';
  const [deleted, setDeleted] = useState(false);

  const handleDelete = async () => {
    await deleteMyData();
    setDeleted(true);
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="font-display text-3xl font-semibold text-[#1E1216] dark:text-white">
        {isTe ? 'గోప్యతా విధానం (Privacy Policy)' : 'Privacy Policy'}
      </h1>
      <div className="mt-6 space-y-6 text-sm text-[#3B262D] dark:text-[#EAD8DF] leading-relaxed">
        <section className="pt-5 border-t border-[#F2E0E0] dark:border-[#2E1E28]">
          <h2 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
            {isTe ? '01. వ్యక్తిగత సమాచారం సేకరించము' : '01. Minimal Anonymous Data'}
          </h2>
          <p className="mt-2">
            {isTe
              ? 'ChatMatch మీ పేరు, ఇమెయిల్, ఫోన్ నంబర్, OTP లేదా ఖచ్చితమైన స్థానాన్ని అడగదు. మీ అనామక సెషన్ కోసం కేవలం అంతర్గత టోకెన్ మాత్రమే ఉపయోగించబడుతుంది.'
              : 'ChatMatch does not collect real names, email addresses, phone numbers, social accounts, or precise geolocation from chat users. An internal random guest session token is stored in an HTTP-only cookie solely to maintain your queue, blocks, and safety compliance.'}
          </p>
        </section>

        <section className="pt-5 border-t border-[#F2E0E0] dark:border-[#2E1E28]">
          <h2 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
            {isTe ? '02. భద్రత మరియు యాంటీ-అబ్యూజ్' : '02. Moderation & Anti-Abuse'}
          </h2>
          <p className="mt-2">
            {isTe
              ? 'దుర్వినియోగాన్ని నిరోధించడానికి హాష్ చేయబడిన పరికర సిగ్నల్ మరియు రిపోర్ట్ చేసిన సందేశాల వివరాలు మాత్రమే పరిశీలించబడతాయి. మేము డేటాను అమ్మము లేదా ఇతర వెబ్‌సైట్‌లలో ట్రాక్ చేయము.'
              : 'We use privacy-preserving hashed session signals strictly to enforce bans and rate limits. We never sell or share data with third parties and never track users across other websites.'}
          </p>
        </section>

        <section className="pt-5 border-t border-[#F2E0E0] dark:border-[#2E1E28]">
          <h2 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
            {isTe ? '03. మీ డేటాను తొలగించండి' : '03. Delete Your Data'}
          </h2>
          <p className="mt-2">
            {isTe
              ? 'మీ అనామక సెషన్ మరియు బ్రౌజర్ ప్రాధాన్యతలను తక్షణమే తొలగించడానికి క్రింది బటన్‌ను ఉపయోగించండి.'
              : 'You can clear your anonymous guest session cookie and locally stored preferences at any time.'}
          </p>
          <div className="mt-4">
            <button
              type="button"
              onClick={handleDelete}
              className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
              <span>{t.controls.deleteMyData}</span>
            </button>
            {deleted && (
              <p className="mt-2 text-xs text-emerald-700 dark:text-emerald-400">
                {t.controls.dataDeleted}
              </p>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

export function TermsPage() {
  const { lang } = useApp();
  const isTe = lang === 'te';

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="font-display text-3xl font-semibold text-[#1E1216] dark:text-white">
        {isTe ? 'సేవా నిబంధనలు (Terms of Service)' : 'Terms of Service'}
      </h1>
      <div className="mt-6 space-y-6 text-sm text-[#3B262D] dark:text-[#EAD8DF] leading-relaxed">
        <section className="pt-5 border-t border-[#F2E0E0] dark:border-[#2E1E28]">
          <h2 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
            {isTe ? '01. అర్హత (18+)' : '01. Eligibility (18+ Only)'}
          </h2>
          <p className="mt-2">
            {isTe
              ? 'ChatMatch ఉపయోగించడానికి మీకు కనీసం 18 సంవత్సరాలు ఉండాలి. తప్పుడు సమాచారం ఇవ్వడం నిషేధించబడింది.'
              : 'By entering the ChatMatch queue, you affirm that you are at least 18 years old. Misrepresenting your age or gender to bypass matching rules violates these terms.'}
          </p>
        </section>

        <section className="pt-5 border-t border-[#F2E0E0] dark:border-[#2E1E28]">
          <h2 className="font-display text-lg font-semibold text-[#1E1216] dark:text-white">
            {isTe ? '02. ఉచిత జెండర్ మ్యాచింగ్' : '02. Fair & Free Matching'}
          </h2>
          <p className="mt-2">
            {isTe
              ? 'జెండర్ మ్యాచింగ్ వినియోగదారులందరికీ ఉచితంగా అందించబడుతుంది. క్యూలో వేచి ఉండే సమయం ప్రస్తుతం ఉన్న వినియోగదారుల సంఖ్యపై ఆధారపడి ఉంటుంది.'
              : 'Gender-based matching is free for all users and operates via strict mutual FIFO queues. ChatMatch makes no guarantee of instant matches or availability of any group at a given time.'}
          </p>
        </section>
      </div>
    </div>
  );
}

export function ContactPage() {
  const { lang } = useApp();
  const isTe = lang === 'te';
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [sent, setSent] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !message.trim()) return;
    setSent(true);
  };

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-12">
      <h1 className="font-display text-3xl font-semibold text-[#1E1216] dark:text-white">
        {isTe ? 'సంప్రదించండి & ఫిర్యాదులు (Contact / Grievance)' : 'Contact & Grievance Officer'}
      </h1>
      <p className="mt-2 text-sm text-[#5C454D] dark:text-[#CDBAC2]">
        {isTe
          ? 'భద్రతా ఫిర్యాదులు, గోప్యతా అభ్యర్థనలు లేదా చట్టపరమైన నోటీసుల కోసం క్రింది ఫారమ్‌ను ఉపయోగించండి.'
          : 'Reach our trust and safety team for grievance escalation, legal inquiries, or data compliance requests.'}
      </p>

      <div className="mt-6 rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-6">
        <div className="flex items-center gap-2.5 text-sm text-[#3B262D] dark:text-[#EAD8DF] pb-4 border-b border-[#F2E0E0] dark:border-[#2E1E28]">
          <Mail className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <span>grievance@chatmatch.example</span>
        </div>

        {sent ? (
          <div className="py-8 text-center">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-2" aria-hidden="true" />
            <p className="text-sm font-medium text-[#1E1216] dark:text-white">
              {isTe
                ? 'మీ ఫిర్యాదు నమోదు చేయబడింది. మా భద్రతా బృందం త్వరలో సమీక్షిస్తుంది.'
                : 'Your grievance notice has been recorded for review by our trust and safety team.'}
            </p>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <div>
              <label className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-1">
                {isTe ? 'మీ ఇమెయిల్ (ప్రత్యుత్తరం కోసం)' : 'Contact email (for reply only)'}
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3.5 py-2 text-sm text-[#1E1216] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-1">
                {isTe ? 'విషయం' : 'Subject'}
              </label>
              <input
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3.5 py-2 text-sm text-[#1E1216] dark:text-white"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-1">
                {isTe ? 'వివరాలు' : 'Details'}
              </label>
              <textarea
                rows={4}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3.5 py-2 text-sm text-[#1E1216] dark:text-white"
              />
            </div>

            <button
              type="submit"
              className="px-6 py-2.5 rounded-full bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
            >
              {isTe ? 'పంపండి' : 'Submit Grievance'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
