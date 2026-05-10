export const dynamic = 'force-dynamic';

export async function GET() {
  const agentUrl = process.env.VOXPAD_AGENT_URL;
  if (!agentUrl) {
    return Response.json({ platform: 'mac', agentConnected: false });
  }
  try {
    const res = await fetch(`${agentUrl}/ping`, {
      signal: AbortSignal.timeout(2000),
    });
    const data = await res.json() as { ok?: boolean; platform?: string };
    return Response.json({ platform: data.platform ?? 'windows', agentConnected: data.ok === true });
  } catch {
    return Response.json({ platform: 'windows', agentConnected: false });
  }
}
