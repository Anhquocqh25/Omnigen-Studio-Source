import React, { useState } from 'react';
import { KeyRound, LockKeyhole, Send } from 'lucide-react';
import { APP_ACCESS_KEY, TELEGRAM_CONTACT, TELEGRAM_URL } from '../config/accessControl.ts';

type AccessGateProps = {
  onUnlock: () => void;
};

export const AccessGate: React.FC<AccessGateProps> = ({ onUnlock }) => {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');

  const submit = (event: React.FormEvent) => {
    event.preventDefault();
    if (key.trim() === APP_ACCESS_KEY) {
      onUnlock();
      return;
    }
    setError('Key không đúng. Liên hệ Telegram bên dưới để lấy key free.');
  };

  return (
    <main className="flex h-screen w-screen items-center justify-center bg-[#0F1117] px-5 text-slate-100">
      <section className="w-full max-w-md rounded-2xl border border-slate-800 bg-[#151821] p-6 shadow-2xl shadow-black/40">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-purple-600/20 text-purple-300">
            <LockKeyhole size={24} />
          </div>
          <div>
            <h1 className="text-xl font-bold">OmniGen Studio</h1>
            <p className="mt-1 text-sm text-slate-400">Nhập app key để mở ứng dụng.</p>
          </div>
        </div>

        <form onSubmit={submit} className="mt-6">
          <label className="text-sm font-semibold text-slate-200" htmlFor="app-access-key">
            Nhập app key
          </label>
          <div className="mt-2 flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 focus-within:border-purple-400 focus-within:ring-2 focus-within:ring-purple-500/20">
            <KeyRound size={18} className="shrink-0 text-slate-500" />
            <input
              id="app-access-key"
              value={key}
              onChange={(event) => {
                setKey(event.target.value);
                setError('');
              }}
              type="password"
              autoFocus
              placeholder="Dán key của bạn"
              className="min-w-0 flex-1 bg-transparent py-1 text-sm text-slate-100 outline-none placeholder:text-slate-600"
            />
          </div>

          {error && <p className="mt-3 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-sm text-red-200">{error}</p>}

          <button
            type="submit"
            className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-purple-600 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-purple-500"
          >
            <KeyRound size={16} />
            Mở app
          </button>
        </form>

        <a
          href={TELEGRAM_URL}
          target="_blank"
          rel="noreferrer"
          className="mt-5 flex items-center justify-center gap-2 rounded-xl border border-slate-800 bg-slate-900/70 px-4 py-3 text-sm font-semibold text-cyan-200 transition hover:border-cyan-400/60 hover:text-cyan-100"
        >
          <Send size={16} />
          Liên hệ Telegram {TELEGRAM_CONTACT} để lấy key free
        </a>
      </section>
    </main>
  );
};
