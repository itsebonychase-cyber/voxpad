#!/usr/bin/env bash
set -e

RELAY_URL="https://voxpad.vercel.app"
INSTALL_DIR="$HOME/.voxpad"
REPO_ZIP="https://github.com/OWNER/voxpad/archive/refs/heads/main.zip"
# ↑ Replace OWNER with your GitHub username before publishing the repo

RED='\033[0;31m'
GREEN='\033[0;32m'
VIOLET='\033[0;35m'
BOLD='\033[1m'
NC='\033[0m'

echo ""
echo -e "${VIOLET}${BOLD}  VoxPad Installer${NC}"
echo -e "  Voice-controlled Mac assistant"
echo ""

# ── 1. Check for Node.js ──────────────────────────────────────────────────────
if ! command -v node &>/dev/null; then
  echo -e "${BOLD}Node.js not found. Installing via Homebrew...${NC}"
  if ! command -v brew &>/dev/null; then
    echo "Installing Homebrew first..."
    /bin/bash -c "$(curl -fsSL https://raw.githubusercontent.com/Homebrew/install/HEAD/install.sh)"
  fi
  brew install node
fi

NODE_VERSION=$(node -e "process.stdout.write(process.versions.node.split('.')[0])")
if [ "$NODE_VERSION" -lt 18 ]; then
  echo -e "${RED}Node.js 18+ required (found v${NODE_VERSION}). Run: brew upgrade node${NC}"
  exit 1
fi
echo -e "  ${GREEN}✓${NC} Node.js $(node --version)"

# ── 2. Download VoxPad ────────────────────────────────────────────────────────
echo ""
echo -e "  Downloading VoxPad..."
mkdir -p "$INSTALL_DIR"
TMP=$(mktemp -d)

curl -fsSL "$REPO_ZIP" -o "$TMP/voxpad.zip"
unzip -q "$TMP/voxpad.zip" -d "$TMP/extracted"
# GitHub archives have a top-level folder; move its contents
SRC=$(find "$TMP/extracted" -maxdepth 1 -mindepth 1 -type d | head -1)
rsync -a "$SRC/" "$INSTALL_DIR/" --exclude='.env.local'
rm -rf "$TMP"
echo -e "  ${GREEN}✓${NC} Installed to $INSTALL_DIR"

# ── 3. Install dependencies ───────────────────────────────────────────────────
echo ""
echo -e "  Installing dependencies..."
cd "$INSTALL_DIR"
npm install --production --silent
echo -e "  ${GREEN}✓${NC} Dependencies installed"

# ── 4. License key ───────────────────────────────────────────────────────────
echo ""
echo -e "  ${BOLD}Enter your VoxPad license key:${NC}"
echo -e "  (From your purchase confirmation at ${RELAY_URL}/success)"
echo ""
read -r -p "  License key: " LICENSE_KEY

if [ -z "$LICENSE_KEY" ]; then
  echo -e "${RED}No license key entered. Run the installer again.${NC}"
  exit 1
fi

# ── 5. Write .env.local ───────────────────────────────────────────────────────
cat > "$INSTALL_DIR/.env.local" <<EOF
VOXPAD_RELAY_URL=$RELAY_URL
VOXPAD_LICENSE_KEY=$LICENSE_KEY
EOF
echo -e "  ${GREEN}✓${NC} Configuration saved"

# ── 6. Start script ───────────────────────────────────────────────────────────
cat > "$INSTALL_DIR/start.sh" <<'STARTSCRIPT'
#!/usr/bin/env bash
cd "$(dirname "$0")"
echo "Starting VoxPad..."
NODE_ENV=production node server.js &
sleep 2
open http://localhost:3000
echo "VoxPad running at http://localhost:3000"
STARTSCRIPT
chmod +x "$INSTALL_DIR/start.sh"

# ── 7. Launch ─────────────────────────────────────────────────────────────────
echo ""
echo -e "  ${GREEN}${BOLD}VoxPad installed!${NC}"
echo ""
echo -e "  Start anytime:  ${BOLD}~/.voxpad/start.sh${NC}"
echo ""
echo -e "  Starting now..."
bash "$INSTALL_DIR/start.sh"
