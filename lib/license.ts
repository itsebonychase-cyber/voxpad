import crypto from 'crypto';
import Stripe from 'stripe';

const SECRET = () => {
  const s = process.env.VOXPAD_LICENSE_SECRET;
  if (!s) throw new Error('VOXPAD_LICENSE_SECRET not set');
  return s;
};

export interface LicensePayload {
  c: string; // customerId
  s: string; // subscriptionId
  v: number; // version
}

export function generateLicenseKey(customerId: string, subscriptionId: string): string {
  const payload = Buffer.from(
    JSON.stringify({ c: customerId, s: subscriptionId, v: 1 } satisfies LicensePayload)
  ).toString('base64url');
  const sig = crypto.createHmac('sha256', SECRET()).update(payload).digest('base64url');
  return `vox_${payload}.${sig}`;
}

export function parseLicenseKey(key: string): LicensePayload | null {
  if (!key?.startsWith('vox_')) return null;
  const inner = key.slice(4);
  const dot = inner.lastIndexOf('.');
  if (dot === -1) return null;
  const payload = inner.slice(0, dot);
  const sig = inner.slice(dot + 1);
  const expected = crypto.createHmac('sha256', SECRET()).update(payload).digest('base64url');
  try {
    if (!crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  } catch {
    return null;
  }
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString()) as LicensePayload;
  } catch {
    return null;
  }
}

// In-process cache — TTL 5 minutes. Fine for serverless cold-start model.
const cache = new Map<string, { active: boolean; ts: number }>();
const TTL = 5 * 60 * 1000;

export async function isLicenseActive(licenseKey: string): Promise<boolean> {
  const payload = parseLicenseKey(licenseKey);
  if (!payload) return false;

  const cached = cache.get(payload.s);
  if (cached && Date.now() - cached.ts < TTL) return cached.active;

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  try {
    const sub = await stripe.subscriptions.retrieve(payload.s);
    const active = sub.status === 'active' || sub.status === 'trialing';
    cache.set(payload.s, { active, ts: Date.now() });
    return active;
  } catch {
    return false;
  }
}
