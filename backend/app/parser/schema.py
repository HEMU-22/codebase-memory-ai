from dataclasses import dataclass, field
from typing import List, Optional, Dict, Any


@dataclass
class ParsedParameter:
    name: str
    type_annotation: Optional[str] = None
    default_value: Optional[str] = None


@dataclass
class ParsedSymbol:
    name: str
    kind: str  # function, method, class, interface, import, export, variable, table, view
    start_line: int
    end_line: int
    start_col: int = 0
    end_col: int = 0
    return_type: Optional[str] = None
    parameters: List[Dict[str, Any]] = field(default_factory=list)
    signature: Optional[str] = None
    docstring: Optional[str] = None
    parent_name: Optional[str] = None


@dataclass
class ParsedRelationship:
    relationship_type: str  # calls, defines, imports, inherits, references
    target_name: str
    source_name: Optional[str] = None
    line_number: Optional[int] = None
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class ParsedFileResult:
    file_path: str
    language: str
    line_count: int = 0
    symbols: List[ParsedSymbol] = field(default_factory=list)
    relationships: List[ParsedRelationship] = field(default_factory=list)
    has_errors: bool = False
    error_message: Optional[str] = None
