export const dynamic = 'force-dynamic';

export async function POST(req: Request) {
  // When running as a local install with a relay, proxy to the hosted whisper endpoint
  const relayUrl = process.env.VOXPAD_RELAY_URL;
  const licenseKey = process.env.VOXPAD_LICENSE_KEY;
  if (relayUrl && licenseKey) {
    const form = await req.formData().catch(() => null);
    if (!form) return Response.json({ error: 'Invalid form data' }, { status: 400 });
    const res = await fetch(`${relayUrl}/api/whisper-relay`, {
      method: 'POST',
      headers: { 'x-license-key': licenseKey },
      body: form,
    });
    const data = await res.json();
    return Response.json(data, { status: res.status });
  }

  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return Response.json({ error: 'OPENAI_API_KEY not configured' }, { status: 500 });
  }

  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return Response.json({ error: 'Invalid form data' }, { status: 400 });
  }

  const audio = form.get('audio') as File | null;
  if (!audio || audio.size === 0) {
    return Response.json({ error: 'No audio provided' }, { status: 400 });
  }

  const fd = new FormData();
  const ext = audio.type.includes('mp4') ? 'mp4' : audio.type.includes('ogg') ? 'ogg' : 'webm';
  fd.append('file', audio, `recording.${ext}`);
  fd.append('model', 'whisper-1');
  fd.append('language', 'en');

  const res = await fetch('https://api.openai.com/v1/audio/transcriptions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${apiKey}` },
    body: fd,
  });

  if (!res.ok) {
    const msg = await res.text().catch(() => `HTTP ${res.status}`);
    return Response.json({ error: msg }, { status: res.status });
  }

  const { text } = await res.json() as { text: string };
  return Response.json({ text: text?.trim() ?? '' });
}
