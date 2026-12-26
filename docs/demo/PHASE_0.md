# Phase 0 Demo Script — Upload → Auto-Index → Dashboard

*Estimated time: 5 minutes.*

## Prerequisites
Start both servers (in two terminals):
```powershell
# Terminal 1 — Backend
.\backend\.venv\Scripts\python.exe -m uvicorn backend.app.main:app --host 127.0.0.1 --port 8000 --reload

# Terminal 2 — Frontend
npm run dev --prefix frontend -- --host 127.0.0.1 --port 5173
```

## Steps
1. **Open the app:** Navigate to `http://127.0.0.1:5173/` and sign in (or click **Continue as Local Guest**).
2. **Create a fresh project:**
   - Open `workspace/ → upload-index` in the sidebar.
   - Click the **Create Project** tab, name it `phase0-demo`, and submit.
   - Expected: Toast confirms creation; the active project selector switches to `phase0-demo`.
3. **Verify honest empty state:**
   - Open `workspace/ → dashboard`.
   - Expected: `phase0-demo` displays `0 files` and a yellow **`[no files]`** badge (never `[ready]`).
4. **Upload a sample ZIP:**
   - Return to `workspace/ → upload-index` → **ZIP Archive** tab.
   - Select any small `.zip` containing `.py` or `.ts` source files and click **Upload & Index Archive**.
   - Expected: Progress indicator runs, toast shows `Uploaded ... and indexed N file(s) (M symbols).`, and no browser `alert()` popup appears.
5. **Confirm Dashboard & Projects reflect real DB counts:**
   - Open `workspace/ → dashboard`.
   - Expected: `phase0-demo` now shows the real indexed file count (`> 0`) and **`[ready]`**, matching **Codebase Insights** (`N indexed files`).
   - Open `workspace/ → projects`.
   - Expected: The uploaded source files appear in the file list.
6. **Confirm security rejection (Zip-Slip / oversize):**
   - Verified automatically by `pytest backend/tests/test_fix_upload_and_github.py -q`.

## Pass Criteria
- `0` uncaught console errors in browser DevTools.
- `0` horizontal overflow at `1366×768`.
- `phase0-demo` updates automatically from `[no files]` (`0`) → `[ready]` (`> 0`).
