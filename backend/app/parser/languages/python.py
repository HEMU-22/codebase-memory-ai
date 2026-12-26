from typing import Optional, List, Dict, Any
from tree_sitter import Language, Node
import tree_sitter_python
from backend.app.parser.languages.base import BaseLanguageParser
from backend.app.parser.schema import ParsedFileResult, ParsedSymbol, ParsedRelationship


class PythonParser(BaseLanguageParser):
    def __init__(self):
        super().__init__(Language(tree_sitter_python.language()), "python")

    def _extract_parameters(self, params_node: Optional[Node], code_bytes: bytes) -> List[Dict[str, Any]]:
        params = []
        if not params_node:
            return params

        for child in params_node.children:
            if child.type in ("identifier", "typed_parameter", "default_parameter", "typed_default_parameter"):
                p_name = ""
                p_type = None
                p_def = None

                if child.type == "identifier":
                    p_name = self.get_text(child, code_bytes)
                elif child.type == "typed_parameter":
                    name_node = child.child_by_field_name("name") or child.children[0]
                    p_name = self.get_text(name_node, code_bytes)
                    type_node = child.child_by_field_name("type")
                    if type_node:
                        p_type = self.get_text(type_node, code_bytes)
                elif child.type == "default_parameter":
                    name_node = child.child_by_field_name("name") or child.children[0]
                    p_name = self.get_text(name_node, code_bytes)
                    val_node = child.child_by_field_name("value")
                    if val_node:
                        p_def = self.get_text(val_node, code_bytes)
                elif child.type == "typed_default_parameter":
                    name_node = child.child_by_field_name("name") or child.children[0]
                    p_name = self.get_text(name_node, code_bytes)
                    type_node = child.child_by_field_name("type")
                    if type_node:
                        p_type = self.get_text(type_node, code_bytes)
                    val_node = child.child_by_field_name("value")
                    if val_node:
                        p_def = self.get_text(val_node, code_bytes)

                if p_name and p_name != "self" and p_name != "cls":
                    params.append({
                        "name": p_name,
                        "type": p_type,
                        "default": p_def,
                    })
        return params

    def _extract_docstring(self, body_node: Optional[Node], code_bytes: bytes) -> Optional[str]:
        if not body_node:
            return None
        for child in body_node.children:
            if child.type == "expression_statement":
                for sub in child.children:
                    if sub.type == "string":
                        raw = self.get_text(sub, code_bytes)
                        return raw.strip('"""').strip("'''").strip()
            elif child.type not in ("comment", "\n"):
                break
        return None

    def _extract_symbols_and_relations(
        self, root_node: Node, code_bytes: bytes, result: ParsedFileResult
    ) -> None:
        def traverse(node: Node, current_class: Optional[str] = None, current_func: Optional[str] = None):
            node_type = node.type

            # 1. Imports
            if node_type == "import_statement":
                # e.g., import os, sys
                import_text = self.get_text(node, code_bytes)
                start_l, end_l, start_c, end_c = self.get_node_range(node)
                for child in node.children:
                    if child.type == "dotted_name":
                        target_module = self.get_text(child, code_bytes)
                        result.symbols.append(
                            ParsedSymbol(
                                name=target_module,
                                kind="import",
                                start_line=start_l,
                                end_line=end_l,
                                start_col=start_c,
                                end_col=end_c,
                                signature=import_text,
                            )
                        )
                        result.relationships.append(
                            ParsedRelationship(
                                relationship_type="imports",
                                target_name=target_module,
                                source_name=current_func or current_class,
                                line_number=start_l,
                            )
                        )
            elif node_type == "import_from_statement":
                # e.g., from os.path import join
                import_text = self.get_text(node, code_bytes)
                start_l, end_l, start_c, end_c = self.get_node_range(node)
                mod_node = node.child_by_field_name("module_name")
                module_name = self.get_text(mod_node, code_bytes) if mod_node else ""

                for child in node.children:
                    if child.type == "dotted_name" and child != mod_node:
                        imported_sym = self.get_text(child, code_bytes)
                        full_name = f"{module_name}.{imported_sym}" if module_name else imported_sym
                        result.symbols.append(
                            ParsedSymbol(
                                name=full_name,
                                kind="import",
                                start_line=start_l,
                                end_line=end_l,
                                start_col=start_c,
                                end_col=end_c,
                                signature=import_text,
                            )
                        )
                        result.relationships.append(
                            ParsedRelationship(
                                relationship_type="imports",
                                target_name=full_name,
                                source_name=current_func or current_class,
                                line_number=start_l,
                            )
                        )

            # 2. Classes
            elif node_type == "class_definition":
                name_node = node.child_by_field_name("name")
                class_name = self.get_text(name_node, code_bytes) if name_node else "AnonymousClass"
                start_l, end_l, start_c, end_c = self.get_node_range(node)
                body_node = node.child_by_field_name("body")
                docstring = self._extract_docstring(body_node, code_bytes)

                # Base classes (inheritance)
                superclasses_node = node.child_by_field_name("superclasses")
                if superclasses_node:
                    for child in superclasses_node.children:
                        if child.type in ("identifier", "attribute"):
                            base_name = self.get_text(child, code_bytes)
                            result.relationships.append(
                                ParsedRelationship(
                                    relationship_type="inherits",
                                    target_name=base_name,
                                    source_name=class_name,
                                    line_number=start_l,
                                )
                            )

                first_line = self.get_text(node, code_bytes).split("\n")[0]
                result.symbols.append(
                    ParsedSymbol(
                        name=class_name,
                        kind="class",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=first_line,
                        docstring=docstring,
                        parent_name=current_class,
                    )
                )

                # Traverse children inside class
                for child in node.children:
                    traverse(child, current_class=class_name, current_func=current_func)
                return

            # 3. Functions / Methods
            elif node_type in ("function_definition", "async_function_definition"):
                name_node = node.child_by_field_name("name")
                func_name = self.get_text(name_node, code_bytes) if name_node else "anonymous"
                start_l, end_l, start_c, end_c = self.get_node_range(node)

                # Return type
                return_type_node = node.child_by_field_name("return_type")
                return_type = self.get_text(return_type_node, code_bytes) if return_type_node else None

                # Parameters
                params_node = node.child_by_field_name("parameters")
                params = self._extract_parameters(params_node, code_bytes)

                body_node = node.child_by_field_name("body")
                docstring = self._extract_docstring(body_node, code_bytes)

                kind = "method" if current_class else "function"
                first_line = self.get_text(node, code_bytes).split("\n")[0]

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
                        signature=first_line,
                        docstring=docstring,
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

                # Traverse function body
                for child in node.children:
                    traverse(child, current_class=current_class, current_func=func_name)
                return

            # 4. Function Calls
            elif node_type == "call":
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

            # 5. Top-level variables
            elif node_type == "assignment" and not current_func:
                left = node.child_by_field_name("left")
                if left and left.type == "identifier":
                    var_name = self.get_text(left, code_bytes)
                    start_l, end_l, start_c, end_c = self.get_node_range(node)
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

            for child in node.children:
                traverse(child, current_class=current_class, current_func=current_func)

        traverse(root_node)
