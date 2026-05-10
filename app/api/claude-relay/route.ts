import Anthropic from '@anthropic-ai/sdk';
import { isLicenseActive } from '@/lib/license';

export const dynamic = 'force-dynamic';

const client = new Anthropic();

export async function POST(req: Request) {
  const licenseKey = req.headers.get('x-license-key') ?? '';
  if (!licenseKey) {
    return Response.json({ error: 'Missing license key' }, { status: 401 });
  }

  const active = await isLicenseActive(licenseKey);
  if (!active) {
    return Response.json({ error: 'Invalid or expired license' }, { status: 403 });
  }

  let body: Anthropic.MessageCreateParamsNonStreaming;
  try {
    body = await req.json();
  } catch {
    return Response.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const response = await client.messages.create({
    model: body.model ?? 'claude-opus-4-7',
    max_tokens: body.max_tokens ?? 1024,
    system: body.system,
    tools: body.tools,
    messages: body.messages,
  });

  return Response.json(response);
}
