import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { stdout } = await execAsync('pbpaste');
    return Response.json({ text: stdout });
  } catch {
    return Response.json({ text: '' });
  }
}

export async function POST(req: Request) {
  try {
    const { text } = await req.json() as { text: string };
    await new Promise<void>((resolve, reject) => {
      const child = exec('pbcopy');
      child.stdin!.on('error', reject);
      child.on('close', code => code === 0 ? resolve() : reject(new Error('pbcopy failed')));
      child.stdin!.write(text);
      child.stdin!.end();
    });
    return Response.json({ ok: true });
  } catch {
    return Response.json({ ok: false }, { status: 500 });
  }
}
