import React, { useState } from 'react';
import { User } from '@supabase/supabase-js';
import { Cloud, CloudOff, RefreshCw, UserPlus, X } from 'lucide-react';
import {
  getSupabaseConfig,
  hasEnvSupabaseConfig,
  saveRuntimeSupabaseConfig,
} from '../utils/supabaseSync';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

export interface SignUpResult {
  signedInImmediately: boolean;
  alreadyExists: boolean;
}

interface CloudSyncModalProps {
  open: boolean;
  user: User | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: number | null;
  onClose: () => void;
  onSignInPassword: (email: string, password: string) => Promise<void>;
  onSignUpPassword: (email: string, password: string, fullName: string) => Promise<SignUpResult>;
  onSendMagicLink: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onConfigSaved: () => void;
}

function formatAuthError(err: unknown): string {
  const raw = err instanceof Error ? err.message : 'Authentication failed';
  const lower = raw.toLowerCase();
  if (lower.includes('rate limit')) {
    return 'Email rate limit reached on Supabase. In Supabase Dashboard → Authentication → Providers → Email, turn OFF "Confirm email" to allow instant account creation without email limits.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email not confirmed yet. Check your inbox (or turn OFF "Confirm email" in Supabase Authentication → Providers → Email).';
  }
  if (lower.includes('invalid login credentials')) {
    return 'Incorrect email or password.';
  }
  return raw;
}

export const CloudSyncModal: React.FC<CloudSyncModalProps> = ({
  open,
  user,
  syncStatus,
  syncError,
  lastSyncedAt,
  onClose,
  onSignInPassword,
  onSignUpPassword,
  onSendMagicLink,
  onSignOut,
  onSyncNow,
  onConfigSaved,
}) => {
  const existingCfg = getSupabaseConfig();
  const envConfigured = hasEnvSupabaseConfig();

  const [authMode, setAuthMode] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [showConfigForm, setShowConfigForm] = useState(!existingCfg);
  const [sbUrl, setSbUrl] = useState(existingCfg?.url ?? '');
  const [sbKey, setSbKey] = useState(existingCfg?.anonKey ?? '');

  if (!open) return null;

  const handleSaveConfig = (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!sbUrl.trim().startsWith('http') || !sbKey.trim()) {
      setError('Enter a valid Supabase Project URL and Publishable Key.');
      return;
    }
    saveRuntimeSupabaseConfig(sbUrl, sbKey);
    setShowConfigForm(false);
    setMessage('Supabase connected. Sign in or create an account.');
    onConfigSaved();
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setBusy(true);
    try {
      if (authMode === 'magic') {
        await onSendMagicLink(email.trim());
        setMessage('Magic link sent to your email.');
      } else if (authMode === 'signup') {
        const res = await onSignUpPassword(email.trim(), password, fullName.trim());
        if (res.alreadyExists) {
          setError('An account with this email already exists. Please use Sign In.');
        } else if (res.signedInImmediately) {
          setMessage('Account created and signed in!');
          onClose();
        } else {
          setMessage(
            'Account created! Check your email to confirm before signing in (or disable "Confirm email" in Supabase Auth settings for instant signup).'
          );
        }
      } else {
        await onSignInPassword(email.trim(), password);
        onClose();
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const displayName =
    (user?.user_metadata?.full_name as string | undefined) || user?.email || '';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="cloud-sync-title"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-xl border border-slate-200 bg-white p-6 shadow-xl">
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-slate-100 text-slate-800">
              {user ? (
                <Cloud className="h-5 w-5 text-emerald-600" />
              ) : (
                <CloudOff className="h-5 w-5 text-slate-500" />
              )}
            </div>
            <div>
              <h3 id="cloud-sync-title" className="text-base font-semibold text-slate-900">
                Account &amp; Sync
              </h3>
              <p className="text-xs text-slate-500">
                Each user has their own private attendance data
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {user ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">
                Active Account
              </p>
              <p className="mt-1 font-semibold text-slate-900">{displayName}</p>
              {displayName !== user.email && (
                <p className="text-xs text-slate-600">{user.email}</p>
              )}
              <p className="mt-1.5 text-xs text-slate-600">
                {syncStatus === 'syncing'
                  ? 'Syncing...'
                  : syncStatus === 'synced'
                  ? 'Synced'
                  : syncStatus === 'error'
                  ? 'Sync error'
                  : 'Connected'}
                {lastSyncedAt &&
                  ` · ${new Date(lastSyncedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })}`}
              </p>
              {syncError && <p className="mt-1.5 text-xs text-red-600">{syncError}</p>}
            </div>

            <div className="flex gap-2.5">
              <button
                type="button"
                disabled={syncStatus === 'syncing'}
                onClick={() => void onSyncNow()}
                className="inline-flex flex-1 items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
              >
                <RefreshCw className={`h-4 w-4 ${syncStatus === 'syncing' ? 'animate-spin' : ''}`} />
                Sync Now
              </button>
              <button
                type="button"
                onClick={() => {
                  setAuthMode('signup');
                  setError(null);
                  setMessage(null);
                  void onSignOut();
                }}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <UserPlus className="h-4 w-4" />
                Switch / Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {!existingCfg || showConfigForm ? (
              <form
                onSubmit={handleSaveConfig}
                className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4"
              >
                <p className="text-xs font-medium text-slate-700">
                  Connect your Supabase project to enable multi-user login and sync.
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Supabase Project URL
                  </label>
                  <input
                    type="url"
                    required
                    value={sbUrl}
                    onChange={(e) => setSbUrl(e.target.value)}
                    placeholder="https://xxxxx.supabase.co"
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-600">
                    Supabase Publishable / Anon Key
                  </label>
                  <input
                    type="text"
                    required
                    value={sbKey}
                    onChange={(e) => setSbKey(e.target.value)}
                    placeholder="sb_publishable_... or eyJhbGciOi..."
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  {existingCfg && (
                    <button
                      type="button"
                      onClick={() => setShowConfigForm(false)}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700"
                    >
                      Cancel
                    </button>
                  )}
                  <button
                    type="submit"
                    className="rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                  >
                    Save Connection
                  </button>
                </div>
              </form>
            ) : (
              <>
                <div className="flex rounded-lg border border-slate-200 bg-slate-50 p-1 text-xs font-medium">
                  {(['signin', 'signup', 'magic'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => {
                        setAuthMode(m);
                        setError(null);
                        setMessage(null);
                      }}
                      className={`flex-1 rounded-md py-1.5 transition-colors ${
                        authMode === m ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-500'
                      }`}
                    >
                      {m === 'signin' ? 'Sign In' : m === 'signup' ? 'Create Account' : 'Magic Link'}
                    </button>
                  ))}
                </div>

                <form onSubmit={handleAuthSubmit} className="space-y-3">
                  {authMode === 'signup' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600">Your Name</label>
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="e.g. Bhupesh"
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-medium text-slate-600">Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                    />
                  </div>

                  {authMode !== 'magic' && (
                    <div>
                      <label className="block text-xs font-medium text-slate-600">Password</label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="At least 6 characters"
                        className="mt-1 w-full rounded-lg border border-slate-200 px-3 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
                      />
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={busy}
                    className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white hover:bg-slate-800 disabled:opacity-50"
                  >
                    {busy
                      ? 'Please wait...'
                      : authMode === 'signin'
                      ? 'Sign In'
                      : authMode === 'signup'
                      ? 'Create Account'
                      : 'Send Magic Link'}
                  </button>
                </form>

                {!envConfigured && (
                  <button
                    type="button"
                    onClick={() => setShowConfigForm(true)}
                    className="text-xs font-medium text-slate-500 underline hover:text-slate-800"
                  >
                    Change Supabase URL / Key
                  </button>
                )}
              </>
            )}

            {error && (
              <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
                {error}
              </p>
            )}
            {message && (
              <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-700">
                {message}
              </p>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
