from typing import Optional
from tree_sitter import Language, Node
import tree_sitter_sql
from backend.app.parser.languages.base import BaseLanguageParser
from backend.app.parser.schema import ParsedFileResult, ParsedSymbol, ParsedRelationship


class SqlParser(BaseLanguageParser):
    def __init__(self):
        super().__init__(Language(tree_sitter_sql.language()), "sql")

    def _extract_symbols_and_relations(
        self, root_node: Node, code_bytes: bytes, result: ParsedFileResult
    ) -> None:
        def traverse_sql(node: Node):
            node_type = node.type
            start_l, end_l, start_c, end_c = self.get_node_range(node)

            # 1. Tables (CREATE TABLE)
            if "table" in node_type and "create" in node_type:
                # find table name identifier
                table_name = "unknown_table"
                for child in node.children:
                    if child.type in ("identifier", "object_reference", "table_reference"):
                        table_name = self.get_text(child, code_bytes)
                        break

                raw = self.get_text(node, code_bytes).split("(")[0].strip()
                result.symbols.append(
                    ParsedSymbol(
                        name=table_name,
                        kind="table",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=raw,
                    )
                )

                # Find references (foreign keys)
                def find_references(n: Node):
                    if n.type == "references_specification" or "reference" in n.type:
                        ref_text = self.get_text(n, code_bytes)
                        for token in ref_text.split():
                            if token.lower() not in ("references", "foreign", "key", "(", ")", ","):
                                target_table = token.split("(")[0].strip()
                                if target_table:
                                    result.relationships.append(
                                        ParsedRelationship(
                                            relationship_type="references",
                                            target_name=target_table,
                                            source_name=table_name,
                                            line_number=start_l,
                                        )
                                    )
                                break
                    for c in n.children:
                        find_references(c)

                find_references(node)

            # 2. Views (CREATE VIEW)
            elif "view" in node_type and "create" in node_type:
                view_name = "unknown_view"
                for child in node.children:
                    if child.type in ("identifier", "object_reference"):
                        view_name = self.get_text(child, code_bytes)
                        break

                result.symbols.append(
                    ParsedSymbol(
                        name=view_name,
                        kind="view",
                        start_line=start_l,
                        end_line=end_l,
                        start_col=start_c,
                        end_col=end_c,
                        signature=f"CREATE VIEW {view_name}",
                    )
                )

            # 3. Functions / Procedures
            elif "function" in node_type or "procedure" in node_type:
                if "create" in node_type:
                    fn_name = "unknown_func"
                    for child in node.children:
                        if child.type in ("identifier", "object_reference"):
                            fn_name = self.get_text(child, code_bytes)
                            break
                    result.symbols.append(
                        ParsedSymbol(
                            name=fn_name,
                            kind="function",
                            start_line=start_l,
                            end_line=end_l,
                            start_col=start_c,
                            end_col=end_c,
                            signature=self.get_text(node, code_bytes).split("(")[0].strip(),
                        )
                    )

            for child in node.children:
                traverse_sql(child)

        traverse_sql(root_node)
