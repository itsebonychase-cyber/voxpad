import { getStripe } from '@/lib/stripe';
import { generateLicenseKey } from '@/lib/license';

export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  const stripe = getStripe();
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) return Response.json({ error: 'STRIPE_WEBHOOK_SECRET not set' }, { status: 500 });

  const body = await req.text();
  const sig = req.headers.get('stripe-signature') ?? '';

  let event;
  try {
    event = stripe.webhooks.constructEvent(body, sig, secret);
  } catch (err) {
    return Response.json({ error: `Webhook signature failed: ${err}` }, { status: 400 });
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object;
    const customerId = typeof session.customer === 'string' ? session.customer : session.customer?.id;
    const subscriptionId = typeof session.subscription === 'string'
      ? session.subscription
      : session.subscription?.id;

    if (customerId && subscriptionId) {
      const licenseKey = generateLicenseKey(customerId, subscriptionId);
      // Store license key on customer metadata for reference
      await stripe.customers.update(customerId, {
        metadata: { license_key: licenseKey },
      });
    }
  }

  return Response.json({ received: true });
}
