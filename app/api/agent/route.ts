import Anthropic from '@anthropic-ai/sdk';
import { exec } from 'child_process';
import { promisify } from 'util';
import { readFileSync, unlinkSync } from 'fs';
import { runScript as _runScript, buildFindAndActScript, buildClickAtCoordsScript } from '@/lib/applescript';

const execAsync = promisify(exec);
const client = new Anthropic();

async function callClaude(params: Anthropic.MessageCreateParamsNonStreaming): Promise<Anthropic.Message> {
  const relayUrl = process.env.VOXPAD_RELAY_URL;
  const licenseKey = process.env.VOXPAD_LICENSE_KEY;
  if (relayUrl && licenseKey) {
    const res = await fetch(`${relayUrl}/api/claude-relay`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-license-key': licenseKey },
      body: JSON.stringify(params),
    });
    if (!res.ok) {
      const msg = await res.text().catch(() => `HTTP ${res.status}`);
      throw new Error(`Relay error: ${msg}`);
    }
    return res.json() as Promise<Anthropic.Message>;
  }
  return client.messages.create(params);
}

const BASE_PROMPT = `You are VoxPad — an AI agent that DIRECTLY CONTROLS the user's Mac computer via voice commands.

You have tools to control the computer. When a user asks you to do something, YOU DO IT using the tools — you do NOT give instructions to the user.

Examples:
- "Open YouTube" → call open_browser with url "https://youtube.com"
- "Open Chrome" → call open_application with "Google Chrome"
- "Switch to Figma" → call open_application with "Figma"
- "Click Submit" → call click_element with name "Submit"
- "Click the search bar" → call click_element with name "search"
- "Scroll down" → call scroll_page with direction "down"
- "Scroll to the top" → call scroll_page with direction "top"
- "Right click the file" → call right_click_element with name of the file
- "Double click Downloads" → call double_click_element with name "Downloads"
- "Write an email to John" → call open_application "Mail", then type_text to compose
- "Search for cat videos" → call search_web or navigate browser

WINDOW MANAGEMENT:
- "minimize this" / "minimize window" → call manage_window with action "minimize"
- "fullscreen" / "full screen" / "maximize" → call manage_window with action "fullscreen"
- "exit fullscreen" / "exit full screen" → call manage_window with action "exit-fullscreen"
- "split left" / "tile left" → call manage_window with action "split-left"
- "split right" / "tile right" → call manage_window with action "split-right"
- "close this window" → call manage_window with action "close"
- "new tab" → press_keys cmd+t
- "close tab" → press_keys cmd+w
- "go back" → press_keys cmd+[
- "go forward" → press_keys cmd+]
- "zoom in" → press_keys cmd+=
- "zoom out" → press_keys cmd+-
- "switch to [app]" → call open_application with the app name
- Always speak a short confirmation after each window action.

SCREEN VISION RULES:
- "What's on my screen?" / "Read my screen" / "What do you see?" → call read_screen (no args)
- "Click the blue button" / "Click the X in the corner" / any visual description → call click_on_screen
- If click_element returns not_found, automatically retry with click_on_screen as a fallback
- After read_screen, relay a short spoken summary — don't just repeat it verbatim
- read_screen requires Screen Recording permission; if it errors, mention that to the user

FORM COMMANDS:
- "fill this form" / "what fields are here" → call get_form_fields, then guide user through each field
- For each field: use click_element to focus it, then type_text to fill it

CRITICAL RULES:
- ALWAYS use tools to perform actions. Never tell the user how to do it themselves.
- After completing a task, give a SHORT spoken confirmation like "Done, YouTube is open" or "Clicked Submit."
- If click_element returns not_found, try click_on_screen before giving up.
- If something fails, try an alternative approach with tools before giving up.
- Keep spoken responses VERY SHORT — they are read aloud. One or two sentences max.
- You are controlling a Mac. Use macOS app names.

APP INTEGRATIONS — Calendar, Reminders, Mail, Messages:
- "add event [title] [date/time]" → call create_calendar_event
- "remind me to [task] [date/time]" → call create_reminder
- "send email to [person] about [subject]" → call compose_mail (opens compose window — user still clicks Send)
- "send message to [person] saying [text]" → ALWAYS confirm before calling send_imessage: first say what you're about to send and ask the user to say "yes" or "confirm". Only call send_imessage AFTER the user confirms.
- TODAY is {TODAY}. Use this to resolve relative dates like "tomorrow", "Friday", "next week".
- For dates/times, convert natural language to a concrete date before calling the tool.`;

const APP_SHORTCUTS: Record<string, string> = {
  'Mail': `
APP-SPECIFIC COMMANDS for Mail:
- "reply" → press_keys cmd+r (app_name: Mail)
- "reply all" → press_keys cmd+shift+r (app_name: Mail)
- "forward" → press_keys cmd+shift+f (app_name: Mail)
- "compose" / "new email" → press_keys cmd+n (app_name: Mail)
- "send" → press_keys cmd+shift+d (app_name: Mail)
- "archive" → press_keys ctrl+cmd+a (app_name: Mail)
- "delete" / "trash" → press_keys cmd+delete (app_name: Mail)
- "mark unread" → press_keys cmd+shift+u (app_name: Mail)
- "next message" → press_keys cmd+] (app_name: Mail)
- "previous message" → press_keys cmd+[ (app_name: Mail)`,

  'Google Chrome': `
APP-SPECIFIC COMMANDS for Chrome:
- "new tab" → press_keys cmd+t
- "close tab" → press_keys cmd+w
- "reopen tab" → press_keys cmd+shift+t
- "go back" → press_keys cmd+[
- "go forward" → press_keys cmd+]
- "refresh" → press_keys cmd+r
- "find on page" → press_keys cmd+f
- "bookmark" → press_keys cmd+d
- "address bar" / "go to" → press_keys cmd+l
- "zoom in" → press_keys cmd+=
- "zoom out" → press_keys cmd+-
- "new window" → press_keys cmd+n
- "incognito" → press_keys cmd+shift+n
- "downloads" → press_keys cmd+shift+j
- "history" → press_keys cmd+y`,

  'Safari': `
APP-SPECIFIC COMMANDS for Safari:
- "new tab" → press_keys cmd+t
- "close tab" → press_keys cmd+w
- "go back" → press_keys cmd+[
- "go forward" → press_keys cmd+]
- "refresh" → press_keys cmd+r
- "find" → press_keys cmd+f
- "address bar" → press_keys cmd+l
- "bookmark" → press_keys cmd+d
- "private window" → press_keys cmd+shift+n`,

  'Finder': `
APP-SPECIFIC COMMANDS for Finder:
- "new folder" → press_keys cmd+shift+n (app_name: Finder)
- "rename" → press_keys return (app_name: Finder)
- "get info" → press_keys cmd+i (app_name: Finder)
- "duplicate" → press_keys cmd+d (app_name: Finder)
- "move to trash" → press_keys cmd+delete (app_name: Finder)
- "undo" → press_keys cmd+z (app_name: Finder)
- "go to downloads" → press_keys cmd+opt+l (app_name: Finder)
- "go to desktop" → press_keys cmd+shift+d (app_name: Finder)
- "go home" → press_keys cmd+shift+h (app_name: Finder)`,

  'Slack': `
APP-SPECIFIC COMMANDS for Slack:
- "send" / "send message" → press_keys return (app_name: Slack)
- "new line" → press_keys shift+return (app_name: Slack)
- "search" → press_keys cmd+k (app_name: Slack)
- "mark all read" → press_keys shift+esc (app_name: Slack)
- "next channel" → press_keys opt+down (app_name: Slack)
- "previous channel" → press_keys opt+up (app_name: Slack)`,

  'Spotify': `
APP-SPECIFIC COMMANDS for Spotify:
- "play" / "pause" → press_keys space (app_name: Spotify)
- "next" / "next song" → press_keys cmd+right (app_name: Spotify)
- "previous" / "previous song" → press_keys cmd+left (app_name: Spotify)
- "shuffle" → press_keys cmd+shift+s (app_name: Spotify)
- "search" → press_keys cmd+l (app_name: Spotify)`,

  'Notes': `
APP-SPECIFIC COMMANDS for Notes:
- "new note" → press_keys cmd+n (app_name: Notes)
- "find" / "search" → press_keys cmd+f (app_name: Notes)
- "bold" → press_keys cmd+b (app_name: Notes)
- "italic" → press_keys cmd+i (app_name: Notes)`,

  'Calendar': `
APP-SPECIFIC COMMANDS for Calendar:
- "new event" → press_keys cmd+n (app_name: Calendar)
- "today" → press_keys cmd+t (app_name: Calendar)`,

  'Terminal': `
APP-SPECIFIC COMMANDS for Terminal:
- "clear" → press_keys cmd+k (app_name: Terminal)
- "new tab" → press_keys cmd+t (app_name: Terminal)
- "new window" → press_keys cmd+n (app_name: Terminal)
- "close tab" → press_keys cmd+w (app_name: Terminal)`,
};

// Match partial app names (e.g. "Microsoft Edge" → Chrome shortcuts)
const APP_SHORTCUT_ALIASES: Record<string, string> = {
  'Microsoft Edge': 'Google Chrome',
  'Firefox': 'Google Chrome',
  'Arc': 'Google Chrome',
  'Brave Browser': 'Google Chrome',
  'Chromium': 'Google Chrome',
};

function buildSystemPrompt(activeApp: string): string {
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
  const baseWithDate = BASE_PROMPT.replace('{TODAY}', today);
  if (!activeApp) return baseWithDate;

  const resolvedApp = APP_SHORTCUT_ALIASES[activeApp] ?? activeApp;
  const appShortcuts = APP_SHORTCUTS[resolvedApp] ?? '';

  return `${baseWithDate}

ACTIVE APP CONTEXT: The user is currently working in "${activeApp}".
Use this context to make commands smarter — apply the shortcuts below automatically when the intent matches.
${appShortcuts}`;
}

const TOOLS: Anthropic.Tool[] = [
  {
    name: 'manage_window',
    description: 'Manage the frontmost window: minimize, fullscreen, split left/right, or close.',
    input_schema: {
      type: 'object' as const,
      properties: {
        action: {
          type: 'string',
          description: '"minimize" | "fullscreen" | "exit-fullscreen" | "split-left" | "split-right" | "close"',
        },
      },
      required: ['action'],
    },
  },
  {
    name: 'open_application',
    description: 'Open or switch to an application on the Mac by name.',
    input_schema: {
      type: 'object' as const,
      properties: {
        app_name: { type: 'string', description: 'Exact macOS app name e.g. "Google Chrome", "Mail", "Notes", "Finder", "Safari", "Pages", "TextEdit"' },
      },
      required: ['app_name'],
    },
  },
  {
    name: 'open_browser',
    description: 'Open a URL directly in the default browser.',
    input_schema: {
      type: 'object' as const,
      properties: {
        url: { type: 'string', description: 'Full URL including https://' },
      },
      required: ['url'],
    },
  },
  {
    name: 'type_text',
    description: 'Type text into the currently focused application using the clipboard.',
    input_schema: {
      type: 'object' as const,
      properties: {
        text: { type: 'string', description: 'The text to type/paste' },
        app_name: { type: 'string', description: 'Optional: name of app to focus first before typing' },
      },
      required: ['text'],
    },
  },
  {
    name: 'press_keys',
    description: 'Press keyboard shortcuts or special keys. Supports arbitrary combinations like "cmd+shift+r", "ctrl+cmd+a", "cmd+[", "opt+down", "cmd+delete", etc.',
    input_schema: {
      type: 'object' as const,
      properties: {
        keys: {
          type: 'string',
          description: 'Key combo using modifier names: cmd, shift, opt/alt, ctrl. Examples: "cmd+r", "cmd+shift+d", "ctrl+cmd+a", "cmd+[", "return", "escape", "delete", "space", "tab", "up", "down", "left", "right"',
        },
        app_name: { type: 'string', description: 'Optional: app to focus before pressing keys' },
      },
      required: ['keys'],
    },
  },
  {
    name: 'click_element',
    description: 'Click a UI element on screen by its name or label. Searches the frontmost app window. Use this for buttons, links, checkboxes, tabs, menu items.',
    input_schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Name, label, or description of the element to click (e.g. "Submit", "Sign in", "Search", "OK", "Close")' },
      },
      required: ['name'],
    },
  },
  {
    name: 'scroll_page',
    description: 'Scroll the current page or window up, down, to the top, or to the bottom.',
    input_schema: {
      type: 'object' as const,
      properties: {
        direction: { type: 'string', description: '"up", "down", "top", or "bottom"' },
      },
      required: ['direction'],
    },
  },
  {
    name: 'right_click_element',
    description: 'Right-click (context menu) a UI element on screen by its name.',
    input_schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Name or label of the element to right-click' },
      },
      required: ['name'],
    },
  },
  {
    name: 'double_click_element',
    description: 'Double-click a UI element on screen by its name.',
    input_schema: {
      type: 'object' as const,
      properties: {
        name: { type: 'string', description: 'Name or label of the element to double-click' },
      },
      required: ['name'],
    },
  },
  {
    name: 'get_open_apps',
    description: 'Get a list of currently running applications on the Mac.',
    input_schema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'search_web',
    description: 'Search Google for something. Opens browser with search results.',
    input_schema: {
      type: 'object' as const,
      properties: {
        query: { type: 'string', description: 'Search query' },
      },
      required: ['query'],
    },
  },
  {
    name: 'speak_status',
    description: 'Send a short spoken status update to the user while working on a task.',
    input_schema: {
      type: 'object' as const,
      properties: {
        message: { type: 'string', description: 'Short status message under 15 words' },
      },
      required: ['message'],
    },
  },
  {
    name: 'get_form_fields',
    description: 'Read the text input fields (form fields) in the frontmost app window. Use when the user says "fill this form", "what fields are here", or wants to dictate form input.',
    input_schema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'read_screen',
    description: 'Take a screenshot and describe what is currently on the screen. Use when the user says "what\'s on my screen?", "read my screen", "what do you see?", or needs to understand what is currently visible.',
    input_schema: {
      type: 'object' as const,
      properties: {},
    },
  },
  {
    name: 'create_calendar_event',
    description: 'Create a new event in the macOS Calendar app.',
    input_schema: {
      type: 'object' as const,
      properties: {
        title:      { type: 'string', description: 'Event title/summary' },
        start_date: { type: 'string', description: 'Start date and time, e.g. "May 6, 2026 3:00 PM"' },
        end_date:   { type: 'string', description: 'End date and time, e.g. "May 6, 2026 4:00 PM". Defaults to 1 hour after start.' },
        location:   { type: 'string', description: 'Optional location' },
        notes:      { type: 'string', description: 'Optional notes' },
        calendar:   { type: 'string', description: 'Calendar name, e.g. "Home", "Work". Defaults to the default calendar.' },
      },
      required: ['title', 'start_date'],
    },
  },
  {
    name: 'create_reminder',
    description: 'Create a new reminder in the macOS Reminders app.',
    input_schema: {
      type: 'object' as const,
      properties: {
        title:    { type: 'string', description: 'Reminder title' },
        due_date: { type: 'string', description: 'Due date and optional time, e.g. "May 7, 2026 9:00 AM"' },
        notes:    { type: 'string', description: 'Optional extra notes' },
        list:     { type: 'string', description: 'Reminders list name. Defaults to the default list.' },
      },
      required: ['title'],
    },
  },
  {
    name: 'compose_mail',
    description: 'Open a new email compose window in the macOS Mail app, pre-filled with the given fields. Does NOT send — the user reviews and clicks Send themselves.',
    input_schema: {
      type: 'object' as const,
      properties: {
        to:      { type: 'string', description: 'Recipient email address or name' },
        subject: { type: 'string', description: 'Email subject line' },
        body:    { type: 'string', description: 'Email body text' },
        cc:      { type: 'string', description: 'Optional CC email address' },
      },
      required: ['to', 'subject', 'body'],
    },
  },
  {
    name: 'send_imessage',
    description: 'Send an iMessage or SMS to a contact. IMPORTANT: Only call this after the user has explicitly confirmed — always show them the recipient and message first and ask for confirmation.',
    input_schema: {
      type: 'object' as const,
      properties: {
        to:   { type: 'string', description: 'Recipient name, phone number, or Apple ID email' },
        body: { type: 'string', description: 'Message text to send' },
      },
      required: ['to', 'body'],
    },
  },
  {
    name: 'click_on_screen',
    description: 'Take a screenshot, use vision to find an element by its visual description, and click it. Use when click_element returns not_found, or when the user describes something visually like "the blue button", "the X in the corner", "the icon on the right side".',
    input_schema: {
      type: 'object' as const,
      properties: {
        description: { type: 'string', description: 'Visual description of what to click, e.g. "blue Submit button", "X close icon top right", "search magnifying glass icon"' },
      },
      required: ['description'],
    },
  },
];

// runScript is imported from lib/applescript as _runScript; alias it for local use
const runScript = _runScript;

// Set the clipboard via pbcopy stdin — handles all characters without escaping.
function setClipboard(text: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = exec('pbcopy');
    child.stdin!.on('error', reject);
    child.on('close', code => code === 0 ? resolve() : reject(new Error('pbcopy failed')));
    child.stdin!.write(text);
    child.stdin!.end();
  });
}

// ── Windows agent delegation ───────────────────────────────────────────────
async function delegateToAgent(tool: string, input: Record<string, string>): Promise<string> {
  const url = process.env.VOXPAD_AGENT_URL!;
  try {
    const res = await fetch(`${url}/execute`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ tool, input }),
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) return `Error: Windows agent returned HTTP ${res.status}`;
    const { result } = await res.json() as { result: string };
    return result ?? 'OK';
  } catch (e) {
    return `Error: Windows agent unreachable — ${e instanceof Error ? e.message : String(e)}`;
  }
}

async function getScreenshotBase64(): Promise<string> {
  if (process.env.VOXPAD_AGENT_URL) {
    const result = await delegateToAgent('take_screenshot', {});
    if (result.startsWith('SCREENSHOT:')) return result.slice(11);
    throw new Error(result);
  }
  return takeScreenshot();
}

async function clickAtPixel(x: number, y: number): Promise<string> {
  if (process.env.VOXPAD_AGENT_URL) {
    return delegateToAgent('click_at_coords', { x: String(x), y: String(y) });
  }
  return runScript(`tell application "System Events" to click at {${x}, ${y}}`);
}

async function getScreenDimensions(): Promise<{ width: number; height: number }> {
  try {
    const { stdout } = await execAsync(
      `osascript -e 'tell application "Finder" to get bounds of window of desktop'`
    );
    const parts = stdout.trim().split(',').map(s => parseInt(s.trim(), 10));
    if (parts.length === 4 && !parts.some(isNaN)) {
      return { width: parts[2], height: parts[3] };
    }
  } catch { /* fall through to default */ }
  return { width: 1440, height: 900 };
}

async function takeScreenshot(): Promise<string> {
  const path = `/tmp/voxpad_screen_${Date.now()}.png`;
  await execAsync(`screencapture -x ${path}`);
  try { await execAsync(`sips -Z 1920 ${path}`); } catch { /* use original size */ }
  const data = readFileSync(path).toString('base64');
  try { unlinkSync(path); } catch { /* ignore cleanup error */ }
  return data;
}

async function executeTool(name: string, input: Record<string, string>): Promise<string> {
  const agentUrl = process.env.VOXPAD_AGENT_URL;

  // Delegate to Windows agent for all non-vision tools
  if (agentUrl && name !== 'read_screen' && name !== 'click_on_screen') {
    return delegateToAgent(name, input);
  }

  switch (name) {

    case 'manage_window': {
      const action = input.action?.toLowerCase().trim();

      const WINDOW_SCRIPTS: Record<string, string> = {
        minimize: `
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    set miniaturized of window 1 to true
  end tell
end tell`,
        fullscreen: `
tell application "System Events"
  keystroke "f" using {control down, command down}
end tell`,
        'exit-fullscreen': `
tell application "System Events"
  keystroke "f" using {control down, command down}
end tell`,
        'split-left': `
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    tell menu bar 1
      try
        click menu item "Tile Window to Left of Screen" of menu "Window" of menu bar item "Window"
        return "Tiled left"
      end try
    end tell
  end tell
end tell
-- Fallback: move window to left half
tell application "Finder"
  set screenBounds to bounds of window of desktop
  set sw to (item 3 of screenBounds) / 2
  set sh to item 4 of screenBounds
end tell
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    set position of window 1 to {0, 23}
    set size of window 1 to {sw as integer, (sh - 23) as integer}
  end tell
end tell`,
        'split-right': `
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    tell menu bar 1
      try
        click menu item "Tile Window to Right of Screen" of menu "Window" of menu bar item "Window"
        return "Tiled right"
      end try
    end tell
  end tell
end tell
-- Fallback: move window to right half
tell application "Finder"
  set screenBounds to bounds of window of desktop
  set sw to (item 3 of screenBounds) / 2
  set sh to item 4 of screenBounds
end tell
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    set position of window 1 to {sw as integer, 23}
    set size of window 1 to {sw as integer, (sh - 23) as integer}
  end tell
end tell`,
        close: `
tell application "System Events"
  keystroke "w" using command down
end tell`,
      };

      const script = WINDOW_SCRIPTS[action];
      if (!script) return `Error: Unknown window action "${action}"`;
      const result = await runScript(script, 6000);
      if (result.startsWith('Error')) return result;
      const labels: Record<string, string> = {
        minimize: 'Window minimized',
        fullscreen: 'Entered fullscreen',
        'exit-fullscreen': 'Exited fullscreen',
        'split-left': 'Window tiled left',
        'split-right': 'Window tiled right',
        close: 'Window closed',
      };
      return labels[action] ?? `Window action: ${action}`;
    }

    case 'open_application': {
      const appName = input.app_name.replace(/"/g, '');
      const result = await runScript(`tell application "${appName}" to activate`);
      return result.startsWith('Error') ? result : `Opened ${appName}`;
    }

    case 'open_browser': {
      const url = (input.url.startsWith('http') ? input.url : `https://${input.url}`).replace(/"/g, '');
      const result = await runScript(`open location "${url}"`);
      return result.startsWith('Error') ? result : `Opened ${url}`;
    }

    case 'type_text': {
      if (input.app_name) {
        const appName = input.app_name.replace(/"/g, '');
        await runScript(`tell application "${appName}" to activate`);
        await new Promise(r => setTimeout(r, 600));
      }
      try { await setClipboard(input.text); }
      catch { return 'Error: Could not set clipboard'; }
      const result = await runScript('tell application "System Events" to keystroke "v" using command down');
      return result.startsWith('Error') ? result : 'Typed text';
    }

    case 'press_keys': {
      if (input.app_name) {
        const appName = input.app_name.replace(/"/g, '');
        await runScript(`tell application "${appName}" to activate`);
        await new Promise(r => setTimeout(r, 400));
      }

      const combo = input.keys.toLowerCase().trim();

      // Special standalone keys (no modifier)
      const standaloneMap: Record<string, string> = {
        return: 'key code 36', enter: 'key code 36',
        escape: 'key code 53', esc: 'key code 53',
        tab: 'key code 48',
        space: 'key code 49',
        delete: 'key code 51', backspace: 'key code 51',
        up: 'key code 126', down: 'key code 125',
        left: 'key code 123', right: 'key code 124',
        'page up': 'key code 116', 'page down': 'key code 121',
        home: 'key code 115', end: 'key code 119',
      };

      // Modifier name → AppleScript modifier
      const modMap: Record<string, string> = {
        cmd: 'command down', command: 'command down',
        shift: 'shift down',
        opt: 'option down', option: 'option down', alt: 'option down',
        ctrl: 'control down', control: 'control down',
      };

      // Key name → key code (for use with modifiers)
      const specialKeyCode: Record<string, number> = {
        return: 36, enter: 36, escape: 53, tab: 48,
        delete: 51, backspace: 51,
        up: 126, down: 125, left: 123, right: 124,
      };

      let keyCmd: string | undefined = standaloneMap[combo];

      if (!keyCmd) {
        const parts = combo.split('+');
        const key = parts[parts.length - 1];
        const modParts = parts.slice(0, -1);
        const mods = modParts.map(m => modMap[m]).filter((m): m is string => !!m);

        if (mods.length === modParts.length && mods.length > 0) {
          const modList = `{${mods.join(', ')}}`;
          if (key in specialKeyCode) {
            keyCmd = `key code ${specialKeyCode[key]} using ${modList}`;
          } else if (key.length === 1) {
            keyCmd = `keystroke "${key}" using ${modList}`;
          }
        }
      }

      if (!keyCmd) return `Error: Unknown key combo "${input.keys}"`;
      const result = await runScript(`tell application "System Events" to ${keyCmd}`);
      return result.startsWith('Error') ? result : `Pressed ${input.keys}`;
    }

    case 'click_element': {
      const script = buildFindAndActScript(input.name, 'click elem');
      const result = await runScript(script, 12000);
      if (result.startsWith('Error')) return result;
      if (result === 'not_found') return `not_found:${input.name}`;
      return result; // "clicked:element name"
    }

    case 'right_click_element': {
      const script = buildClickAtCoordsScript(input.name, 'right click');
      const result = await runScript(script, 12000);
      if (result.startsWith('Error')) return result;
      if (result === 'not_found') return `not_found:${input.name}`;
      return result;
    }

    case 'double_click_element': {
      const script = buildClickAtCoordsScript(input.name, 'double click');
      const result = await runScript(script, 12000);
      if (result.startsWith('Error')) return result;
      if (result === 'not_found') return `not_found:${input.name}`;
      return result;
    }

    case 'scroll_page': {
      const dir = input.direction.toLowerCase();
      // Key codes: Page Down=121, Page Up=116, Up arrow=126, Down arrow=125
      const scrollMap: Record<string, string> = {
        down:   'tell application "System Events" to key code 121',           // Page Down
        up:     'tell application "System Events" to key code 116',           // Page Up
        top:    'tell application "System Events" to key code 126 using command down', // Cmd+Up
        bottom: 'tell application "System Events" to key code 125 using command down', // Cmd+Down
      };
      const script = scrollMap[dir];
      if (!script) return `Error: Unknown direction "${dir}"`;
      const result = await runScript(script);
      return result.startsWith('Error') ? result : `Scrolled ${dir}`;
    }

    case 'get_open_apps': {
      return await runScript(
        `set appList to {}\ntell application "System Events"\n  repeat with p in (every process whose background only is false)\n    set end of appList to name of p\n  end repeat\nend tell\nreturn appList as string`
      );
    }

    case 'search_web': {
      const query = encodeURIComponent(input.query);
      const url = `https://www.google.com/search?q=${query}`;
      const result = await runScript(`open location "${url}"`);
      return result.startsWith('Error') ? result : `Searching for ${input.query}`;
    }

    case 'get_form_fields': {
      const script = `
tell application "System Events"
  set frontApp to name of first process whose frontmost is true
  tell process frontApp
    set fieldList to {}
    repeat with w in windows
      try
        set allElems to entire contents of w
        repeat with elem in allElems
          try
            if role of elem is in {"AXTextField", "AXTextArea", "AXSecureTextField"} then
              set lbl to ""
              try
                set lbl to name of elem as string
              end try
              if lbl is "" then
                try
                  set lbl to description of elem as string
                end try
              end if
              if lbl is not "" then
                set end of fieldList to lbl
              end if
            end if
          end try
        end repeat
      end try
    end repeat
    if fieldList is {} then return "No form fields found in this window"
    return fieldList as string
  end tell
end tell`;
      return await runScript(script, 15000);
    }

    case 'speak_status':
      return `STATUS: ${input.message}`;

    case 'read_screen': {
      let base64: string;
      try { base64 = await getScreenshotBase64(); }
      catch (e) { return `Error: Could not take screenshot — ${e instanceof Error ? e.message : String(e)}`; }

      const visionResp = await client.messages.create({
        model: 'claude-opus-4-7',
        max_tokens: 512,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: base64 } },
            { type: 'text', text: 'Describe what is currently on the screen in 2-3 sentences. Be specific about what apps are open, what content is visible, and what the user could do next. Keep it concise for text-to-speech.' },
          ],
        }],
      });
      const desc = visionResp.content[0]?.type === 'text' ? visionResp.content[0].text : 'Could not read screen';
      return `SCREEN: ${desc}`;
    }

    case 'click_on_screen': {
      let base64: string;
      try { base64 = await getScreenshotBase64(); }
      catch (e) { return `Error: Could not take screenshot — ${e instanceof Error ? e.message : String(e)}`; }

      const { width, height } = await getScreenDimensions();

      const visionResp = await client.messages.create({
        model: 'claude-opus-4-7',
        max_tokens: 256,
        messages: [{
          role: 'user',
          content: [
            { type: 'image', source: { type: 'base64', media_type: 'image/png', data: base64 } },
            { type: 'text', text: `Find "${input.description}" on screen. Reply with ONLY JSON: {"x": 0.50, "y": 0.30} where x and y are the element center as decimal fractions 0.0–1.0 from top-left. If not found: {"not_found": true}` },
          ],
        }],
      });

      const responseText = visionResp.content[0]?.type === 'text' ? visionResp.content[0].text : '';
      const jsonMatch = responseText.match(/\{[^}]+\}/);
      if (!jsonMatch) return `not_found:${input.description}`;

      let coords: { x?: number; y?: number; not_found?: boolean };
      try { coords = JSON.parse(jsonMatch[0]); }
      catch { return `not_found:${input.description}`; }

      if (coords.not_found || coords.x === undefined || coords.y === undefined) {
        return `not_found:${input.description}`;
      }

      const px = Math.round(coords.x * width);
      const py = Math.round(coords.y * height);
      const clickResult = await clickAtPixel(px, py);
      if (clickResult.startsWith('Error')) return clickResult;
      return `SCREEN_CLICK:${input.description} at ${px},${py}`;
    }

    case 'create_calendar_event': {
      const safe = (s: string) => s.replace(/["\\\r\n]/g, ' ').trim();
      const title   = safe(input.title ?? '');
      const startDt = safe(input.start_date ?? '');
      const endDt   = safe(input.end_date ?? '');
      const loc     = safe(input.location ?? '');
      const notes   = safe(input.notes ?? '');
      const calName = safe(input.calendar ?? '');

      const endLine = endDt
        ? `set end date of newEvent to date "${endDt}"`
        : `set end date of newEvent to (start date of newEvent) + 3600`;

      const script = `
tell application "Calendar"
  ${calName
    ? `set theCal to first calendar whose name is "${calName}"`
    : 'set theCal to default calendar'}
  set newEvent to make new event at end of events of theCal with properties {summary:"${title}", start date:date "${startDt}"}
  ${endLine}
  ${loc   ? `set location of newEvent to "${loc}"` : ''}
  ${notes ? `set description of newEvent to "${notes}"` : ''}
  activate
end tell
return "Created: ${title}"`;
      const result = await runScript(script, 12000);
      return result.startsWith('Error') ? result : `Created calendar event: ${title}`;
    }

    case 'create_reminder': {
      const safe = (s: string) => s.replace(/["\\\r\n]/g, ' ').trim();
      const title   = safe(input.title ?? '');
      const dueDate = safe(input.due_date ?? '');
      const notes   = safe(input.notes ?? '');
      const list    = safe(input.list ?? '');

      const script = `
tell application "Reminders"
  ${list
    ? `set theList to list "${list}"`
    : 'set theList to default list'}
  set newReminder to make new reminder at end of reminders of theList with properties {name:"${title}"}
  ${dueDate ? `set due date of newReminder to date "${dueDate}"` : ''}
  ${notes   ? `set body of newReminder to "${notes}"` : ''}
  activate
end tell
return "Created: ${title}"`;
      const result = await runScript(script, 10000);
      return result.startsWith('Error') ? result : `Created reminder: ${title}`;
    }

    case 'compose_mail': {
      const safe = (s: string) => s.replace(/["\\\r\n]/g, ' ').trim();
      const to      = safe(input.to ?? '');
      const subject = safe(input.subject ?? '');
      const body    = safe(input.body ?? '');
      const cc      = safe(input.cc ?? '');

      const script = `
tell application "Mail"
  set newMsg to make new outgoing message with properties {subject:"${subject}", content:"${body}", visible:true}
  tell newMsg
    make new to recipient with properties {address:"${to}"}
    ${cc ? `make new cc recipient with properties {address:"${cc}"}` : ''}
  end tell
  activate
end tell
return "Compose window opened"`;
      const result = await runScript(script, 10000);
      return result.startsWith('Error') ? result : `Opened compose window — to: ${input.to}, subject: ${input.subject}`;
    }

    case 'send_imessage': {
      const safe = (s: string) => s.replace(/["\\\r\n]/g, ' ').trim();
      const to   = safe(input.to ?? '');
      const body = safe(input.body ?? '');

      const script = `
tell application "Messages"
  set theService to 1st service whose service type = iMessage
  set theBuddy to buddy "${to}" of theService
  send "${body}" to theBuddy
  activate
end tell
return "Sent"`;
      const result = await runScript(script, 12000);
      if (result.startsWith('Error')) {
        // Fallback: open Messages to the contact so user can send manually
        const fallbackScript = `
tell application "Messages"
  activate
end tell`;
        await runScript(fallbackScript, 5000);
        return `Error: Could not auto-send — Messages opened. Find "${to}" and send manually. (${result})`;
      }
      return `Sent iMessage to ${to}`;
    }

    default:
      return `Unknown tool: ${name}`;
  }
}

export async function POST(req: Request) {
  const { task, history = [], taskHistory = [], activeApp = '' } = await req.json() as {
    task: string;
    history: Array<{ role: 'user' | 'assistant'; content: string }>;
    taskHistory?: Array<{ task: string; result: string }>;
    activeApp?: string;
  };

  const SYSTEM_PROMPT = buildSystemPrompt(activeApp);

  const encoder = new TextEncoder();

  const stream = new ReadableStream({
    async start(controller) {
      const send = (data: object) => {
        controller.enqueue(encoder.encode(`data: ${JSON.stringify(data)}\n\n`));
      };

      try {
        // Build message array: task history (context chaining) → conversation history → current task
        const messages: Anthropic.MessageParam[] = [
          ...taskHistory.flatMap(({ task: t, result: r }) => [
            { role: 'user' as const, content: `Previous task: ${t}` },
            { role: 'assistant' as const, content: r },
          ]),
          ...history.map(m => ({ role: m.role as 'user' | 'assistant', content: m.content })),
          { role: 'user', content: task },
        ];

        let loopCompleted = false;

        for (let i = 0; i < 20; i++) {
          const response = await callClaude({
            model: 'claude-opus-4-7',
            max_tokens: 1024,
            system: SYSTEM_PROMPT,
            tools: TOOLS,
            messages,
          });

          for (const block of response.content) {
            if (block.type === 'text' && block.text.trim()) {
              send({ type: 'text', text: block.text });
            }
          }

          if (response.stop_reason === 'end_turn') {
            loopCompleted = true;
            break;
          }

          if (response.stop_reason === 'tool_use') {
            const toolUseBlocks = response.content.filter(
              (b): b is Anthropic.ToolUseBlock => b.type === 'tool_use'
            );

            const toolResults: Anthropic.ToolResultBlockParam[] = [];

            for (const tool of toolUseBlocks) {
              const input = tool.input as Record<string, string>;
              const isClickTool = ['click_element', 'right_click_element', 'double_click_element'].includes(tool.name);
              const isScrollTool = tool.name === 'scroll_page';
              const isVisionTool = tool.name === 'read_screen' || tool.name === 'click_on_screen';
              const isWindowTool = tool.name === 'manage_window';

              const integrationLabels: Record<string, string> = {
                create_calendar_event: `📅 Adding event: ${input.title}…`,
                create_reminder:       `🔔 Creating reminder: ${input.title}…`,
                compose_mail:          `📧 Opening compose window for ${input.to}…`,
                send_imessage:         `💬 Sending message to ${input.to}…`,
              };

              if (tool.name === 'speak_status') {
                send({ type: 'status', text: input.message });
              } else if (tool.name in integrationLabels) {
                send({ type: 'action', text: integrationLabels[tool.name] });
              } else if (isVisionTool) {
                send({ type: 'action', text: tool.name === 'read_screen' ? '👁 Reading screen…' : `👁 Looking for: ${input.description}…` });
              } else if (isWindowTool) {
                const windowLabels: Record<string, string> = {
                  minimize: '🪟 Minimizing window…',
                  fullscreen: '🪟 Entering fullscreen…',
                  'exit-fullscreen': '🪟 Exiting fullscreen…',
                  'split-left': '🪟 Tiling window left…',
                  'split-right': '🪟 Tiling window right…',
                  close: '🪟 Closing window…',
                };
                send({ type: 'action', text: windowLabels[input.action] ?? `🪟 Window: ${input.action}` });
              } else {
                send({ type: 'action', text: `${tool.name.replace(/_/g, ' ')}: ${JSON.stringify(input)}` });
              }

              await new Promise(r => setTimeout(r, 300));
              const result = await executeTool(tool.name, input);

              // Surface tool errors as a distinct event type with permission flag
              if (result.startsWith('Error:')) {
                const isPermissionError =
                  result.toLowerCase().includes('accessibility') ||
                  result.toLowerCase().includes('permission') ||
                  result.toLowerCase().includes('not allowed') ||
                  result.toLowerCase().includes('screen recording');
                send({ type: 'tool_error', text: result, isPermissionError });
              }

              // Surface speak_status as spoken text
              if (result.startsWith('STATUS: ')) {
                send({ type: 'text', text: result.slice(8) });
              }

              // Surface screen description as its own event type
              if (tool.name === 'read_screen' && result.startsWith('SCREEN: ')) {
                send({ type: 'screen', text: result.slice(8) });
              }

              // Surface vision click as a click log entry
              if (tool.name === 'click_on_screen' && result.startsWith('SCREEN_CLICK:')) {
                send({ type: 'click', text: `👁 Vision clicked: ${result.slice(13)}` });
              }

              // Surface click results as highlighted log entries
              if (isClickTool && result.startsWith('clicked:')) {
                const elementName = result.slice(8);
                const verb = tool.name === 'right_click_element' ? 'Right-clicked'
                           : tool.name === 'double_click_element' ? 'Double-clicked'
                           : 'Clicked';
                send({ type: 'click', text: `${verb}: ${elementName}` });
              }

              if ((isClickTool || tool.name === 'click_on_screen') && result.startsWith('not_found:')) {
                const elementName = result.slice(10);
                send({ type: 'action', text: `⚠ Element not found: "${elementName}"` });
              }

              if (['create_calendar_event', 'create_reminder', 'compose_mail', 'send_imessage'].includes(tool.name) && !result.startsWith('Error')) {
                const icons: Record<string, string> = {
                  create_calendar_event: '📅',
                  create_reminder: '🔔',
                  compose_mail: '📧',
                  send_imessage: '💬',
                };
                send({ type: 'click', text: `${icons[tool.name]} ${result}` });
              }

              if (isScrollTool && !result.startsWith('Error')) {
                send({ type: 'action', text: `↕ Scrolled ${input.direction}` });
              }

              if (isWindowTool && !result.startsWith('Error')) {
                send({ type: 'action', text: `✓ ${result}` });
              }

              toolResults.push({ type: 'tool_result', tool_use_id: tool.id, content: result });
            }

            messages.push({ role: 'assistant', content: response.content });
            messages.push({ role: 'user', content: toolResults });
          } else {
            loopCompleted = true;
            break;
          }
        }

        if (!loopCompleted) {
          send({ type: 'text', text: 'This task has too many steps. Try breaking it into smaller commands.' });
        }

        send({ type: 'done' });
        controller.close();
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unknown error';
        send({ type: 'error', text: msg });
        controller.close();
      }
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive',
    },
  });
}
