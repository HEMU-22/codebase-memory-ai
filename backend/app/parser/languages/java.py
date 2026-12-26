from typing import Optional, List, Dict, Any
from tree_sitter import Language, Node
import tree_sitter_java
from backend.app.parser.languages.base import BaseLanguageParser
from backend.app.parser.schema import ParsedFileResult, ParsedSymbol, ParsedRelationship


class JavaParser(BaseLanguageParser):
    def __init__(self):
        super().__init__(Language(tree_sitter_java.language()), "java")

    def _extract_parameters(self, params_node: Optional[Node], code_bytes: bytes) -> List[Dict[str, Any]]:
        params = []
        if not params_node:
            return params
        for child in params_node.children:
            if child.type == "formal_parameter":
                name_node = child.child_by_field_name("name")
                type_node = child.child_by_field_name("type")
                name = self.get_text(name_node, code_bytes) if name_node else ""
                p_type = self.get_text(type_node, code_bytes) if type_node else None
                if name:
                    params.append({"name": name, "type": p_type, "default": None})
        return params

    def _extract_symbols_and_relations(
        self, root_node: Node, code_bytes: bytes, result: ParsedFileResult
    ) -> None:
        def traverse(node: Node, current_class: Optional[str] = None, current_func: Optional[str] = None):
            node_type = node.type

            # 1. Imports
            if node_type == "import_declaration":
                text = self.get_text(node, code_bytes).replace("import", "").replace(";", "").strip()
                start_l, end_l, start_c, end_c = self.get_node_range(node)
                result.symbols.append(
                    ParsedSymbol(
                        name=text,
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
                        target_name=text,
                        source_name=current_class,
                        line_number=start_l,
                    )
                )

            # 2. Classes & Interfaces
            elif node_type in ("class_declaration", "interface_declaration", "record_declaration", "enum_declaration"):
                name_node = node.child_by_field_name("name")
                class_name = self.get_text(name_node, code_bytes) if name_node else "AnonymousClass"
                start_l, end_l, start_c, end_c = self.get_node_range(node)

                # Superclass (extends)
                superclass = node.child_by_field_name("superclass")
                if superclass:
                    super_name = self.get_text(superclass, code_bytes).replace("extends", "").strip()
                    result.relationships.append(
                        ParsedRelationship(
                            relationship_type="inherits",
                            target_name=super_name,
                            source_name=class_name,
                            line_number=start_l,
                        )
                    )

                # Interfaces (implements)
                interfaces = node.child_by_field_name("interfaces")
                if interfaces:
                    intf_text = self.get_text(interfaces, code_bytes).replace("implements", "").strip()
                    for intf in intf_text.split(","):
                        cleaned = intf.strip()
                        if cleaned:
                            result.relationships.append(
                                ParsedRelationship(
                                    relationship_type="inherits",
                                    target_name=cleaned,
                                    source_name=class_name,
                                    line_number=start_l,
                                )
                            )

                kind = "interface" if node_type == "interface_declaration" else "class"
                result.symbols.append(
                    ParsedSymbol(
                        name=class_name,
                        kind=kind,
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=self.get_text(node, code_bytes).split("{")[0].strip(),
                        parent_name=current_class,
                    )
                )

                for child in node.children:
                    traverse(child, current_class=class_name, current_func=current_func)
                return

            # 3. Methods & Constructors
            elif node_type in ("method_declaration", "constructor_declaration"):
                name_node = node.child_by_field_name("name")
                func_name = self.get_text(name_node, code_bytes) if name_node else "anonymous"
                start_l, end_l, start_c, end_c = self.get_node_range(node)

                type_node = node.child_by_field_name("type")
                return_type = self.get_text(type_node, code_bytes) if type_node else None

                params_node = node.child_by_field_name("parameters")
                params = self._extract_parameters(params_node, code_bytes)

                result.symbols.append(
                    ParsedSymbol(
                        name=func_name,
                        kind="method",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        return_type=return_type,
                        parameters=params,
                        signature=self.get_text(node, code_bytes).split("{")[0].strip(),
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

            # 4. Method Calls
            elif node_type == "method_invocation":
                name_node = node.child_by_field_name("name")
                if name_node:
                    called_name = self.get_text(name_node, code_bytes)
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
