from typing import Optional
from tree_sitter import Language, Node
import tree_sitter_cpp
from backend.app.parser.languages.c import CParser
from backend.app.parser.schema import ParsedFileResult, ParsedSymbol, ParsedRelationship


class CppParser(CParser):
    def __init__(self):
        super().__init__(Language(tree_sitter_cpp.language()), "cpp")

    def _extract_symbols_and_relations(
        self, root_node: Node, code_bytes: bytes, result: ParsedFileResult
    ) -> None:
        def traverse_cpp(node: Node, current_class: Optional[str] = None, current_func: Optional[str] = None):
            node_type = node.type

            # 1. Classes
            if node_type == "class_specifier":
                name_node = node.child_by_field_name("name")
                class_name = self.get_text(name_node, code_bytes) if name_node else "AnonymousClass"
                start_l, end_l, start_c, end_c = self.get_node_range(node)

                # Inheritance (base class)
                for child in node.children:
                    if child.type == "base_class_clause":
                        base_text = self.get_text(child, code_bytes).replace("public", "").replace("protected", "").replace("private", "").replace(":", "").strip()
                        for base in base_text.split(","):
                            clean_base = base.strip()
                            if clean_base:
                                result.relationships.append(
                                    ParsedRelationship(
                                        relationship_type="inherits",
                                        target_name=clean_base,
                                        source_name=class_name,
                                        line_number=start_l,
                                    )
                                )

                result.symbols.append(
                    ParsedSymbol(
                        name=class_name,
                        kind="class",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=self.get_text(node, code_bytes).split("{")[0].strip(),
                        parent_name=current_class,
                    )
                )

                for child in node.children:
                    traverse_cpp(child, current_class=class_name, current_func=current_func)
                return

            # 2. Namespaces
            elif node_type == "namespace_definition":
                name_node = node.child_by_field_name("name")
                ns_name = self.get_text(name_node, code_bytes) if name_node else ""
                for child in node.children:
                    traverse_cpp(child, current_class=f"{current_class}::{ns_name}" if current_class and ns_name else (ns_name or current_class), current_func=current_func)
                return

            # 3. Includes
            elif node_type == "preproc_include":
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
                            source_name=current_class,
                            line_number=start_l,
                        )
                    )

            # 4. Functions & Methods
            elif node_type in ("function_definition", "template_declaration"):
                decl_node = node
                if node_type == "template_declaration":
                    # find inner function_definition
                    for child in node.children:
                        if child.type == "function_definition":
                            decl_node = child
                            break

                if decl_node.type == "function_definition":
                    type_node = decl_node.child_by_field_name("type")
                    fdecl_node = decl_node.child_by_field_name("declarator")
                    return_type = self.get_text(type_node, code_bytes) if type_node else None
                    func_name = "anonymous"
                    params = []

                    if fdecl_node:
                        if fdecl_node.type == "function_declarator":
                            name_sub = fdecl_node.child_by_field_name("declarator")
                            func_name = self.get_text(name_sub, code_bytes) if name_sub else self.get_text(fdecl_node, code_bytes)
                            params_node = fdecl_node.child_by_field_name("parameters")
                            params = self._extract_parameters(params_node, code_bytes)
                        else:
                            func_name = self.get_text(fdecl_node, code_bytes).split("(")[0].strip()

                    start_l, end_l, start_c, end_c = self.get_node_range(decl_node)
                    kind = "method" if current_class else "function"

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
                            signature=self.get_text(decl_node, code_bytes).split("{")[0].strip(),
                            parent_name=current_class,
                        )
                    )

                    if current_class:
                        result.relationships.append(
                            ParsedRelationship(
                                relationship_type="defines",
                                target_name=f"{current_class}::{func_name}",
                                source_name=current_class,
                                line_number=start_l,
                            )
                        )

                    for child in decl_node.children:
                        traverse_cpp(child, current_class=current_class, current_func=func_name)
                    return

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
                traverse_cpp(child, current_class=current_class, current_func=current_func)

        traverse_cpp(root_node)
