'use client';

import { useState } from 'react';
import Link from 'next/link';

const FEATURES = [
  'Voice commands that control your entire Mac',
  'AI agent powered by Claude Opus',
  'Wake word activation ("Hey VoxPad")',
  'Whisper fallback for noisy environments',
  'Mobile companion — use your phone as a mic',
  'App integrations: Calendar, Reminders, Mail, Messages',
  'Screen vision — click anything by description',
  'Windows PC support via companion agent',
  'Floating mini-window mode',
  'Unlimited commands',
];

export default function PricingPage() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function handleCheckout() {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/stripe/checkout', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() || undefined }),
      });
      const data = await res.json() as { url?: string; error?: string };
      if (!res.ok || !data.url) throw new Error(data.error ?? 'Checkout failed');
      window.location.href = data.url;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong');
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-[#f0f0f5] flex flex-col items-center px-6 py-16">
      <Link href="/" className="text-[#444] text-sm mb-12 hover:text-[#666] transition-colors">
        ← Back
      </Link>

      <div className="inline-flex items-center gap-2 bg-violet-500/10 border border-violet-500/20 text-violet-400 text-xs font-medium px-3 py-1.5 rounded-full mb-6 tracking-wide">
        <span className="w-1.5 h-1.5 rounded-full bg-violet-400 inline-block" />
        7-day free trial — no credit card friction
      </div>

      <h1 className="text-4xl font-bold text-white text-center mb-2">
        One plan. Everything included.
      </h1>
      <p className="text-[#555] text-lg mb-12 text-center">
        Cancel anytime. Runs locally on your Mac.
      </p>

      {/* Pricing card */}
      <div className="w-full max-w-sm bg-[#111116] border border-white/[0.07] rounded-2xl p-8 mb-8">
        <div className="flex items-end gap-1 mb-1">
          <span className="text-5xl font-bold text-white">$9</span>
          <span className="text-[#444] mb-2">/month</span>
        </div>
        <p className="text-[#444] text-sm mb-6">after your free trial</p>

        <ul className="space-y-3 mb-8">
          {FEATURES.map(f => (
            <li key={f} className="flex items-start gap-2 text-sm text-[#aaa]">
              <span className="text-violet-400 mt-0.5 shrink-0">✓</span>
              {f}
            </li>
          ))}
        </ul>

        <input
          type="email"
          placeholder="Email (optional)"
          value={email}
          onChange={e => setEmail(e.target.value)}
          className="w-full bg-[#0a0a0f] border border-white/[0.08] rounded-lg px-4 py-2.5 text-sm text-white placeholder-[#333] mb-3 outline-none focus:border-violet-500/50"
        />

        {error && <p className="text-red-400 text-xs mb-3">{error}</p>}

        <button
          onClick={handleCheckout}
          disabled={loading}
          className="w-full bg-violet-600 hover:bg-violet-500 disabled:opacity-50 text-white font-semibold py-3 rounded-xl transition-colors"
        >
          {loading ? 'Redirecting…' : 'Start free trial'}
        </button>

        <p className="text-center text-xs text-[#333] mt-4">
          Powered by Stripe · Secure checkout
        </p>
      </div>

      <p className="text-[#333] text-xs text-center max-w-xs">
        VoxPad runs entirely on your Mac. Your voice never leaves your device. AI calls are proxied through our servers using your license key.
      </p>
    </div>
  );
}
