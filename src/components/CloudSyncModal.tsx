import React, { useState } from 'react';
import { User } from '@supabase/supabase-js';
import { Cloud, CloudOff, LogOut, RefreshCw, X } from 'lucide-react';
import {
  getSupabaseConfig,
  hasEnvSupabaseConfig,
  saveRuntimeSupabaseConfig,
} from '../utils/supabaseSync';

export type SyncStatus = 'local' | 'syncing' | 'synced' | 'error';

interface CloudSyncModalProps {
  open: boolean;
  user: User | null;
  syncStatus: SyncStatus;
  syncError: string | null;
  lastSyncedAt: number | null;
  onClose: () => void;
  onSignInPassword: (email: string, password: string) => Promise<void>;
  onSignUpPassword: (email: string, password: string) => Promise<void>;
  onSendMagicLink: (email: string) => Promise<void>;
  onSignOut: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onConfigSaved: () => void;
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
      setError('Enter a valid Supabase Project URL and Anon Key.');
      return;
    }
    saveRuntimeSupabaseConfig(sbUrl, sbKey);
    setShowConfigForm(false);
    setMessage('Supabase connection saved. You can now sign in.');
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
        setMessage('Magic sign-in link sent! Check your email inbox.');
      } else if (authMode === 'signup') {
        await onSignUpPassword(email.trim(), password);
        setMessage('Account created! Check your email if confirmation is enabled.');
      } else {
        await onSignInPassword(email.trim(), password);
        setMessage('Signed in and synced across devices.');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setBusy(false);
    }
  };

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
              {user ? <Cloud className="h-5 w-5 text-emerald-600" /> : <CloudOff className="h-5 w-5 text-slate-500" />}
            </div>
            <div>
              <h3 id="cloud-sync-title" className="text-base font-semibold text-slate-900">
                Cloud Sync (Supabase)
              </h3>
              <p className="text-xs text-slate-500">
                Sync attendance across your phone and office desktop
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
            aria-label="Close cloud sync modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Connected User View */}
        {user ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-4 text-sm">
              <p className="text-xs font-medium uppercase tracking-wider text-emerald-700">
                Signed In
              </p>
              <p className="mt-1 font-semibold text-slate-900">{user.email}</p>
              <p className="mt-1 text-xs text-slate-600">
                Status:{' '}
                <strong className="font-medium">
                  {syncStatus === 'syncing'
                    ? 'Syncing...'
                    : syncStatus === 'synced'
                    ? 'Synced'
                    : syncStatus === 'error'
                    ? 'Sync error'
                    : 'Local'}
                </strong>
                {lastSyncedAt &&
                  ` · Last synced ${new Date(lastSyncedAt).toLocaleTimeString([], {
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
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <LogOut className="h-4 w-4" />
                Sign Out
              </button>
            </div>
          </div>
        ) : (
          <div className="mt-5 space-y-4">
            {!existingCfg || showConfigForm ? (
              <form onSubmit={handleSaveConfig} className="space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-4">
                <p className="text-xs font-medium text-slate-700">
                  Connect your Supabase Project (or set <code className="rounded bg-slate-200 px-1">VITE_SUPABASE_URL</code> &amp;{' '}
                  <code className="rounded bg-slate-200 px-1">VITE_SUPABASE_ANON_KEY</code> when deploying).
                </p>
                <div>
                  <label className="block text-xs font-medium text-slate-600">Supabase Project URL</label>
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
                  <div>
                    <label className="block text-xs font-medium text-slate-600">Email</label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@company.com"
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
                      ? 'Sign In & Sync'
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
