import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

// macOS URL scheme for System Settings panels
const PANEL_URLS: Record<string, string> = {
  'accessibility':    'x-apple.systempreferences:com.apple.preference.security?Privacy_Accessibility',
  'screen-recording': 'x-apple.systempreferences:com.apple.preference.security?Privacy_ScreenCapture',
  'microphone':       'x-apple.systempreferences:com.apple.preference.security?Privacy_Microphone',
  'automation':       'x-apple.systempreferences:com.apple.preference.security?Privacy_Automation',
};

export async function POST(req: Request) {
  try {
    const { panel } = await req.json() as { panel: string };
    const url = PANEL_URLS[panel];
    if (!url) return Response.json({ ok: false, error: 'Unknown panel' }, { status: 400 });
    await execAsync(`open "${url}"`);
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
