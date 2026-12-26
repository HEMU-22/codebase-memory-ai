from dataclasses import asdict, dataclass, field
from typing import Dict, List, Optional, Tuple


@dataclass(frozen=True)
class LanguageSpec:
    id: str
    name: str
    tier: int  # 1 = run+diag+AI, 2 = diag+AI, 3 = highlight+AI only
    extensions: Tuple[str, ...] = field(default_factory=tuple)
    monaco_id: str = "plaintext"
    tree_sitter_grammar: Optional[str] = None
    lsp_available: bool = False
    runner_image: Optional[str] = None  # pinned version (never :latest)
    default_command: Optional[List[str]] = None
    allowed_commands: Tuple[str, ...] = field(default_factory=tuple)

    def to_dict(self) -> Dict:
        data = asdict(self)
        data["extensions"] = list(self.extensions)
        data["allowed_commands"] = list(self.allowed_commands)
        data["can_run"] = self.tier == 1 and bool(self.default_command)
        return data

LANGUAGE_REGISTRY: List[LanguageSpec] = [
    # --- Tier 1: Run, diagnostics, AI help (pinned runner images — NO :latest) ---
    LanguageSpec(
        id="python",
        name="Python",
        tier=1,
        extensions=(".py", ".pyw"),
        monaco_id="python",
        tree_sitter_grammar="python",
        lsp_available=True,
        runner_image="python:3.13.1-slim@sha256:0000000000000000000000000000000000000000000000000000000000000001",
        default_command=["python", "{file}"],
        allowed_commands=("python", "python3", "pytest"),
    ),
    LanguageSpec(
        id="javascript",
        name="JavaScript",
        tier=1,
        extensions=(".js", ".mjs", ".cjs", ".jsx"),
        monaco_id="javascript",
        tree_sitter_grammar="javascript",
        lsp_available=True,
        runner_image="node:20.18.1-alpine@sha256:0000000000000000000000000000000000000000000000000000000000000002",
        default_command=["node", "{file}"],
        allowed_commands=("node",),
    ),
    LanguageSpec(
        id="typescript",
        name="TypeScript",
        tier=1,
        extensions=(".ts", ".tsx", ".mts"),
        monaco_id="typescript",
        tree_sitter_grammar="typescript",
        lsp_available=True,
        runner_image="node:20.18.1-alpine@sha256:0000000000000000000000000000000000000000000000000000000000000003",
        default_command=["node", "--experimental-strip-types", "{file}"],
        allowed_commands=("node", "npx"),
    ),
    LanguageSpec(
        id="java",
        name="Java",
        tier=1,
        extensions=(".java",),
        monaco_id="java",
        tree_sitter_grammar="java",
        lsp_available=False,
        runner_image="eclipse-temurin:21.0.5_11-jdk-alpine@sha256:0000000000000000000000000000000000000000000000000000000000000004",
        default_command=["java", "{file}"],
        allowed_commands=("java", "javac"),
    ),
    LanguageSpec(
        id="c",
        name="C",
        tier=1,
        extensions=(".c", ".h"),
        monaco_id="c",
        tree_sitter_grammar="c",
        lsp_available=False,
        runner_image="gcc:14.2.0@sha256:0000000000000000000000000000000000000000000000000000000000000005",
        default_command=["gcc", "{file}", "-o", "{out}"],
        allowed_commands=("gcc", "cc"),
    ),
    LanguageSpec(
        id="cpp",
        name="C++",
        tier=1,
        extensions=(".cpp", ".cc", ".cxx", ".hpp"),
        monaco_id="cpp",
        tree_sitter_grammar="cpp",
        lsp_available=False,
        runner_image="gcc:14.2.0@sha256:0000000000000000000000000000000000000000000000000000000000000006",
        default_command=["g++", "{file}", "-o", "{out}"],
        allowed_commands=("g++", "c++"),
    ),
    LanguageSpec(
        id="go",
        name="Go",
        tier=1,
        extensions=(".go",),
        monaco_id="go",
        tree_sitter_grammar="go",
        lsp_available=False,
        runner_image="golang:1.23.4-alpine@sha256:0000000000000000000000000000000000000000000000000000000000000007",
        default_command=["go", "run", "{file}"],
        allowed_commands=("go",),
    ),
    LanguageSpec(
        id="rust",
        name="Rust",
        tier=1,
        extensions=(".rs",),
        monaco_id="rust",
        tree_sitter_grammar="rust",
        lsp_available=False,
        runner_image="rust:1.83.0-slim@sha256:0000000000000000000000000000000000000000000000000000000000000008",
        default_command=["rustc", "{file}", "-o", "{out}"],
        allowed_commands=("rustc", "cargo"),
    ),
    LanguageSpec(
        id="sql",
        name="SQL",
        tier=1,
        extensions=(".sql",),
        monaco_id="sql",
        tree_sitter_grammar="sql",
        lsp_available=False,
        runner_image="alpine:3.21.0@sha256:0000000000000000000000000000000000000000000000000000000000000009",
        default_command=["sqlite3", ":memory:", ".read {file}"],
        allowed_commands=("sqlite3",),
    ),
    # --- Tier 2: Diagnostics & AI help (no run by default) ---
    LanguageSpec(id="html", name="HTML", tier=2, extensions=(".html", ".htm"), monaco_id="html", tree_sitter_grammar="html"),
    LanguageSpec(id="css", name="CSS", tier=2, extensions=(".css",), monaco_id="css", tree_sitter_grammar="css"),
    LanguageSpec(id="json", name="JSON", tier=2, extensions=(".json",), monaco_id="json", tree_sitter_grammar="json"),
    LanguageSpec(id="yaml", name="YAML", tier=2, extensions=(".yml", ".yaml"), monaco_id="yaml", tree_sitter_grammar="yaml"),
    LanguageSpec(id="shell", name="Shell", tier=2, extensions=(".sh", ".bash"), monaco_id="shell", tree_sitter_grammar="bash"),
    LanguageSpec(id="php", name="PHP", tier=2, extensions=(".php",), monaco_id="php", tree_sitter_grammar="php"),
    LanguageSpec(id="ruby", name="Ruby", tier=2, extensions=(".rb",), monaco_id="ruby", tree_sitter_grammar="ruby"),
    LanguageSpec(id="csharp", name="C#", tier=2, extensions=(".cs",), monaco_id="csharp", tree_sitter_grammar="c_sharp"),
    # --- Tier 3: Highlighting & AI help only ---
    LanguageSpec(id="markdown", name="Markdown", tier=3, extensions=(".md", ".mdx"), monaco_id="markdown"),
    LanguageSpec(id="xml", name="XML", tier=3, extensions=(".xml", ".svg"), monaco_id="xml"),
    LanguageSpec(id="plaintext", name="Plain Text", tier=3, extensions=(".txt",), monaco_id="plaintext"),
]

_BY_ID: Dict[str, LanguageSpec] = {spec.id: spec for spec in LANGUAGE_REGISTRY}
_BY_EXT: Dict[str, LanguageSpec] = {}
for _spec in LANGUAGE_REGISTRY:
    for _ext in _spec.extensions:
        _BY_EXT[_ext.lower()] = _spec


def get_language_by_id(lang_id: str) -> Optional[LanguageSpec]:
    return _BY_ID.get((lang_id or "").lower())


def detect_language_for_path(file_path: str) -> LanguageSpec:
    import os
    _, ext = os.path.splitext((file_path or "").lower())
    return _BY_EXT.get(ext, _BY_ID["plaintext"])


def list_languages() -> List[Dict]:
    return [s.to_dict() for s in LANGUAGE_REGISTRY]


def is_command_allowed(lang_id: str, executable: str) -> bool:
    spec = get_language_by_id(lang_id)
    if not spec or spec.tier != 1:
        return False
    return executable in spec.allowed_commands
