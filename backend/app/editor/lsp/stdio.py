"""Stdio JSON-RPC transport for the VS Code extension (`editor-extension/`).

Run with:
    python -m backend.app.editor.lsp.stdio
"""
import asyncio
import json
import sys
from typing import Any, Dict, Optional

from backend.app.editor.lsp.server import editor_lsp_server


def _read_message() -> Optional[Dict[str, Any]]:
    content_length = 0
    while True:
        line = sys.stdin.buffer.readline()
        if not line:
            return None
        header = line.decode("ascii", errors="ignore").strip()
        if not header:
            break
        if header.lower().startswith("content-length:"):
            content_length = int(header.split(":", 1)[1].strip())
    if content_length <= 0:
        return None
    body = sys.stdin.buffer.read(content_length)
    return json.loads(body.decode("utf-8"))


def _write_message(payload: Dict[str, Any]) -> None:
    encoded = json.dumps(payload).encode("utf-8")
    sys.stdout.buffer.write(f"Content-Length: {len(encoded)}\r\n\r\n".encode("ascii"))
    sys.stdout.buffer.write(encoded)
    sys.stdout.buffer.flush()


async def main() -> None:
    while True:
        msg = _read_message()
        if msg is None:
            break
        if msg.get("method") == "exit":
            break
        response = await editor_lsp_server.handle_rpc(msg)
        if response is not None:
            _write_message(response)


if __name__ == "__main__":
    asyncio.run(main())
