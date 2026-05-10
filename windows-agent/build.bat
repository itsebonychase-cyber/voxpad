@echo off
echo Installing dependencies...
pip install -r requirements.txt
pip install pyinstaller

echo.
echo Building voxpad_agent.exe...
pyinstaller --onefile --noconsole --name voxpad_agent ^
  --add-data "." ^
  voxpad_agent.py

echo.
echo Done! Find voxpad_agent.exe in the dist\ folder.
echo Double-click it to start the agent, then add:
echo   VOXPAD_AGENT_URL=http://127.0.0.1:7891
echo to your VoxPad .env.local file.
pause
