from typing import Optional, List, Dict, Any
from tree_sitter import Language, Node
import tree_sitter_c
from backend.app.parser.languages.base import BaseLanguageParser
from backend.app.parser.schema import ParsedFileResult, ParsedSymbol, ParsedRelationship


class CParser(BaseLanguageParser):
    def __init__(self, language: Optional[Language] = None, language_name: str = "c"):
        lang = language or Language(tree_sitter_c.language())
        super().__init__(lang, language_name)

    def _extract_parameters(self, params_node: Optional[Node], code_bytes: bytes) -> List[Dict[str, Any]]:
        params = []
        if not params_node:
            return params
        for child in params_node.children:
            if child.type == "parameter_declaration":
                type_node = child.child_by_field_name("type")
                decl_node = child.child_by_field_name("declarator")
                p_type = self.get_text(type_node, code_bytes) if type_node else None
                p_name = self.get_text(decl_node, code_bytes) if decl_node else ""
                if p_name:
                    params.append({"name": p_name, "type": p_type, "default": None})
        return params

    def _extract_symbols_and_relations(
        self, root_node: Node, code_bytes: bytes, result: ParsedFileResult
    ) -> None:
        def traverse(node: Node, current_scope: Optional[str] = None):
            node_type = node.type

            # 1. Includes
            if node_type == "preproc_include":
                path_node = node.child_by_field_name("path")
                if path_node:
                    include_name = self.get_text(path_node, code_bytes).strip("<>\"'")
                    start_l, end_l, start_c, end_c = self.get_node_range(node)
                    result.symbols.append(
                        ParsedSymbol(
                            name=include_name,
                            kind="import",
                            start_line=start_l,
                            end_line=end_l,
                            start_col=start_c,
                            end_col=end_c,
                            signature=self.get_text(node, code_bytes),
                        )
                    )
                    result.relationships.append(
                        ParsedRelationship(
                            relationship_type="imports",
                            target_name=include_name,
                            source_name=current_scope,
                            line_number=start_l,
                        )
                    )

            # 2. Structs & Enums
            elif node_type in ("struct_specifier", "union_specifier", "enum_specifier"):
                name_node = node.child_by_field_name("name")
                if name_node:
                    struct_name = self.get_text(name_node, code_bytes)
                    start_l, end_l, start_c, end_c = self.get_node_range(node)
                    kind = "class" if node_type == "struct_specifier" else "type_alias"
                    result.symbols.append(
                        ParsedSymbol(
                            name=struct_name,
                            kind=kind,
                            start_line=start_l,
                            end_line=end_l,
                            start_col=start_c,
                            end_col=end_c,
                            signature=self.get_text(node, code_bytes).split("{")[0].strip(),
                        )
                    )

            # 3. Functions
            elif node_type == "function_definition":
                type_node = node.child_by_field_name("type")
                decl_node = node.child_by_field_name("declarator")

                return_type = self.get_text(type_node, code_bytes) if type_node else None
                func_name = "anonymous"
                params = []

                if decl_node:
                    # decl_node can be a function_declarator
                    if decl_node.type == "function_declarator":
                        name_sub = decl_node.child_by_field_name("declarator")
                        func_name = self.get_text(name_sub, code_bytes) if name_sub else self.get_text(decl_node, code_bytes)
                        params_node = decl_node.child_by_field_name("parameters")
                        params = self._extract_parameters(params_node, code_bytes)
                    else:
                        func_name = self.get_text(decl_node, code_bytes).split("(")[0].strip()

                start_l, end_l, start_c, end_c = self.get_node_range(node)
                sig = self.get_text(node, code_bytes).split("{")[0].strip()

                result.symbols.append(
                    ParsedSymbol(
                        name=func_name,
                        kind="function",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        return_type=return_type,
                        parameters=params,
                        signature=sig,
                    )
                )

                for child in node.children:
                    traverse(child, current_scope=func_name)
                return

            # 4. Calls
            elif node_type == "call_expression":
                func_node = node.child_by_field_name("function")
                if func_node:
                    called_name = self.get_text(func_node, code_bytes)
                    start_l, _, _, _ = self.get_node_range(node)
                    result.relationships.append(
                        ParsedRelationship(
                            relationship_type="calls",
                            target_name=called_name,
                            source_name=current_scope,
                            line_number=start_l,
                        )
                    )

            for child in node.children:
                traverse(child, current_scope=current_scope)

        traverse(root_node)
