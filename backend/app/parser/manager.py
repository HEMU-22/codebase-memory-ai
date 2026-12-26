import os
from typing import Dict, Optional
from backend.app.parser.languages.base import BaseLanguageParser
from backend.app.parser.languages.python import PythonParser
from backend.app.parser.languages.javascript import JavaScriptParser
from backend.app.parser.languages.typescript import TypeScriptParser
from backend.app.parser.languages.java import JavaParser
from backend.app.parser.languages.c import CParser
from backend.app.parser.languages.cpp import CppParser
from backend.app.parser.languages.sql import SqlParser
from backend.app.parser.schema import ParsedFileResult


class ParserManager:
    """Manages language detection and Tree-sitter parsers for supported languages."""

    EXTENSION_MAP = {
        ".py": "python",
        ".js": "javascript",
        ".mjs": "javascript",
        ".cjs": "javascript",
        ".jsx": "javascript",
        ".ts": "typescript",
        ".tsx": "tsx",
        ".java": "java",
        ".c": "c",
        ".h": "c",
        ".cpp": "cpp",
        ".cc": "cpp",
        ".cxx": "cpp",
        ".hpp": "cpp",
        ".hh": "cpp",
        ".sql": "sql",
    }

    def __init__(self):
        self._parsers: Dict[str, BaseLanguageParser] = {}

    def get_supported_languages(self) -> list[str]:
        return ["python", "javascript", "typescript", "tsx", "java", "c", "cpp", "sql"]

    def detect_language(self, file_path: str) -> Optional[str]:
        _, ext = os.path.splitext(file_path.lower())
        return self.EXTENSION_MAP.get(ext)

    def get_parser(self, language: str) -> Optional[BaseLanguageParser]:
        if language in self._parsers:
            return self._parsers[language]

        parser: Optional[BaseLanguageParser] = None
        if language == "python":
            parser = PythonParser()
        elif language == "javascript":
            parser = JavaScriptParser()
        elif language == "typescript":
            parser = TypeScriptParser(is_tsx=False)
        elif language == "tsx":
            parser = TypeScriptParser(is_tsx=True)
        elif language == "java":
            parser = JavaParser()
        elif language == "c":
            parser = CParser()
        elif language == "cpp":
            parser = CppParser()
        elif language == "sql":
            parser = SqlParser()

        if parser:
            self._parsers[language] = parser

        return parser

    def parse_code(self, code_bytes: bytes, file_path: str) -> ParsedFileResult:
        """Detects language and parses code with error isolation."""
        language = self.detect_language(file_path)

        if not language:
            lines = code_bytes.split(b"\n")
            return ParsedFileResult(
                file_path=file_path,
                language="unsupported",
                line_count=len(lines),
                has_errors=False,
                error_message="Language not supported for AST parsing",
            )

        parser = self.get_parser(language)
        if not parser:
            return ParsedFileResult(
                file_path=file_path,
                language=language,
                has_errors=True,
                error_message=f"Parser implementation unavailable for '{language}'",
            )

        return parser.parse(code_bytes, file_path=file_path)


# Global singleton instance
parser_manager = ParserManager()
