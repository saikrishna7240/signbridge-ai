@echo off
cd ml-service
if exist ..\backend\.venv\Scripts\python.exe (
    ..\backend\.venv\Scripts\python.exe -m app.main
    pause
    exit /b
)
if not exist .venv python -m venv .venv
call .venv\Scripts\activate
pip install -r requirements.txt
python -m app.main
pause
