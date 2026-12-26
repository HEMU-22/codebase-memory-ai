# Docker & Developer Environment Setup (Phase A)

## Recorded Environment (`docs/verification/env.txt`)
- **WSL2:** Default distribution `docker-desktop`, Default version `2`.
- **Docker CLI:** `29.10.2` (API `1.57`, `windows/amd64`, context `desktop-linux`).
- **Engine status on last check:** **Stopped** (`open //./pipe/dockerDesktopLinuxEngine: The system cannot find the file specified`).

## Start Docker Desktop & Verify
```powershell
Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
# Wait ~20-30s until the tray icon shows Running, then run:
& "C:\Program Files\Docker\Docker\resources\bin\docker.exe" version
& "C:\Program Files\Docker\Docker\resources\bin\docker.exe" info --format "ServerVersion={{.ServerVersion}}"
& "C:\Program Files\Docker\Docker\resources\bin\docker.exe" run --rm hello-world
```
Expected `hello-world` output: `Hello from Docker!`

## Troubleshooting If Engine Fails to Start
- Enable Windows optional features **Virtual Machine Platform** and **Windows Subsystem for Linux** (`wsl --update`).
- Ensure BIOS hardware virtualization (VT-x / AMD-V) is enabled.
- Add your user to the `docker-users` group if you see pipe permission errors.
- Check corporate proxy / antivirus exclusions for `docker_engine` and `dockerDesktopLinuxEngine`.

## Security Policy
- All Tier 1 runner images in `backend/app/languages/registry.py` are pinned by version and `@sha256:` digest (no `:latest`).
- When Docker is absent or stopped, **untrusted code execution is refused** (`403 docker_required_for_untrusted` in `backend/app/sandbox/runner.py`). Default is `trusted=False`.
