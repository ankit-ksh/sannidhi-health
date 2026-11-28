# Run the API locally without Docker (SQLite file, demo data, auto-reload).
# Usage: powershell -File scripts/dev-api.ps1
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
Set-Location (Join-Path $root 'services/api')
$dataDir = Join-Path $root '.data'
New-Item -ItemType Directory -Force $dataDir | Out-Null
$env:DATABASE_URL = "sqlite:///$($dataDir -replace '\\','/')/dev.sqlite3"
$uv = (Get-Command uv -ErrorAction SilentlyContinue).Source
if (-not $uv) {  # freshly installed via winget, PATH not refreshed yet
  $uv = Get-ChildItem "$env:LOCALAPPDATA\Microsoft\WinGet" -Recurse -Filter uv.exe -ErrorAction SilentlyContinue |
    Select-Object -First 1 -ExpandProperty FullName
}
if (-not $uv) { throw 'uv not found. Install it: winget install astral-sh.uv' }
& $uv run alembic upgrade head
& $uv run python -m app.seed
& $uv run uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
