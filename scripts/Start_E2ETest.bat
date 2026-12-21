@echo off
rem Starts an E2E run: shows the plan, asks for a typed RUN on protected environments, then runs Playwright.
rem Usage: scripts\Start_E2ETest.bat [env] [suite] [--confirm RUN] [-- playwright args]
rem   scripts\Start_E2ETest.bat dev smoke
rem   scripts\Start_E2ETest.bat qa regression -- --headed
setlocal
cd /d "%~dp0.."
if not exist node_modules\@playwright\test (
  echo Dependencies are missing. Run: npm ci ^&^& npx playwright install --with-deps
  exit /b 1
)
node node_modules\tsx\dist\cli.mjs scripts\run.ts %*
exit /b %ERRORLEVEL%
