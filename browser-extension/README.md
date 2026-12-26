# Codebase Memory AI — Website Intelligence Extension (Manifest V3)

Captures a structured **Design Spec JSON (v1.0)** from the active tab **only when you click**.

## Privacy Guarantees
- Requests **only** `activeTab` and `scripting` permissions (no broad host permissions).
- Never reads cookies, `localStorage`, `sessionStorage`, tokens, or form/input values.
- Warns if a password input is detected (possible authenticated page) and lets you exclude CSS selectors before capture.
- Never transmits HTML to any external server; sends the scrubbed Design Spec only when you explicitly click **Send to Codebase Memory AI**.
- Reports cross-origin stylesheets that cannot be inspected honestly.

## Load Unpacked in Chrome / Edge
1. Open `chrome://extensions` (or `edge://extensions`).
2. Enable **Developer mode**.
3. Click **Load unpacked** and select this `browser-extension/` directory.
4. Ensure the backend is running at `http://127.0.0.1:8000` (or download `design-spec.json` and import it inside the **Website Intelligence** screen).
