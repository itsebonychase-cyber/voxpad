import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { stdout } = await execAsync(
      `osascript -e 'tell application "System Events" to name of first process whose frontmost is true'`
    );
    return Response.json({ app: stdout.trim() });
  } catch {
    return Response.json({ app: '' });
  }
}
