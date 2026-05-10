import { exec } from 'child_process';
import { promisify } from 'util';

const execAsync = promisify(exec);

export async function runScript(script: string, timeoutMs = 8000): Promise<string> {
  try {
    const { stdout } = await execAsync(
      `osascript << 'APPLESCRIPT'\n${script}\nAPPLESCRIPT`,
      { timeout: timeoutMs }
    );
    return stdout.trim() || 'OK';
  } catch (err) {
    const raw = err instanceof Error ? err.message : String(err);
    const match = raw.match(/execution error: (.+?) \(-\d+\)/) ||
                  raw.match(/error: (.+)/i);
    return `Error: ${match ? match[1].trim() : 'Action failed — check Accessibility permission'}`;
  }
}

/** Sanitise a user-supplied target name for use inside an AppleScript string literal. */
export function sanitise(s: string): string {
  return s.replace(/["\\\r\n]/g, '').trim().toLowerCase();
}

/**
 * Find a UI element by name/description (fast shallow pass then deep pass)
 * and execute actionScript (which receives the variable `elem`).
 */
export function buildFindAndActScript(targetName: string, actionScript: string): string {
  const safe = sanitise(targetName);
  return `
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    set targetName to "${safe}"
    set resultMsg to "not_found"

    -- Fast pass: direct children of each window
    repeat with w in windows
      try
        set topElems to UI elements of w
        repeat with elem in topElems
          try
            set n to (name of elem as string)
            if n is not "" and n contains targetName then
              ${actionScript}
              set resultMsg to "clicked:" & n
              return resultMsg
            end if
          end try
          try
            set d to (description of elem as string)
            if d is not "" and d contains targetName then
              ${actionScript}
              set resultMsg to "clicked:" & d
              return resultMsg
            end if
          end try
        end repeat
      end try
    end repeat

    -- Deep pass: entire contents (slower, handles nested elements)
    repeat with w in windows
      try
        set allItems to entire contents of w
        repeat with elem in allItems
          try
            set n to (name of elem as string)
            if n is not "" and n contains targetName then
              ${actionScript}
              return "clicked:" & n
            end if
          end try
          try
            set d to (description of elem as string)
            if d is not "" and d contains targetName then
              ${actionScript}
              return "clicked:" & d
            end if
          end try
        end repeat
      end try
    end repeat

    return resultMsg
  end tell
end tell`;
}

/** Find element, get its centre coords, then perform right-click or double-click at those coords. */
export function buildClickAtCoordsScript(targetName: string, clickType: 'right click' | 'double click'): string {
  const safe = sanitise(targetName);
  return `
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    set targetName to "${safe}"

    repeat with w in windows
      try
        set allItems to entire contents of w
        repeat with elem in allItems
          try
            set n to (name of elem as string)
            set d to (description of elem as string)
            if (n is not "" and n contains targetName) or (d is not "" and d contains targetName) then
              set pos to position of elem
              set sz to size of elem
              set cx to (item 1 of pos) + ((item 1 of sz) / 2) as integer
              set cy to (item 2 of pos) + ((item 2 of sz) / 2) as integer
              ${clickType} at {cx, cy}
              if n is not "" then
                return "clicked:" & n
              else
                return "clicked:" & d
              end if
            end if
          end try
        end repeat
      end try
    end repeat

    return "not_found"
  end tell
end tell`;
}

export function isPermissionError(msg: string): boolean {
  const l = msg.toLowerCase();
  return l.includes('accessibility') || l.includes('permission') ||
         l.includes('not allowed')   || l.includes('screen recording');
}
