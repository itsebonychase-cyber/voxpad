#!/usr/bin/env python3
"""
VoxPad Windows Agent
Runs locally on Windows and accepts tool calls from the VoxPad server.
Start: python voxpad_agent.py   (or double-click voxpad_agent.exe)
Set VOXPAD_AGENT_URL=http://localhost:7891 in VoxPad's .env.local
"""
import json
import os
import sys
import base64
import io
import subprocess
import webbrowser
import time
from http.server import HTTPServer, BaseHTTPRequestHandler
from urllib.parse import quote_plus

# ── Optional imports ───────────────────────────────────────────────────────
try:
    import pyautogui
    pyautogui.FAILSAFE = False
    pyautogui.PAUSE = 0.05
    HAS_PYAUTOGUI = True
except ImportError:
    HAS_PYAUTOGUI = False

try:
    import pyperclip
    HAS_PYPERCLIP = True
except ImportError:
    HAS_PYPERCLIP = False

try:
    import pygetwindow as gw
    HAS_GW = True
except ImportError:
    HAS_GW = False

try:
    from pywinauto import Desktop
    HAS_PYWINAUTO = True
except ImportError:
    HAS_PYWINAUTO = False


# ── Key mapping: Mac modifier names → Windows ──────────────────────────────
KEY_MAP = {
    'cmd': 'ctrl', 'command': 'ctrl',
    'opt': 'alt', 'option': 'alt',
    '[': 'left', ']': 'right',
}

def map_keys(combo: str) -> list[str]:
    parts = combo.lower().strip().split('+')
    return [KEY_MAP.get(p.strip(), p.strip()) for p in parts]


# ── Tool implementations ───────────────────────────────────────────────────
def execute_tool(name: str, inp: dict) -> str:

    # ── open_application ──────────────────────────────────────────────────
    if name == 'open_application':
        app = inp.get('app_name', '')
        try:
            os.startfile(app)
            return f'Opened {app}'
        except Exception:
            try:
                subprocess.Popen(f'start "" "{app}"', shell=True)
                return f'Opened {app}'
            except Exception as e:
                return f'Error: {e}'

    # ── open_browser ──────────────────────────────────────────────────────
    elif name == 'open_browser':
        url = inp.get('url', '')
        if not url.startswith('http'):
            url = f'https://{url}'
        webbrowser.open(url)
        return f'Opened {url}'

    # ── type_text ─────────────────────────────────────────────────────────
    elif name == 'type_text':
        text = inp.get('text', '')
        app = inp.get('app_name', '')
        if app and HAS_GW:
            wins = gw.getWindowsWithTitle(app)
            if wins:
                wins[0].activate()
                time.sleep(0.3)
        if HAS_PYPERCLIP:
            pyperclip.copy(text)
        else:
            return 'Error: pyperclip not installed'
        if HAS_PYAUTOGUI:
            pyautogui.hotkey('ctrl', 'v')
            return 'Typed text'
        return 'Error: pyautogui not installed'

    # ── press_keys ────────────────────────────────────────────────────────
    elif name == 'press_keys':
        keys = inp.get('keys', '')
        app = inp.get('app_name', '')
        if app and HAS_GW:
            wins = gw.getWindowsWithTitle(app)
            if wins:
                wins[0].activate()
                time.sleep(0.3)
        if not HAS_PYAUTOGUI:
            return 'Error: pyautogui not installed'
        mapped = map_keys(keys)
        if len(mapped) == 1:
            pyautogui.press(mapped[0])
        else:
            pyautogui.hotkey(*mapped)
        return f'Pressed {keys}'

    # ── scroll_page ───────────────────────────────────────────────────────
    elif name == 'scroll_page':
        direction = inp.get('direction', 'down').lower()
        if not HAS_PYAUTOGUI:
            return 'Error: pyautogui not installed'
        scroll_map = {
            'down':   lambda: pyautogui.press('pagedown'),
            'up':     lambda: pyautogui.press('pageup'),
            'top':    lambda: pyautogui.hotkey('ctrl', 'home'),
            'bottom': lambda: pyautogui.hotkey('ctrl', 'end'),
        }
        fn = scroll_map.get(direction)
        if not fn:
            return f'Error: unknown direction {direction}'
        fn()
        return f'Scrolled {direction}'

    # ── click_element ─────────────────────────────────────────────────────
    elif name == 'click_element':
        target = inp.get('name', '').lower()
        if not HAS_PYWINAUTO:
            return f'not_found:{inp.get("name", "")}'
        try:
            desktop = Desktop(backend='uia')
            # Fast shallow pass: top-level windows
            for win in desktop.windows():
                try:
                    for child in win.children():
                        n = (child.window_text() or '').lower()
                        if n and target in n:
                            child.click_input()
                            return f'clicked:{child.window_text()}'
                except Exception:
                    continue
            # Deep pass
            for win in desktop.windows():
                try:
                    for elem in win.descendants():
                        n = (elem.window_text() or '').lower()
                        if n and target in n:
                            elem.click_input()
                            return f'clicked:{elem.window_text()}'
                except Exception:
                    continue
        except Exception as e:
            return f'Error: {e}'
        return f'not_found:{inp.get("name", "")}'

    # ── right_click_element ───────────────────────────────────────────────
    elif name == 'right_click_element':
        target = inp.get('name', '').lower()
        if not HAS_PYWINAUTO:
            return f'not_found:{inp.get("name", "")}'
        try:
            desktop = Desktop(backend='uia')
            for win in desktop.windows():
                for elem in win.descendants():
                    n = (elem.window_text() or '').lower()
                    if n and target in n:
                        elem.right_click_input()
                        return f'clicked:{elem.window_text()}'
        except Exception as e:
            return f'Error: {e}'
        return f'not_found:{inp.get("name", "")}'

    # ── double_click_element ──────────────────────────────────────────────
    elif name == 'double_click_element':
        target = inp.get('name', '').lower()
        if not HAS_PYWINAUTO:
            return f'not_found:{inp.get("name", "")}'
        try:
            desktop = Desktop(backend='uia')
            for win in desktop.windows():
                for elem in win.descendants():
                    n = (elem.window_text() or '').lower()
                    if n and target in n:
                        elem.double_click_input()
                        return f'clicked:{elem.window_text()}'
        except Exception as e:
            return f'Error: {e}'
        return f'not_found:{inp.get("name", "")}'

    # ── click_at_coords ───────────────────────────────────────────────────
    elif name == 'click_at_coords':
        x = int(inp.get('x', 0))
        y = int(inp.get('y', 0))
        if not HAS_PYAUTOGUI:
            return 'Error: pyautogui not installed'
        pyautogui.click(x, y)
        return f'Clicked at {x},{y}'

    # ── take_screenshot ───────────────────────────────────────────────────
    elif name == 'take_screenshot':
        if not HAS_PYAUTOGUI:
            return 'Error: pyautogui not installed'
        img = pyautogui.screenshot()
        buf = io.BytesIO()
        img.save(buf, format='PNG')
        data = base64.b64encode(buf.getvalue()).decode()
        return f'SCREENSHOT:{data}'

    # ── get_open_apps ─────────────────────────────────────────────────────
    elif name == 'get_open_apps':
        try:
            out = subprocess.check_output(
                ['powershell', '-Command',
                 'Get-Process | Where-Object {$_.MainWindowTitle -ne ""} | Select-Object -ExpandProperty Name | Sort-Object -Unique'],
                text=True, timeout=5,
            )
            return out.strip()
        except Exception as e:
            return f'Error: {e}'

    # ── manage_window ─────────────────────────────────────────────────────
    elif name == 'manage_window':
        action = inp.get('action', '')
        if not HAS_GW:
            return 'Error: pygetwindow not installed'
        try:
            win = gw.getActiveWindow()
            if not win:
                return 'Error: no active window'
            if action == 'minimize':
                win.minimize(); return 'Window minimized'
            elif action == 'fullscreen':
                win.maximize(); return 'Window maximized'
            elif action == 'exit-fullscreen':
                win.restore(); return 'Window restored'
            elif action == 'close':
                win.close(); return 'Window closed'
            elif action in ('split-left', 'split-right'):
                import ctypes
                sw = ctypes.windll.user32.GetSystemMetrics(0)
                sh = ctypes.windll.user32.GetSystemMetrics(1)
                half = sw // 2
                x = 0 if action == 'split-left' else half
                win.moveTo(x, 0)
                win.resizeTo(half, sh)
                side = 'left' if action == 'split-left' else 'right'
                return f'Window tiled {side}'
            else:
                return f'Error: unknown window action {action}'
        except Exception as e:
            return f'Error: {e}'

    # ── search_web ────────────────────────────────────────────────────────
    elif name == 'search_web':
        query = inp.get('query', '')
        webbrowser.open(f'https://www.google.com/search?q={quote_plus(query)}')
        return f'Searching for {query}'

    # ── speak_status ──────────────────────────────────────────────────────
    elif name == 'speak_status':
        return f'STATUS: {inp.get("message", "")}'

    # ── compose_mail ──────────────────────────────────────────────────────
    elif name == 'compose_mail':
        to = inp.get('to', '')
        subject = inp.get('subject', '')
        body = inp.get('body', '')
        url = f'mailto:{quote_plus(to)}?subject={quote_plus(subject)}&body={quote_plus(body)}'
        webbrowser.open(url)
        return f'Opened compose window — to: {to}, subject: {subject}'

    # ── get_form_fields ───────────────────────────────────────────────────
    elif name == 'get_form_fields':
        if not HAS_PYWINAUTO:
            return 'Error: pywinauto not installed'
        try:
            desktop = Desktop(backend='uia')
            fields = []
            for win in desktop.windows():
                for elem in win.descendants():
                    ct = str(elem.element_info.control_type or '').lower()
                    if 'edit' in ct or 'text' in ct:
                        n = elem.window_text() or elem.element_info.name or ''
                        if n:
                            fields.append(n)
            return ', '.join(fields) if fields else 'No form fields found'
        except Exception as e:
            return f'Error: {e}'

    # ── read_screen / click_on_screen handled server-side via take_screenshot
    elif name in ('read_screen', 'click_on_screen'):
        return 'Error: use take_screenshot instead'

    # ── calendar / reminders ──────────────────────────────────────────────
    elif name == 'create_calendar_event':
        webbrowser.open('ms-outlook:')
        return 'Error: Auto-creating calendar events requires Outlook COM integration. Opened Outlook.'

    elif name == 'create_reminder':
        webbrowser.open('ms-to-do:')
        return 'Error: Auto-creating reminders requires MS To Do. Opened Microsoft To Do.'

    elif name == 'send_imessage':
        return 'Error: iMessage is not available on Windows.'

    else:
        return f'Unknown tool: {name}'


# ── HTTP server ────────────────────────────────────────────────────────────
class AgentHandler(BaseHTTPRequestHandler):
    def log_message(self, fmt, *args):
        pass  # suppress default access logs

    def do_OPTIONS(self):
        self.send_response(200)
        self._cors()
        self.end_headers()

    def do_GET(self):
        if self.path == '/ping':
            self._json({'ok': True, 'platform': 'windows', 'version': '1.0'})
        else:
            self.send_error(404)

    def do_POST(self):
        if self.path == '/execute':
            try:
                length = int(self.headers.get('Content-Length', 0))
                body = json.loads(self.rfile.read(length).decode())
                tool = body.get('tool', '')
                inp = body.get('input', {})
                result = execute_tool(tool, inp)
                self._json({'result': result})
            except Exception as e:
                self._json({'result': f'Error: {e}'})
        else:
            self.send_error(404)

    def _cors(self):
        self.send_header('Access-Control-Allow-Origin', 'http://localhost:3000')
        self.send_header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Content-Type')

    def _json(self, data: dict):
        payload = json.dumps(data).encode()
        self.send_response(200)
        self.send_header('Content-Type', 'application/json')
        self.send_header('Content-Length', str(len(payload)))
        self._cors()
        self.end_headers()
        self.wfile.write(payload)


if __name__ == '__main__':
    port = int(os.environ.get('VOXPAD_AGENT_PORT', 7891))
    server = HTTPServer(('127.0.0.1', port), AgentHandler)
    print(f'╔══════════════════════════════════════╗')
    print(f'║  VoxPad Windows Agent  v1.0          ║')
    print(f'║  Listening on http://127.0.0.1:{port} ║')
    print(f'╚══════════════════════════════════════╝')
    print()
    print('Add this to your VoxPad .env.local:')
    print(f'  VOXPAD_AGENT_URL=http://127.0.0.1:{port}')
    print()
    print('Press Ctrl+C to stop.')
    try:
        server.serve_forever()
    except KeyboardInterrupt:
        print('\nStopped.')
