from typing import Optional, List, Dict, Any
from tree_sitter import Language, Node
import tree_sitter_javascript
from backend.app.parser.languages.base import BaseLanguageParser
from backend.app.parser.schema import ParsedFileResult, ParsedSymbol, ParsedRelationship


class JavaScriptParser(BaseLanguageParser):
    def __init__(self, language: Optional[Language] = None, language_name: str = "javascript"):
        lang = language or Language(tree_sitter_javascript.language())
        super().__init__(lang, language_name)

    def _extract_parameters(self, params_node: Optional[Node], code_bytes: bytes) -> List[Dict[str, Any]]:
        params = []
        if not params_node:
            return params
        for child in params_node.children:
            if child.type in ("identifier", "assignment_pattern", "rest_pattern", "formal_parameters", "required_parameter", "optional_parameter"):
                p_text = self.get_text(child, code_bytes)
                name = p_text.split("=")[0].split(":")[0].strip()
                p_type = None
                if ":" in p_text:
                    p_type = p_text.split(":")[1].split("=")[0].strip()
                params.append({"name": name, "type": p_type, "default": None})
        return params

    def _extract_symbols_and_relations(
        self, root_node: Node, code_bytes: bytes, result: ParsedFileResult
    ) -> None:
        def traverse(node: Node, current_class: Optional[str] = None, current_func: Optional[str] = None):
            node_type = node.type

            # 1. Imports
            if node_type == "import_statement":
                raw_text = self.get_text(node, code_bytes)
                start_l, end_l, start_c, end_c = self.get_node_range(node)
                source_node = node.child_by_field_name("source")
                source_module = self.get_text(source_node, code_bytes).strip("'\"") if source_node else "unknown"

                result.symbols.append(
                    ParsedSymbol(
                        name=source_module,
                        kind="import",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=raw_text,
                    )
                )
                result.relationships.append(
                    ParsedRelationship(
                        relationship_type="imports",
                        target_name=source_module,
                        source_name=current_func or current_class,
                        line_number=start_l,
                    )
                )

            # 2. Exports
            elif node_type == "export_statement":
                raw_text = self.get_text(node, code_bytes)
                start_l, end_l, start_c, end_c = self.get_node_range(node)
                result.symbols.append(
                    ParsedSymbol(
                        name="export",
                        kind="export",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=raw_text.split("\n")[0],
                    )
                )

            # 3. Classes
            elif node_type == "class_declaration":
                name_node = node.child_by_field_name("name")
                class_name = self.get_text(name_node, code_bytes) if name_node else "AnonymousClass"
                start_l, end_l, start_c, end_c = self.get_node_range(node)

                # Inheritance (class_heritage: extends BaseClass)
                for child in node.children:
                    if child.type == "class_heritage":
                        def find_base_ids(h_node: Node):
                            for sub in h_node.children:
                                if sub.type in ("identifier", "type_identifier", "member_expression"):
                                    name = self.get_text(sub, code_bytes)
                                    if name and name not in ("extends", "implements"):
                                        result.relationships.append(
                                            ParsedRelationship(
                                                relationship_type="inherits",
                                                target_name=name,
                                                source_name=class_name,
                                                line_number=start_l,
                                            )
                                        )
                                else:
                                    find_base_ids(sub)
                        find_base_ids(child)

                result.symbols.append(
                    ParsedSymbol(
                        name=class_name,
                        kind="class",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=self.get_text(node, code_bytes).split("\n")[0],
                        parent_name=current_class,
                    )
                )

                for child in node.children:
                    traverse(child, current_class=class_name, current_func=current_func)
                return

            # 4. Functions & Methods
            elif node_type in ("function_declaration", "method_definition"):
                name_node = node.child_by_field_name("name")
                func_name = self.get_text(name_node, code_bytes) if name_node else "anonymous"
                start_l, end_l, start_c, end_c = self.get_node_range(node)

                params_node = node.child_by_field_name("parameters")
                params = self._extract_parameters(params_node, code_bytes)

                return_type_node = node.child_by_field_name("return_type")
                return_type = self.get_text(return_type_node, code_bytes) if return_type_node else None

                kind = "method" if (current_class or node_type == "method_definition") else "function"

                result.symbols.append(
                    ParsedSymbol(
                        name=func_name,
                        kind=kind,
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        return_type=return_type,
                        parameters=params,
                        signature=self.get_text(node, code_bytes).split("\n")[0],
                        parent_name=current_class,
                    )
                )

                if current_class:
                    result.relationships.append(
                        ParsedRelationship(
                            relationship_type="defines",
                            target_name=f"{current_class}.{func_name}",
                            source_name=current_class,
                            line_number=start_l,
                        )
                    )

                for child in node.children:
                    traverse(child, current_class=current_class, current_func=func_name)
                return

            # Arrow function in variable assignment: const myFunc = (x) => ...
            elif node_type == "variable_declarator":
                name_node = node.child_by_field_name("name")
                val_node = node.child_by_field_name("value")
                var_name = self.get_text(name_node, code_bytes) if name_node else ""
                start_l, end_l, start_c, end_c = self.get_node_range(node)

                if val_node and val_node.type in ("arrow_function", "function_expression"):
                    params_node = val_node.child_by_field_name("parameters")
                    params = self._extract_parameters(params_node, code_bytes)
                    result.symbols.append(
                        ParsedSymbol(
                            name=var_name,
                            kind="function",
                            start_line=start_l,
                            end_line=end_l,
                            start_col=start_c,
                            end_col=end_c,
                            parameters=params,
                            signature=f"{var_name} = {self.get_text(val_node, code_bytes).split('{')[0].strip()}",
                            parent_name=current_class,
                        )
                    )
                    for child in val_node.children:
                        traverse(child, current_class=current_class, current_func=var_name)
                    return
                elif not current_func and var_name:
                    # Top-level constant/variable
                    result.symbols.append(
                        ParsedSymbol(
                            name=var_name,
                            kind="variable",
                            start_line=start_l,
                            end_line=end_l,
                            start_col=start_c,
                            end_col=end_c,
                            signature=self.get_text(node, code_bytes),
                            parent_name=current_class,
                        )
                    )

            # 5. Calls
            elif node_type == "call_expression":
                func_node = node.child_by_field_name("function")
                if func_node:
                    called_name = self.get_text(func_node, code_bytes)
                    start_l, _, _, _ = self.get_node_range(node)
                    result.relationships.append(
                        ParsedRelationship(
                            relationship_type="calls",
                            target_name=called_name,
                            source_name=current_func or current_class,
                            line_number=start_l,
                        )
                    )

            for child in node.children:
                traverse(child, current_class=current_class, current_func=current_func)

        traverse(root_node)
