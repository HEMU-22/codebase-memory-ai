from typing import Optional
from tree_sitter import Language, Node
import tree_sitter_typescript
from backend.app.parser.languages.javascript import JavaScriptParser
from backend.app.parser.schema import ParsedFileResult, ParsedSymbol, ParsedRelationship


class TypeScriptParser(JavaScriptParser):
    def __init__(self, is_tsx: bool = False):
        lang_fn = tree_sitter_typescript.language_tsx if is_tsx else tree_sitter_typescript.language_typescript
        super().__init__(Language(lang_fn()), "typescript" if not is_tsx else "tsx")

    def _extract_symbols_and_relations(
        self, root_node: Node, code_bytes: bytes, result: ParsedFileResult
    ) -> None:
        # First call base JS extraction
        super()._extract_symbols_and_relations(root_node, code_bytes, result)

        # Then extract TS-specific symbols: interfaces, type aliases, enums
        def traverse_ts(node: Node):
            node_type = node.type
            start_l, end_l, start_c, end_c = self.get_node_range(node)

            if node_type == "interface_declaration":
                name_node = node.child_by_field_name("name")
                name = self.get_text(name_node, code_bytes) if name_node else "AnonymousInterface"
                result.symbols.append(
                    ParsedSymbol(
                        name=name,
                        kind="interface",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=self.get_text(node, code_bytes).split("{")[0].strip(),
                    )
                )

            elif node_type == "type_alias_declaration":
                name_node = node.child_by_field_name("name")
                name = self.get_text(name_node, code_bytes) if name_node else "AnonymousType"
                result.symbols.append(
                    ParsedSymbol(
                        name=name,
                        kind="type_alias",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=self.get_text(node, code_bytes).split("\n")[0].strip(),
                    )
                )

            elif node_type == "enum_declaration":
                name_node = node.child_by_field_name("name")
                name = self.get_text(name_node, code_bytes) if name_node else "AnonymousEnum"
                result.symbols.append(
                    ParsedSymbol(
                        name=name,
                        kind="enum",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=f"enum {name}",
                    )
                )

            for child in node.children:
                traverse_ts(child)

        traverse_ts(root_node)
