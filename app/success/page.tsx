'use client';

import { useEffect, useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

const INSTALL_CMD = 'curl -fsSL https://voxpad.vercel.app/install.sh | bash';

function SuccessContent() {
  const params = useSearchParams();
  const sessionId = params.get('session_id') ?? '';
  const [licenseKey, setLicenseKey] = useState('');
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState<'key' | 'cmd' | null>(null);

  useEffect(() => {
    if (!sessionId) { setError('No session ID in URL.'); setLoading(false); return; }
    fetch(`/api/stripe/session?id=${sessionId}`)
      .then(r => r.json())
      .then((d: { licenseKey?: string; email?: string; error?: string }) => {
        if (d.error) { setError(d.error); return; }
        setLicenseKey(d.licenseKey ?? '');
        setEmail(d.email ?? '');
      })
      .catch(() => setError('Failed to load license key. Contact support.'))
      .finally(() => setLoading(false));
  }, [sessionId]);

  function copy(text: string, which: 'key' | 'cmd') {
    navigator.clipboard.writeText(text);
    setCopied(which);
    setTimeout(() => setCopied(null), 2000);
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-[#0a0a0f]">
        <div className="w-5 h-5 rounded-full border-2 border-violet-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-[#0a0a0f] text-[#f0f0f5] flex flex-col items-center justify-center px-6">
        <p className="text-red-400 text-sm mb-4">{error}</p>
        <Link href="/pricing" className="text-violet-400 text-sm hover:underline">← Back to pricing</Link>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0a0a0f] text-[#f0f0f5] flex flex-col items-center px-6 py-16">
      <div className="w-12 h-12 rounded-full bg-violet-500/20 border border-violet-500/30 flex items-center justify-center text-2xl mb-6">
        ✓
      </div>

      <h1 className="text-3xl font-bold text-white mb-2">You&apos;re in!</h1>
      {email && <p className="text-[#444] text-sm mb-10">Confirmation sent to {email}</p>}

      <div className="w-full max-w-lg space-y-6">

        {/* License key */}
        <div className="bg-[#111116] border border-white/[0.07] rounded-xl p-5">
          <div className="flex items-center justify-between mb-2">
            <p className="text-xs font-semibold text-[#555] uppercase tracking-wider">Your License Key</p>
            <button
              onClick={() => copy(licenseKey, 'key')}
              className="text-xs text-violet-400 hover:text-violet-300 transition-colors"
            >
              {copied === 'key' ? 'Copied!' : 'Copy'}
            </button>
          </div>
          <code className="text-xs text-violet-300 break-all font-mono">{licenseKey}</code>
          <p className="text-xs text-[#333] mt-3">Save this key — you&apos;ll need it during installation.</p>
        </div>

        {/* Install steps */}
        <div className="bg-[#111116] border border-white/[0.07] rounded-xl p-5">
          <p className="text-sm font-semibold text-white mb-4">Install VoxPad on your Mac</p>

          <ol className="space-y-4 text-sm text-[#aaa]">
            <li className="flex gap-3">
              <span className="w-5 h-5 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-400 text-xs flex items-center justify-center shrink-0">1</span>
              <div>
                <p className="text-white mb-2">Open Terminal and run this command:</p>
                <div className="flex items-center gap-2 bg-[#0a0a0f] border border-white/[0.05] rounded-lg px-4 py-2.5">
                  <code className="text-xs text-green-400 font-mono flex-1 break-all">{INSTALL_CMD}</code>
                  <button
                    onClick={() => copy(INSTALL_CMD, 'cmd')}
                    className="text-xs text-violet-400 hover:text-violet-300 shrink-0 transition-colors"
                  >
                    {copied === 'cmd' ? 'Copied!' : 'Copy'}
                  </button>
                </div>
              </div>
            </li>
            <li className="flex gap-3">
              <span className="w-5 h-5 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-400 text-xs flex items-center justify-center shrink-0">2</span>
              <p>When prompted for your license key, paste the key above.</p>
            </li>
            <li className="flex gap-3">
              <span className="w-5 h-5 rounded-full bg-violet-500/20 border border-violet-500/30 text-violet-400 text-xs flex items-center justify-center shrink-0">3</span>
              <p>VoxPad opens in your browser at <span className="text-white font-mono">localhost:3000</span>. Grant microphone and accessibility permissions when prompted.</p>
            </li>
          </ol>
        </div>

        {/* Share note */}
        <div className="bg-[#0d0d12] border border-white/[0.04] rounded-xl p-4">
          <p className="text-xs text-[#444]">
            <span className="text-[#666]">Installing on another Mac?</span> Run the same command on any Mac — each machine needs its own license. Share the VoxPad link, not your key.
          </p>
        </div>

      </div>
    </div>
  );
}

export default function SuccessPage() {
  return (
    <Suspense>
      <SuccessContent />
    </Suspense>
  );
}
