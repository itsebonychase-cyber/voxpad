import { networkInterfaces } from 'os';

export const dynamic = 'force-dynamic';

export async function GET() {
  const nets = networkInterfaces();
  for (const ifaces of Object.values(nets)) {
    for (const iface of ifaces ?? []) {
      if (iface.family === 'IPv4' && !iface.internal) {
        return Response.json({ ip: iface.address });
      }
    }
  }
  return Response.json({ ip: null });
}
