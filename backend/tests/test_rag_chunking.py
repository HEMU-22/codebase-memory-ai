import pytest
from backend.app.rag.chunking.chunker import CodeChunker


def test_symbol_and_window_chunking():
    chunker = CodeChunker(chunk_size_lines=10, chunk_overlap_lines=2)
    sample_code = (
        "import os\n"
        "import sys\n\n"
        "class AuthService:\n"
        "    def authenticate(self, user, token):\n"
        "        if not token:\n"
        "            return False\n"
        "        return True\n\n"
        "def helper_fn():\n"
        "    print('helper')\n"
    )

    symbols = [
        {
            "id": "sym-1",
            "name": "AuthService",
            "kind": "class",
            "start_line": 4,
            "end_line": 8,
            "signature": "class AuthService",
        },
        {
            "id": "sym-2",
            "name": "helper_fn",
            "kind": "function",
            "start_line": 10,
            "end_line": 11,
            "signature": "def helper_fn()",
        },
    ]

    chunks = chunker.chunk_file(
        project_id="test-proj",
        file_id="test-file",
        file_path="auth/service.py",
        language="python",
        content=sample_code,
        symbols=symbols,
    )

    assert len(chunks) >= 2
    # Check symbol chunks
    class_chunk = next((c for c in chunks if c.symbol_name == "AuthService"), None)
    assert class_chunk is not None
    assert class_chunk.start_line == 4
    assert class_chunk.end_line == 8
    assert class_chunk.chunk_type == "symbol"
    assert "def authenticate" in class_chunk.content

    fn_chunk = next((c for c in chunks if c.symbol_name == "helper_fn"), None)
    assert fn_chunk is not None
    assert fn_chunk.chunk_type == "symbol"


def test_empty_file_chunking():
    chunker = CodeChunker()
    chunks = chunker.chunk_file("p", "f", "empty.py", "python", "", symbols=[])
    assert chunks == []
