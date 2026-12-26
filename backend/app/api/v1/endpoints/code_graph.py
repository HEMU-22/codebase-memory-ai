import os
from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session
from backend.app.db.session import get_db, get_session_local
from backend.app.models.entities import File, CodeSymbol, CodeRelationship, Project
from backend.app.models.schemas.common import APIResponse
from backend.app.models.schemas.code_graph import (
    CodeGraphResponse,
    GraphNode,
    GraphEdge,
    GraphNodePosition,
)

router = APIRouter()


@router.get(
    "/{project_id}",
    response_model=APIResponse[CodeGraphResponse],
    summary="Get Codebase Dependency Graph",
    description="Returns dynamic nodes and edges representing file structures, function calls, class hierarchies, and dependencies.",
)
async def get_code_graph(project_id: str, db: Session = Depends(get_db)) -> APIResponse[CodeGraphResponse]:
    close_db = False
    if db is None or not isinstance(db, Session):
        db = get_session_local()()
        close_db = True

    try:
        # Query real project files and symbols
        files = db.query(File).filter(File.project_id == project_id).all()
        symbols = db.query(CodeSymbol).filter(CodeSymbol.project_id == project_id).all()
        relationships = db.query(CodeRelationship).filter(CodeRelationship.project_id == project_id).all()

        nodes: list[GraphNode] = []
        edges: list[GraphEdge] = []

        # Project Root node
        proj = db.query(Project).filter(Project.id == project_id).first()
        proj_name = proj.name if proj else f"Project {project_id[:8]}"

        root_node = GraphNode(
            id=f"root_{project_id}",
            type="module",
            data={"label": proj_name, "isRoot": True},
            position=GraphNodePosition(x=300.0, y=20.0),
        )
        nodes.append(root_node)

        # If project has files, construct real dynamic topology
        if files:
            x_step = 600.0 / max(1, len(files))
            for idx, f in enumerate(files):
                file_node_id = f.id
                f_x = 50.0 + idx * x_step
                f_y = 120.0
                nodes.append(
                    GraphNode(
                        id=file_node_id,
                        type="file",
                        data={
                            "label": f.filename or os.path.basename(f.path),
                            "path": f.path,
                            "filename": f.filename or os.path.basename(f.path),
                            "language": f.language or "text",
                            "size_bytes": f.size_bytes,
                        },
                        position=GraphNodePosition(x=f_x, y=f_y),
                    )
                )
                # Edge from root to file
                edges.append(
                    GraphEdge(
                        id=f"e_root_{file_node_id}",
                        source=root_node.id,
                        target=file_node_id,
                        label="contains",
                    )
                )

            # Add symbol nodes
            for s_idx, sym in enumerate(symbols[:24]):
                sym_node_id = sym.id
                s_x = 50.0 + (s_idx % 4) * 160.0
                s_y = 240.0 + (s_idx // 4) * 80.0
                nodes.append(
                    GraphNode(
                        id=sym_node_id,
                        type=sym.kind or "function",
                        data={
                            "label": sym.name,
                            "kind": sym.kind,
                            "start_line": sym.start_line,
                            "end_line": sym.end_line,
                            "signature": sym.signature,
                        },
                        position=GraphNodePosition(x=s_x, y=s_y),
                    )
                )
                # Edge from file to symbol
                if sym.file_id:
                    edges.append(
                        GraphEdge(
                            id=f"e_f_{sym.file_id}_{sym_node_id}",
                            source=sym.file_id,
                            target=sym_node_id,
                            label="defines",
                        )
                    )

            # Map symbol names to node IDs for resolving call/import relationships
            symbol_name_to_id = {sym.name: sym.id for sym in symbols[:32]}
            valid_node_ids = {n.id for n in nodes}

            # Add relationship edges (only referencing valid node IDs)
            seen_edges = set()
            for r_idx, rel in enumerate(relationships[:60]):
                src_id = rel.source_symbol_id if (rel.source_symbol_id in valid_node_ids) else rel.file_id
                tgt_id = None
                if rel.target_symbol_id and rel.target_symbol_id in valid_node_ids:
                    tgt_id = rel.target_symbol_id
                elif rel.target_name and rel.target_name in symbol_name_to_id:
                    tgt_id = symbol_name_to_id[rel.target_name]

                if src_id in valid_node_ids and tgt_id and tgt_id in valid_node_ids and src_id != tgt_id:
                    edge_key = (src_id, tgt_id, rel.relationship_type)
                    if edge_key not in seen_edges:
                        seen_edges.add(edge_key)
                        edges.append(
                            GraphEdge(
                                id=f"rel_{r_idx}_{rel.id}",
                                source=src_id,
                                target=tgt_id,
                                label=rel.relationship_type or "calls",
                            )
                        )

        graph_response = CodeGraphResponse(
            project_id=project_id,
            nodes=nodes,
            edges=edges,
            total_nodes=len(nodes),
            total_edges=len(edges),
            status="active_ast_topology",
            is_placeholder=False if files else True,
        )

        return APIResponse(
            success=True,
            message=f"Retrieved active AST graph with {len(nodes)} nodes and {len(edges)} edges.",
            data=graph_response,
        )
    finally:
        if close_db:
            db.close()
