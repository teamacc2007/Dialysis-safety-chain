# Dialysis Safety Chain – Local Development Setup Guide

This guide covers running the **Dialysis Safety Chain** application locally on Windows using its original stack: **Angular 20.3** (`pnpm 10.34.3` via Corepack), **ASP.NET Core (.NET 10)**, and **PostgreSQL 18.6**.

---

## 1. Required Software

- **Node.js**: `v24.x` (or `v22.x` per `.mise.toml`) with **Corepack** enabled for `pnpm@10.34.3`
- **.NET SDK**: `.NET 10.0` (`10.0.401` or later)
- **PostgreSQL**: `PostgreSQL 18.6` (`postgresql-x64-18` Windows service)

---

## 2. Database Setup (PostgreSQL 18.6)

- **Host**: `127.0.0.1`
- **Port**: `1234` (configured on the local `postgresql-x64-18` service)
- **Database**: `tsrm_dialysis`
- **Authentication**: `SCRAM-SHA-256`

### Secure Credential Configuration (.NET User Secrets)

Credentials are stored in `.NET User Secrets` (outside the repository, under `%APPDATA%\Microsoft\UserSecrets\b003337b-8e0e-4adc-9386-72bf2d49e206\secrets.json`) and are never written to `appsettings.json` or `appsettings.Development.json`.

If you ever need to update the local PostgreSQL password, run in PowerShell from the project root:

```powershell
$sec = Read-Host "Enter PostgreSQL password for postgres@127.0.0.1:1234" -AsSecureString
$bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($sec)
try {
  $pw = [System.Runtime.InteropServices.Marshal]::PtrToStringAuto($bstr)
  dotnet user-secrets set "ConnectionStrings:DefaultConnection" "Host=127.0.0.1;Port=1234;Database=tsrm_dialysis;Username=postgres;Password=$pw" --project backend\TsrmDialysisApi\TsrmDialysisApi.csproj
} finally {
  [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
  Remove-Variable pw, sec, bstr -ErrorAction SilentlyContinue
}
```

On startup in `Development` mode, `Program.cs` runs `EnsurePostgresDatabaseAndSchemaAsync` to ensure `tsrm_dialysis` and all 11 EF Core tables exist.

---

## 3. Starting the Application

### Quick Start (Recommended)

Double-click or run:

```bat
start-local.bat
```

This checks ports `5080` and `4200` to avoid duplicate processes, starts the ASP.NET Core backend in `Development` mode (loading `.NET User Secrets`), and starts the Angular dev server.

### Manual Startup

**Backend** (Terminal 1):
```powershell
$env:ASPNETCORE_ENVIRONMENT = "Development"
dotnet run --project backend\TsrmDialysisApi\TsrmDialysisApi.csproj
```

**Frontend** (Terminal 2):
```powershell
corepack pnpm start
```

---

## 4. Application URLs

| Service | URL | Notes |
| :--- | :--- | :--- |
| **Frontend (Angular)** | `http://localhost:4200` | Proxies `/api/*` to `http://127.0.0.1:5080` via `proxy.conf.json` |
| **Backend API** | `http://127.0.0.1:5080` | Enforced by `UseUrls` in `Program.cs` |
| **Health Check** | `http://127.0.0.1:5080/api/health` | Verifies PostgreSQL connectivity and table counts |

### Local Development Login Credentials

- **Staff Roles** (`OPD`, `Nurse`, `Doctor`, `Technician`, `Admin`, `Quality`): Enter the role name as the Login ID and `12345` as the password.
- **Patient Portal**: Enter a patient ID/UHID (e.g., `2563-1024`) and a 10-digit mobile number (e.g., `9876543210`).

---

## 5. Shutdown Instructions

Run the shutdown script from the project root:

```bat
stop-local.bat
```

Or close the two command windows opened by `start-local.bat`.

---

## 6. Troubleshooting

- **Backend fails to connect to PostgreSQL**:
  - Verify `postgresql-x64-18` is running in Windows Services (`services.msc`) and listening on port `1234`.
  - Ensure `ASPNETCORE_ENVIRONMENT=Development` is set so `.NET User Secrets` are loaded.
  - Re-run the `dotnet user-secrets set` command above if the `postgres` password changed.
- **`pnpm` command not found**:
  - Use `corepack pnpm <command>` (e.g., `corepack pnpm start`, `corepack pnpm run build`).
- **Port `4200` or `5080` already in use**:
  - Run `stop-local.bat` to terminate existing dev server processes on those ports.
