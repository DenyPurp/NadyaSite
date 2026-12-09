@echo off
setlocal EnableExtensions
cd /d "%~dp0\.."

echo.
echo === NadyaSite /materials recovery (Windows) ===
echo Repo: %CD%
echo.

echo [1/8] Stop Node / Next processes on this machine...
taskkill /F /IM node.exe >nul 2>&1
timeout /t 2 /nobreak >nul

echo [2/8] Git status...
git rev-parse --short HEAD
git status -sb
echo.

echo [3/8] Pull latest main...
git fetch origin main
git checkout main
git pull origin main
if errorlevel 1 (
  echo FAIL: git pull failed. Fix git auth/conflicts, then re-run.
  exit /b 1
)

echo [4/8] Confirm materials pages on disk...
if not exist "src\app\materials\page.tsx" (
  echo FAIL: src\app\materials\page.tsx missing after pull.
  exit /b 1
)
if not exist "src\app\student\materials\page.tsx" (
  echo FAIL: src\app\student\materials\page.tsx alias missing after pull.
  exit /b 1
)
dir "src\app\materials\page.tsx"
dir "src\app\student\materials\page.tsx"
echo.

echo [5/8] Wipe Next / Turbopack caches...
if exist ".next" (
  rmdir /s /q ".next"
  echo Removed .next
) else (
  echo .next already absent
)
if exist "node_modules\.cache" (
  rmdir /s /q "node_modules\.cache"
  echo Removed node_modules\.cache
)

echo [6/8] Install + Prisma migrate (NO seed — preserves Enrollment / записи)...
call npm install
if errorlevel 1 (
  echo FAIL: npm install
  exit /b 1
)
call npx prisma migrate deploy
if errorlevel 1 (
  echo FAIL: prisma migrate deploy
  exit /b 1
)
echo.
echo Seed is intentionally skipped. Re-seed only on a fresh empty DB:
echo   npx prisma db seed
echo Destructive demo refresh (still keeps Enrollment rows):
echo   set SEED_RESET_DEMO=1^&^& npx prisma db seed
echo Check persistence: npm run check:enrollments

echo [7/8] AUTH_URL check...
findstr /B /C:"AUTH_URL=" .env 2>nul
echo.
echo IMPORTANT: open EXACTLY the same host as AUTH_URL.
echo   If AUTH_URL=http://localhost:3000  -^> use http://localhost:3000/materials
echo   Do NOT mix localhost and 127.0.0.1 in the address bar.
echo.

echo [8/8] Starting npm run dev...
echo After boot: run  npm run diagnose:materials
echo Login as student1 / student321, then open /student/materials
echo   (alias; /materials should also work — if browser says
echo    ERR_TOO_MANY_REDIRECTS on /materials, pull this fix and wipe .next)
echo.
call npm run dev
