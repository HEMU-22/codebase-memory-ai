# Codebase Memory AI — VS Code Extension (Phase 2B.3)

Thin TypeScript LSP client that connects VS Code to `python -m backend.app.editor.lsp.stdio`.

## Features
- Live diagnostics (Tree-sitter + Python AST + `StaticBugAnalyzer` rules `SEC-001`–`CODE-001`, capped at 20/file).
- Hover explanations & lightbulb quick fixes (`Ctrl+.`) with inline diffs verified before display.
- Inline ghost-text completions (`Tab` accepts, `Esc` dismisses; never edits on its own).
- Contains **zero** intelligence logic — all analysis runs in the local Python backend.

## Build & Run
```powershell
cd editor-extension
npm install
npm run compile
```
Open `editor-extension/` in VS Code and press **F5** to launch the Extension Development Host. Configure `codebaseMemory.pythonPath` to point at `backend\.venv\Scripts\python.exe` and `codebaseMemory.backendRoot` to the project root.

## Limitations
- Requires the local Python backend environment.
- Completion quality depends on the configured model (local Ollama models are weaker than hosted large models; default offline mode uses deterministic templates).
