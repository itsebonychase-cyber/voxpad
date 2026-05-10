import { getStripe } from '@/lib/stripe';
import { generateLicenseKey } from '@/lib/license';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const sessionId = searchParams.get('id');
  if (!sessionId) return Response.json({ error: 'Missing session id' }, { status: 400 });

  const stripe = getStripe();
  const session = await stripe.checkout.sessions.retrieve(sessionId);

  const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
  const subscriptionId = typeof session.subscription === 'string'
    ? session.subscription
    : session.subscription?.id;

  if (!customerId || !subscriptionId) {
    return Response.json({ error: 'Payment incomplete' }, { status: 400 });
  }

  const licenseKey = generateLicenseKey(customerId, subscriptionId);
  return Response.json({ licenseKey, email: session.customer_details?.email ?? '' });
}
