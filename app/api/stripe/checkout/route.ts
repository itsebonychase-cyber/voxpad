import { getStripe } from '@/lib/stripe';

export async function POST(req: Request) {
  const { email } = await req.json().catch(() => ({ email: undefined })) as { email?: string };

  const priceId = process.env.STRIPE_PRICE_ID;
  if (!priceId) return Response.json({ error: 'STRIPE_PRICE_ID not configured' }, { status: 500 });

  const origin = req.headers.get('origin') ?? process.env.NEXT_PUBLIC_APP_URL ?? 'https://voxpad.vercel.app';
  const stripe = getStripe();

  const session = await stripe.checkout.sessions.create({
    mode: 'subscription',
    payment_method_types: ['card'],
    line_items: [{ price: priceId, quantity: 1 }],
    subscription_data: { trial_period_days: 7 },
    customer_email: email,
    success_url: `${origin}/success?session_id={CHECKOUT_SESSION_ID}`,
    cancel_url: `${origin}/pricing`,
    allow_promotion_codes: true,
  });

  return Response.json({ url: session.url });
}
