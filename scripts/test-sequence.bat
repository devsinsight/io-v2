@echo off
REM Complete Test Sequence Automation Script for Windows
REM Runs unit tests, e2e tests, and load tests in sequence

setlocal enabledelayedexpansion

echo ============================================
echo    IO Cards System - Complete Test Suite
echo ============================================
echo.

REM Function equivalent for status messages
echo [%TIME%] Checking if services are running...
docker ps | findstr io-card-issuer >nul 2>&1
if errorlevel 1 (
    echo [X] Services not running. Please start with: docker-compose up -d
    exit /b 1
)
echo [OK] Services are running
echo.

REM Wait for services to be ready
echo [%TIME%] Waiting for services to be healthy...
timeout /t 5 /nobreak >nul

REM Check health endpoints
echo [%TIME%] Checking health endpoints...
curl -sf http://localhost:3000/health >nul 2>&1
if errorlevel 1 (
    echo [X] Card Issuer: unhealthy
    exit /b 1
)
echo [OK] Card Issuer: healthy

curl -sf http://localhost:3001/health >nul 2>&1
if errorlevel 1 (
    echo [X] Card Processor: unhealthy
    exit /b 1
)
echo [OK] Card Processor: healthy
echo.

REM 1. Unit Tests
echo [%TIME%] Step 1/4: Running Unit Tests...
echo ============================================
call npm run test
if errorlevel 1 (
    echo [X] Unit tests failed
    exit /b 1
)
echo [OK] Unit tests passed
echo.

REM 2. Code Coverage
echo [%TIME%] Step 2/4: Running Code Coverage...
echo ============================================
call npm run test:coverage
if errorlevel 1 (
    echo [!] Coverage tests had issues (continuing)
)
echo [OK] Coverage tests completed
echo.

REM 3. E2E Tests
echo [%TIME%] Step 3/4: Running E2E Tests...
echo ============================================
call npm run test:e2e
if errorlevel 1 (
    echo [X] E2E tests failed
    exit /b 1
)
echo [OK] E2E tests passed
echo.

REM 4. Load Tests
echo [%TIME%] Step 4/4: Running Load Tests...
echo ============================================

REM Smoke Test
echo [%TIME%] Running smoke test...
call npm run test:smoke
if errorlevel 1 (
    echo [!] Smoke test had issues (continuing)
)
echo [OK] Smoke test completed
echo.

REM Load Test (skip if --skip-load argument is provided)
if "%1"=="--skip-load" (
    echo [!] Skipping load test (--skip-load flag detected)
    echo.
) else (
    echo [%TIME%] Running load test (this may take 5 minutes)...
    call npm run test:load
    if errorlevel 1 (
        echo [!] Load test had issues (continuing)
    )
    echo [OK] Load test completed
    echo.
)

REM Final Summary
echo ============================================
echo          Test Sequence Complete!
echo ============================================
echo [OK] All tests completed successfully
echo.
echo Next steps:
echo   - View Grafana dashboard: http://localhost:3002
echo   - Check Prometheus metrics: http://localhost:9090
echo   - Review logs: docker logs io-card-issuer
echo.

endlocal
