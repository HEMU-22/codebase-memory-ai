import pytest
from backend.app.parser.manager import parser_manager
from backend.app.services.indexer import is_binary_content


def test_invalid_source_syntax():
    """Parser must handle broken syntax gracefully and flag has_errors without throwing."""
    broken_python = b"""
def broken_function(
    x = 10
    if True
        return
"""
    result = parser_manager.parse_code(broken_python, "broken.py")
    assert result.language == "python"
    assert result.has_errors is True
    assert "syntax anomalies" in result.error_message or "error" in result.error_message.lower()


def test_empty_source_file():
    """Empty files must produce a valid clean result with zero symbols."""
    result = parser_manager.parse_code(b"", "empty.py")
    assert result.language == "python"
    assert len(result.symbols) == 0
    assert len(result.relationships) == 0
    assert result.has_errors is False


def test_unsupported_extensions():
    """Unsupported files must report language='unsupported' without crashing."""
    unsupported_samples = [
        ("README.md", b"# Documentation header\n"),
        ("config.yaml", b"key: value\n"),
        ("random.xyz", b"something unknown\n"),
    ]
    for filename, content in unsupported_samples:
        result = parser_manager.parse_code(content, filename)
        assert result.language == "unsupported"
        assert len(result.symbols) == 0
        assert "not supported" in result.error_message.lower()


def test_binary_file_detection():
    """Null bytes must be identified as binary content."""
    binary_data = b"\x7fELF\x02\x01\x01\x00\x00\x00\x00\x00\x00\x00\x00\x00"
    assert is_binary_content(binary_data) is True

    text_data = b"def normal_python():\n    return 42\n"
    assert is_binary_content(text_data) is False
