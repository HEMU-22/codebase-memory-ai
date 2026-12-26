from abc import ABC, abstractmethod
from typing import Optional, Tuple
from tree_sitter import Language, Parser, Node
from backend.app.parser.schema import ParsedFileResult, ParsedSymbol, ParsedRelationship


class BaseLanguageParser(ABC):
    """Abstract base class for normalized language-specific Tree-sitter parsers."""

    def __init__(self, language: Language, language_name: str):
        self.language = language
        self.language_name = language_name
        self.parser = Parser(self.language)

    def get_text(self, node: Node, code_bytes: bytes) -> str:
        """Safely decode node text from code bytes."""
        try:
            return code_bytes[node.start_byte:node.end_byte].decode("utf-8", errors="replace").strip()
        except Exception:
            return ""

    def get_node_range(self, node: Node) -> Tuple[int, int, int, int]:
        """Convert tree-sitter 0-indexed positions to human 1-indexed line numbers."""
        start_line = node.start_point.row + 1
        end_line = node.end_point.row + 1
        start_col = node.start_point.column
        end_col = node.end_point.column
        return start_line, end_line, start_col, end_col

    def parse(self, code_bytes: bytes, file_path: str = "") -> ParsedFileResult:
        """Parse source code and extract symbols and relationships with error safety."""
        lines = code_bytes.split(b"\n")
        line_count = len(lines)
        result = ParsedFileResult(
            file_path=file_path,
            language=self.language_name,
            line_count=line_count,
        )

        if not code_bytes.strip():
            return result

        try:
            tree = self.parser.parse(code_bytes)
            if tree.root_node is None:
                result.has_errors = True
                result.error_message = "Parser produced empty root node"
                return result

            # Check if root node or children contain ERROR
            if tree.root_node.has_error:
                result.has_errors = True
                result.error_message = "File contains syntax anomalies or parsing errors"

            self._extract_symbols_and_relations(tree.root_node, code_bytes, result)

        except Exception as e:
            result.has_errors = True
            result.error_message = f"Parser exception: {str(e)}"

        return result

    @abstractmethod
    def _extract_symbols_and_relations(
        self, root_node: Node, code_bytes: bytes, result: ParsedFileResult
    ) -> None:
        """Implement language-specific AST visitor to extract symbols and relationships."""
        pass
