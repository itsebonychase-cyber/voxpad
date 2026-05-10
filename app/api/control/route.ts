import {
  runScript,
  buildFindAndActScript,
  buildClickAtCoordsScript,
  isPermissionError,
} from '@/lib/applescript';

type ControlAction = 'click' | 'right-click' | 'double-click' | 'scroll';

export async function POST(req: Request) {
  const { action, target, direction } = await req.json() as {
    action: ControlAction;
    target?: string;
    direction?: string;
  };

  switch (action) {
    case 'click': {
      if (!target) return Response.json({ ok: false, error: 'No target specified' }, { status: 400 });
      const script = buildFindAndActScript(target, 'click elem');
      const result = await runScript(script, 12000);
      if (result.startsWith('Error')) {
        return Response.json({ ok: false, error: result, isPermissionError: isPermissionError(result) });
      }
      if (result === 'not_found') return Response.json({ ok: false, notFound: true, target });
      return Response.json({ ok: true, elementName: result.slice(8) });
    }

    case 'right-click': {
      if (!target) return Response.json({ ok: false, error: 'No target specified' }, { status: 400 });
      const script = buildClickAtCoordsScript(target, 'right click');
      const result = await runScript(script, 12000);
      if (result.startsWith('Error')) {
        return Response.json({ ok: false, error: result, isPermissionError: isPermissionError(result) });
      }
      if (result === 'not_found') return Response.json({ ok: false, notFound: true, target });
      return Response.json({ ok: true, elementName: result.slice(8) });
    }

    case 'double-click': {
      if (!target) return Response.json({ ok: false, error: 'No target specified' }, { status: 400 });
      const script = buildClickAtCoordsScript(target, 'double click');
      const result = await runScript(script, 12000);
      if (result.startsWith('Error')) {
        return Response.json({ ok: false, error: result, isPermissionError: isPermissionError(result) });
      }
      if (result === 'not_found') return Response.json({ ok: false, notFound: true, target });
      return Response.json({ ok: true, elementName: result.slice(8) });
    }

    case 'scroll': {
      const dir = (direction ?? '').toLowerCase().replace(/^to /, '');
      const scrollScripts: Record<string, string> = {
        down:   'tell application "System Events" to key code 121',
        up:     'tell application "System Events" to key code 116',
        top:    'tell application "System Events" to key code 126 using command down',
        bottom: 'tell application "System Events" to key code 125 using command down',
      };
      const script = scrollScripts[dir];
      if (!script) return Response.json({ ok: false, error: `Unknown scroll direction: ${direction}` }, { status: 400 });
      const result = await runScript(script);
      if (result.startsWith('Error')) {
        return Response.json({ ok: false, error: result, isPermissionError: isPermissionError(result) });
      }
      return Response.json({ ok: true, direction: dir });
    }

    default:
      return Response.json({ ok: false, error: `Unknown action: ${action}` }, { status: 400 });
  }
}
