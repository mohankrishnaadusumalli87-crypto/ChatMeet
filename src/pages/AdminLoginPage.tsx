import React, { useEffect, useState } from 'react';
import { signInWithPopup } from 'firebase/auth';
import { Lock, Shield } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { auth, googleAuthProvider } from '../lib/firebase';

export interface AdminSession {
  token: string;
  admin: {
    id: number;
    email: string;
    role: string;
  };
}

export function AdminLoginPage({
  onAuthenticated,
}: {
  onAuthenticated: (session: AdminSession) => void;
}) {
  const { navigate } = useApp();
  const [needsSetup, setNeedsSetup] = useState<boolean | null>(null);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/admin/bootstrap-status')
      .then((r) => r.json())
      .then((data) => setNeedsSetup(Boolean(data.needsSetup)))
      .catch(() => setNeedsSetup(false));
  }, []);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const endpoint = needsSetup ? '/api/admin/bootstrap' : '/api/admin/login';
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Authentication failed');
        setLoading(false);
        return;
      }
      onAuthenticated({ token: data.token, admin: data.admin });
      navigate('/admin');
    } catch {
      setError('Network error during sign-in');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setError(null);
    setLoading(true);
    try {
      const result = await signInWithPopup(auth, googleAuthProvider);
      const idToken = await result.user.getIdToken();
      const res = await fetch('/api/admin/firebase-login', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
        },
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Google Sign-In not authorized for admin access');
        setLoading(false);
        return;
      }
      onAuthenticated({ token: data.token, admin: data.admin });
      navigate('/admin');
    } catch (err: any) {
      setError(err?.message || 'Google Sign-In cancelled or failed');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-md mx-auto px-4 py-16">
      <div className="rounded-2xl border border-[#EED9D9] dark:border-[#32202B] bg-white dark:bg-[#191016] p-7">
        <div className="flex items-center gap-2.5">
          <Lock className="w-5 h-5 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <h1 className="font-display text-2xl font-semibold text-[#1E1216] dark:text-white">
            {needsSetup ? 'Initialize Admin Account' : 'Admin Sign In'}
          </h1>
        </div>

        <p className="mt-2 text-xs text-[#5C454D] dark:text-[#CDBAC2] leading-relaxed">
          {needsSetup
            ? 'No administrator account exists yet. Create the primary administrator credentials to unlock the moderation console.'
            : 'Restricted to authorized ChatMatch moderators and administrators.'}
        </p>

        <form onSubmit={handlePasswordSubmit} className="mt-6 space-y-4">
          <div>
            <label
              htmlFor="admin-email"
              className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-1"
            >
              Admin Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@chatmatch.example"
              className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3.5 py-2.5 text-sm text-[#1E1216] dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-600"
            />
          </div>

          <div>
            <label
              htmlFor="admin-password"
              className="block text-sm font-medium text-[#2F1D23] dark:text-[#F0DFE5] mb-1"
            >
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Minimum 8 characters"
              className="w-full rounded-xl border border-[#E5CCCC] dark:border-[#3A2532] bg-white dark:bg-[#130C10] px-3.5 py-2.5 text-sm text-[#1E1216] dark:text-white focus:outline-none focus:ring-2 focus:ring-rose-600"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-800 dark:text-rose-200">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading || needsSetup === null}
            className="w-full py-2.5 px-4 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {loading
              ? 'Verifying...'
              : needsSetup
              ? 'Claim Admin Account'
              : 'Sign In with Email'}
          </button>
        </form>

        <div className="my-5 flex items-center gap-3 text-xs text-[#8D727B]">
          <div className="flex-1 h-px bg-[#F2E0E0] dark:bg-[#2E1E28]" />
          <span>or</span>
          <div className="flex-1 h-px bg-[#F2E0E0] dark:bg-[#2E1E28]" />
        </div>

        <button
          type="button"
          disabled={loading}
          onClick={handleGoogleSignIn}
          className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-full border border-[#E7CECE] dark:border-[#3A2532] bg-white dark:bg-[#130C10] hover:bg-[#FFF0F0] dark:hover:bg-[#24171F] text-sm font-medium text-[#1E1216] dark:text-[#EAD8DF] cursor-pointer"
        >
          <Shield className="w-4 h-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <span>Sign In with Google (Firebase Auth)</span>
        </button>
      </div>
    </div>
  );
}
