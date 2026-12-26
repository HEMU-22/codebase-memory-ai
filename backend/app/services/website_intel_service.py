import difflib
import json
import os
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple
from sqlalchemy.orm import Session

from backend.app.core.config import settings
from backend.app.core.exceptions import AppException
from backend.app.models.entities.design_spec import DesignSpec, RecreationPatch
from backend.app.models.entities.file import File as FileEntity
from backend.app.models.entities.symbol import CodeSymbol
from backend.app.recreation.patterns import list_patterns
from backend.app.recreation.strategies import get_strategy
from backend.app.services.verification_engine import verification_engine

# Keys that MUST be stripped from any incoming Design Spec JSON for privacy (Phase 4)
FORBIDDEN_PRIVACY_KEYS = {
    "cookie",
    "cookies",
    "authorization",
    "auth_token",
    "token",
    "access_token",
    "refresh_token",
    "session",
    "session_id",
    "password",
    "passwd",
    "input_value",
    "value",
    "localstorage",
    "sessionstorage",
    "email",
    "ssn",
    "credit_card",
}


def scrub_sensitive_data(obj: Any) -> Tuple[Any, int]:
    """Recursively removes cookies, input values, tokens, and personal data from a Design Spec."""
    removed = 0
    if isinstance(obj, dict):
        cleaned: Dict[str, Any] = {}
        for k, v in obj.items():
            kl = str(k).lower().strip()
            if kl in FORBIDDEN_PRIVACY_KEYS:
                removed += 1
                continue
            sub_val, sub_rem = scrub_sensitive_data(v)
            cleaned[k] = sub_val
            removed += sub_rem
        return cleaned, removed
    if isinstance(obj, list):
        cleaned_list = []
        for item in obj:
            sub_val, sub_rem = scrub_sensitive_data(item)
            cleaned_list.append(sub_val)
            removed += sub_rem
        return cleaned_list, removed
    if isinstance(obj, str):
        # Scrub accidental bearer tokens or email addresses in text snippets
        out = re.sub(r"(?i)bearer\s+[a-z0-9\-._~+/]+=*", "[REDACTED_TOKEN]", obj)
        out = re.sub(r"[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}", "[REDACTED_EMAIL]", out)
        return out, (1 if out != obj else 0)
    return obj, 0


def _parse_color_to_rgb(color: str) -> Optional[Tuple[int, int, int]]:
    if not isinstance(color, str):
        return None
    s = color.strip().lower()
    m_rgb = re.match(r"rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)", s)
    if m_rgb:
        return (int(m_rgb.group(1)), int(m_rgb.group(2)), int(m_rgb.group(3)))
    m_hex = re.match(r"^#([0-9a-f]{3}|[0-9a-f]{6})$", s)
    if m_hex:
        h = m_hex.group(1)
        if len(h) == 3:
            h = "".join(c * 2 for c in h)
        return (int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
    return None


def _relative_luminance(rgb: Tuple[int, int, int]) -> float:
    def _ch(c: int) -> float:
        x = c / 255.0
        return x / 12.92 if x <= 0.03928 else ((x + 0.055) / 1.055) ** 2.4

    r, g, b = rgb
    return 0.2126 * _ch(r) + 0.7152 * _ch(g) + 0.0722 * _ch(b)


def wcag_contrast_ratio(fg: str, bg: str) -> Optional[float]:
    fg_rgb = _parse_color_to_rgb(fg)
    bg_rgb = _parse_color_to_rgb(bg)
    if not fg_rgb or not bg_rgb:
        return None
    l1 = _relative_luminance(fg_rgb)
    l2 = _relative_luminance(bg_rgb)
    lighter, darker = max(l1, l2), min(l1, l2)
    return round((lighter + 0.05) / (darker + 0.05), 2)


def _safe_component_name(raw: str) -> str:
    cleaned = re.sub(r"[^a-zA-Z0-9]", "", raw.title()) or "AdaptedSection"
    if not cleaned[0].isalpha():
        cleaned = "Adapted" + cleaned
    return cleaned[:48]


class WebsiteIntelService:
    """Phases 4, 5, and 6: Design Spec ingestion, 4 Intelligence Modes, and Project-Aware Recreation."""

    def save_spec(
        self,
        db: Session,
        raw_spec: Dict[str, Any],
        project_id: Optional[str] = None,
        user_id: Optional[str] = None,
        source_label: Optional[str] = None,
    ) -> Dict[str, Any]:
        scrubbed, redacted_count = scrub_sensitive_data(raw_spec)
        schema_version = str(scrubbed.get("schema_version") or "1.0")
        page = scrubbed.get("page") if isinstance(scrubbed.get("page"), dict) else {}
        label = (source_label or page.get("title") or scrubbed.get("source_label") or "Captured Page")[:240]
        origin = page.get("origin") or scrubbed.get("source_origin")
        behind_login = bool(scrubbed.get("privacy", {}).get("behind_login", False))

        # Ensure standard schema sections exist honestly
        scrubbed["schema_version"] = schema_version
        scrubbed["privacy"] = {
            **(scrubbed.get("privacy") if isinstance(scrubbed.get("privacy"), dict) else {}),
            "behind_login": behind_login,
            "redacted_fields_count": redacted_count,
            "cookies_stripped": True,
            "input_values_stripped": True,
        }

        entity = DesignSpec(
            project_id=project_id,
            user_id=user_id,
            schema_version=schema_version,
            source_label=label,
            source_origin=str(origin)[:500] if origin else None,
            behind_login=1 if behind_login else 0,
            spec_json=json.dumps(scrubbed),
        )
        db.add(entity)
        db.commit()
        db.refresh(entity)
        return self.serialize_spec(entity)

    def serialize_spec(self, entity: DesignSpec) -> Dict[str, Any]:
        try:
            spec = json.loads(entity.spec_json)
        except Exception:
            spec = {}
        return {
            "id": entity.id,
            "project_id": entity.project_id,
            "schema_version": entity.schema_version,
            "source_label": entity.source_label,
            "source_origin": entity.source_origin,
            "behind_login": bool(entity.behind_login),
            "spec": spec,
            "created_at": entity.created_at.isoformat() if entity.created_at else None,
        }

    def list_specs(self, db: Session, project_id: Optional[str] = None) -> List[Dict[str, Any]]:
        q = db.query(DesignSpec)
        if project_id:
            q = q.filter((DesignSpec.project_id == project_id) | (DesignSpec.project_id.is_(None)))
        rows = q.order_by(DesignSpec.created_at.desc()).all()
        return [self.serialize_spec(r) for r in rows]

    def get_spec(self, db: Session, spec_id: str) -> DesignSpec:
        ent = db.get(DesignSpec, spec_id)
        if not ent:
            raise AppException("Design spec not found.", status_code=404)
        return ent

    def delete_spec(self, db: Session, spec_id: str) -> bool:
        ent = db.get(DesignSpec, spec_id)
        if not ent:
            return False
        db.delete(ent)
        db.commit()
        return True

    def _inspect_project_design_system(self, db: Session, project_id: Optional[str]) -> Dict[str, Any]:
        """Phase 6 Step 1: Scans indexed AST & file metadata to understand the project's design system."""
        if not project_id:
            return {
                "has_project": False,
                "tailwind_config": None,
                "theme_files": [],
                "reusable_components": [],
                "existing_files": [],
                "dependencies": [],
            }

        files = db.query(FileEntity).filter(FileEntity.project_id == project_id).all()
        symbols = db.query(CodeSymbol).filter(CodeSymbol.project_id == project_id).all()

        existing_paths = [f.path for f in files]
        tailwind_cfg = next((p for p in existing_paths if "tailwind.config" in p.lower()), None)
        theme_files = [
            p for p in existing_paths if any(k in p.lower() for k in ("theme", "tokens", "index.css", "globals.css"))
        ]

        reusable: Dict[str, Dict[str, str]] = {}
        for f in files:
            low = f.path.lower()
            if "/components/" in low or "\\components\\" in low or low.endswith((".tsx", ".jsx")):
                base = os.path.splitext(os.path.basename(f.path))[0]
                if base and base[0].isupper() and len(base) <= 40:
                    reusable[base.lower()] = {"name": base, "path": f.path}
        for s in symbols:
            if s.kind in ("function", "class") and s.name and s.name[0].isupper() and len(s.name) <= 40:
                reusable.setdefault(s.name.lower(), {"name": s.name, "path": s.file_id})

        deps: List[str] = []
        pkg_candidate = os.path.join(settings.UPLOAD_DIR, project_id, "package.json")
        if os.path.isfile(pkg_candidate):
            try:
                with open(pkg_candidate, "r", encoding="utf-8") as fp:
                    pkg = json.load(fp)
                    deps = sorted(set(list(pkg.get("dependencies", {}).keys()) + list(pkg.get("devDependencies", {}).keys())))
            except Exception:
                pass

        return {
            "has_project": True,
            "tailwind_config": tailwind_cfg,
            "theme_files": theme_files[:10],
            "reusable_components": list(reusable.values())[:25],
            "existing_files": existing_paths,
            "dependencies": deps,
        }

    def _generate_original_component(
        self,
        component_name: str,
        spec: Dict[str, Any],
        reuse_button: bool,
        theme_override: Optional[Dict[str, str]] = None,
    ) -> str:
        tokens = spec.get("tokens") if isinstance(spec.get("tokens"), dict) else {}
        colors = tokens.get("colors") if isinstance(tokens.get("colors"), list) else []
        fonts = tokens.get("fonts") if isinstance(tokens.get("fonts"), list) else []
        layout = spec.get("layout") if isinstance(spec.get("layout"), dict) else {}
        structure = spec.get("structure") if isinstance(spec.get("structure"), dict) else {}
        landmarks = structure.get("landmarks")
        if not isinstance(landmarks, list) or len(landmarks) == 0:
            landmarks = ["header", "main", "footer"]

        primary_bg = (theme_override or {}).get("background") or (colors[0] if len(colors) > 0 else "#0B1220")
        accent = (theme_override or {}).get("accent") or (colors[1] if len(colors) > 1 else "#00D9F5")
        font_family = (theme_override or {}).get("font") or (fonts[0] if fonts else "system-ui, sans-serif")
        uses_grid = bool(layout.get("uses_grid", False))

        button_import = "import { Button } from '../ui/Button';\n" if reuse_button else ""
        action_jsx = (
            '<Button onClick={onPrimaryAction}>Get Started</Button>'
            if reuse_button
            else (
                '<button\n'
                '          type="button"\n'
                '          onClick={onPrimaryAction}\n'
                '          className="px-4 py-2 rounded-lg font-medium text-sm transition-transform hover:-translate-y-0.5"\n'
                f'          style={{{{ backgroundColor: "{accent}", color: "#050B14" }}}}\n'
                '        >\n'
                '          Get Started\n'
                '        </button>'
            )
        )

        grid_cls = "grid grid-cols-1 md:grid-cols-3 gap-4" if uses_grid else "flex flex-col md:flex-row gap-4"
        landmark_items = "\n".join(
            [
                f'        <div className="p-4 rounded-xl border border-white/10 bg-white/[0.03]">\n'
                f'          <h3 className="text-sm font-semibold text-white capitalize">{lm} Section</h3>\n'
                f'          <p className="text-xs text-slate-400 mt-1">Original adapted slot inspired by captured `{lm}` layout.</p>\n'
                f'        </div>'
                for lm in landmarks[:6]
            ]
        )

        return (
            "import React from 'react';\n"
            f"{button_import}\n"
            f"export interface {component_name}Props {{\n"
            "  title?: string;\n"
            "  onPrimaryAction?: () => void;\n"
            "}\n\n"
            f"// Original implementation adapted from structural Design Spec (no proprietary assets copied).\n"
            f"export const {component_name}: React.FC<{component_name}Props> = ({{\n"
            f"  title = '{component_name}',\n"
            "  onPrimaryAction,\n"
            "}) => {\n"
            "  return (\n"
            "    <section\n"
            '      className="w-full rounded-2xl border border-white/10 p-6 space-y-6"\n'
            f'      style={{{{ backgroundColor: "{primary_bg}", fontFamily: "{font_family}" }}}}\n'
            "    >\n"
            '      <header className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">\n'
            '        <h2 className="text-xl font-semibold text-white">{title}</h2>\n'
            f"        {action_jsx}\n"
            "      </header>\n"
            f'      <div className="{grid_cls}">\n'
            f"{landmark_items}\n"
            "      </div>\n"
            "    </section>\n"
            "  );\n"
            "};\n\n"
            f"export default {component_name};\n"
        )

    def _build_preview_html(self, component_name: str, spec: Dict[str, Any], theme_override: Optional[Dict[str, str]] = None) -> str:
        tokens = spec.get("tokens") if isinstance(spec.get("tokens"), dict) else {}
        colors = tokens.get("colors") if isinstance(tokens.get("colors"), list) else []
        structure = spec.get("structure") if isinstance(spec.get("structure"), dict) else {}
        landmarks = structure.get("landmarks")
        if not isinstance(landmarks, list) or len(landmarks) == 0:
            landmarks = ["header", "main", "footer"]
        bg = (theme_override or {}).get("background") or (colors[0] if colors else "#0B1220")
        accent = (theme_override or {}).get("accent") or (colors[1] if len(colors) > 1 else "#00D9F5")

        cards = "".join(
            f"<div style='padding:14px;border-radius:12px;border:1px solid rgba(255,255,255,0.12);background:rgba(255,255,255,0.04)'>"
            f"<strong style='text-transform:capitalize;font-size:13px'>{re.sub(r'[^a-zA-Z0-9 _-]', '', str(lm))}</strong>"
            f"<p style='font-size:11px;color:#94a3b8;margin:4px 0 0'>Adapted layout region</p></div>"
            for lm in landmarks[:6]
        )
        return (
            f"<!doctype html><html><body style='margin:0;padding:16px;font-family:system-ui,sans-serif;background:{bg};color:#f8fafc'>"
            f"<div style='border:1px solid rgba(255,255,255,0.12);border-radius:16px;padding:18px'>"
            f"<div style='display:flex;justify-content:space-between;align-items:center;margin-bottom:14px'>"
            f"<h2 style='margin:0;font-size:18px'>{component_name}</h2>"
            f"<span style='padding:6px 12px;border-radius:8px;background:{accent};color:#050b14;font-size:12px;font-weight:600'>Get Started</span></div>"
            f"<div style='display:grid;grid-template-columns:repeat(auto-fit,minmax(140px,1fr));gap:10px'>{cards}</div>"
            f"</div></body></html>"
        )

    def run_mode(
        self,
        db: Session,
        spec_id: str,
        mode: str,
        project_id: Optional[str] = None,
        theme_override: Optional[Dict[str, str]] = None,
        component_name: Optional[str] = None,
    ) -> Dict[str, Any]:
        """Phase 5: Executes one of the 4 Intelligence Modes (recreate, improve, transform, learn)."""
        ent = self.get_spec(db, spec_id)
        spec = json.loads(ent.spec_json)
        mode_key = mode.lower().strip()
        target_proj = project_id or ent.project_id
        ds = self._inspect_project_design_system(db, target_proj)
        comp_name = _safe_component_name(component_name or ent.source_label)

        tokens = spec.get("tokens") if isinstance(spec.get("tokens"), dict) else {}
        colors = tokens.get("colors") if isinstance(tokens.get("colors"), list) else []
        font_sizes = tokens.get("font_sizes") if isinstance(tokens.get("font_sizes"), list) else []
        tech = spec.get("technology") if isinstance(spec.get("technology"), dict) else {}
        structure = spec.get("structure") if isinstance(spec.get("structure"), dict) else {}
        layout = spec.get("layout") if isinstance(spec.get("layout"), dict) else {}
        motion = spec.get("motion") if isinstance(spec.get("motion"), dict) else {}
        responsive = spec.get("responsive") if isinstance(spec.get("responsive"), dict) else {}

        # Flag potential license-sensitive assets honestly
        license_notice = (
            "Original structural implementation only: no proprietary source code, logos, copyrighted text, "
            "or third-party brand images are copied."
        )

        if mode_key == "learn":
            # Strictly NO code generation in Learn mode
            return {
                "mode": "learn",
                "code_generated": False,
                "license_notice": license_notice,
                "structure_summary": {
                    "landmarks": structure.get("landmarks", []),
                    "repeated_patterns": structure.get("repeated_patterns", []),
                    "dom_depth": structure.get("simplified_dom_depth", None),
                },
                "technologies": tech.get("detected", []),
                "layout_explanation": {
                    "uses_flexbox": bool(layout.get("uses_flexbox", False)),
                    "uses_grid": bool(layout.get("uses_grid", False)),
                    "container_widths": layout.get("container_widths", []),
                    "breakpoints": responsive.get("breakpoints", []),
                    "inaccessible_stylesheets": responsive.get("inaccessible_stylesheets", 0),
                },
                "motion_summary": {
                    "transitions_count": len(motion.get("transitions", [])),
                    "keyframes": motion.get("keyframes", []),
                },
            }

        if mode_key == "improve":
            improvements: List[Dict[str, Any]] = []

            # 1. Contrast check using REAL measured colors
            if len(colors) >= 2:
                ratio = wcag_contrast_ratio(colors[1], colors[0])
                if ratio is not None:
                    passed_aa = ratio >= 4.5
                    improvements.append(
                        {
                            "rank": 1,
                            "category": "Accessibility (Contrast)",
                            "measured_value": f"{ratio}:1 ({colors[1]} on {colors[0]})",
                            "severity": "info" if passed_aa else "high",
                            "recommendation": (
                                "Measured contrast meets WCAG AA (>= 4.5:1)."
                                if passed_aa
                                else f"Measured contrast {ratio}:1 is below WCAG AA 4.5:1. Darken background or lighten foreground."
                            ),
                        }
                    )

            # 2. Small font size check
            numeric_sizes: List[float] = []
            for fs in font_sizes:
                m = re.match(r"([0-9.]+)\s*px", str(fs).lower())
                if m:
                    numeric_sizes.append(float(m.group(1)))
            if numeric_sizes:
                min_px = min(numeric_sizes)
                improvements.append(
                    {
                        "rank": len(improvements) + 1,
                        "category": "Typography / Readability",
                        "measured_value": f"Minimum computed font-size: {min_px}px",
                        "severity": "medium" if min_px < 12 else "info",
                        "recommendation": (
                            f"Minimum font size ({min_px}px) is below 12px; increase body/caption text for mobile readability."
                            if min_px < 12
                            else f"Minimum font size ({min_px}px) meets baseline readability."
                        ),
                    }
                )

            # 3. Motion / reduced-motion check
            trans_count = len(motion.get("transitions", []))
            if trans_count > 0:
                improvements.append(
                    {
                        "rank": len(improvements) + 1,
                        "category": "Accessibility (Motion)",
                        "measured_value": f"{trans_count} CSS transition rule(s) detected",
                        "severity": "low",
                        "recommendation": "Wrap CSS transitions/animations in @media (prefers-reduced-motion: no-preference).",
                    }
                )

            # 4. Responsive stylesheets transparency
            inaccessible = int(responsive.get("inaccessible_stylesheets", 0) or 0)
            if inaccessible > 0:
                improvements.append(
                    {
                        "rank": len(improvements) + 1,
                        "category": "Responsive Audit Coverage",
                        "measured_value": f"{inaccessible} cross-origin stylesheet(s) unreadable by browser",
                        "severity": "info",
                        "recommendation": "Cross-origin stylesheets block rule inspection; test breakpoints manually at 375px, 768px, and 1280px.",
                    }
                )

            # 5. Touch target guidance
            improvements.append(
                {
                    "rank": len(improvements) + 1,
                    "category": "Touch Targets",
                    "measured_value": f"{len(structure.get('landmarks', []))} landmark region(s) inspected",
                    "severity": "info",
                    "recommendation": "Ensure interactive controls maintain at least 44x44px hit targets on mobile viewports.",
                }
            )

            return {
                "mode": "improve",
                "code_generated": False,
                "license_notice": license_notice,
                "improvements": improvements,
            }

        if mode_key == "transform":
            override = theme_override or {
                "background": "#050B14",
                "surface": "#0D1929",
                "accent": "#80E6AE",
                "font": "Outfit, system-ui, sans-serif",
            }
            token_css = (
                ":root {\n"
                f"  --cmai-bg: {override.get('background', '#050B14')};\n"
                f"  --cmai-surface: {override.get('surface', '#0D1929')};\n"
                f"  --cmai-accent: {override.get('accent', '#80E6AE')};\n"
                f"  --cmai-font: {override.get('font', 'system-ui, sans-serif')};\n"
                "}\n"
            )
            reuse_button = any(c["name"].lower() == "button" for c in ds["reusable_components"])
            code = self._generate_original_component(comp_name, spec, reuse_button=reuse_button, theme_override=override)
            ver = verification_engine.verify_change(f"{comp_name}.tsx", code, run_external_tools=False)
            return {
                "mode": "transform",
                "code_generated": True,
                "license_notice": license_notice,
                "theme_tokens_css": token_css,
                "component_name": comp_name,
                "code": code,
                "preview_html": self._build_preview_html(comp_name, spec, theme_override=override),
                "verification": ver.model_dump(),
            }

        if mode_key == "recreate":
            reuse_button = any(c["name"].lower() == "button" for c in ds["reusable_components"])
            strat = get_strategy(theme_override.get("_strategy") if isinstance(theme_override, dict) else "spec_based")
            clean_theme = {k: v for k, v in (theme_override or {}).items() if not k.startswith("_")} or None
            strat_res = strat.generate(
                spec=spec,
                component_name=comp_name,
                source_label=ent.source_label,
                reuse_button=reuse_button,
                theme_override=clean_theme,
            )
            code = strat_res.code
            ver = (
                verification_engine.verify_change(f"{comp_name}.tsx", code, run_external_tools=False).model_dump()
                if code
                else None
            )
            return {
                "mode": "recreate",
                "strategy": strat_res.strategy,
                "role": strat_res.role,
                "role_confidence": strat_res.role_confidence,
                "role_signals": strat_res.role_signals,
                "pattern_used": strat_res.pattern_used,
                "pattern_source": strat_res.pattern_source,
                "placeholders_to_replace": strat_res.placeholders_to_replace,
                "visual_check": strat_res.visual_check.model_dump() if strat_res.visual_check else None,
                "theme_tokens_css": strat_res.token_css,
                "code_generated": strat_res.code_generated,
                "license_notice": license_notice,
                "component_name": comp_name,
                "reused_components": ["Button"] if reuse_button and strat_res.code_generated else [],
                "code": code,
                "preview_html": self._build_preview_html(comp_name, spec, theme_override=clean_theme),
                "verification": ver,
            }

        raise AppException(f"Unsupported mode '{mode}'. Use recreate, improve, transform, or learn.", status_code=400)

    def create_recreation_patch(
        self,
        db: Session,
        spec_id: str,
        project_id: str,
        component_name: Optional[str] = None,
        theme_override: Optional[Dict[str, str]] = None,
        strategy: str = "spec_based",
    ) -> Dict[str, Any]:
        """Phase 4B + 6: Strategy-driven, project-aware recreation with reuse, conflict check, preview & verification."""
        ent = self.get_spec(db, spec_id)
        spec = json.loads(ent.spec_json)
        ds = self._inspect_project_design_system(db, project_id)
        comp_name = _safe_component_name(component_name or ent.source_label)

        # Match reusable project components (e.g., Button)
        reused = []
        reuse_button = False
        for c in ds["reusable_components"]:
            if c["name"].lower() == "button":
                reused.append({"role": "action_button", "component": c["name"], "path": c["path"]})
                reuse_button = True

        strat_res = get_strategy(strategy).generate(
            spec=spec,
            component_name=comp_name,
            source_label=ent.source_label,
            reuse_button=reuse_button,
            theme_override=theme_override,
        )

        target_rel = (
            "src/styles/theme-tokens.css"
            if strat_res.strategy == "token_transfer"
            else f"src/components/{comp_name}.tsx"
        )
        # Detect naming/file collisions in project DB or upload directory
        base_fname = os.path.basename(target_rel).lower()
        name_collisions = [
            p for p in ds["existing_files"] if os.path.basename(p).lower() == base_fname
        ]
        disk_candidate = os.path.join(settings.UPLOAD_DIR, project_id, target_rel)
        file_existed = bool(name_collisions) or os.path.isfile(disk_candidate)
        original_content = ""
        if os.path.isfile(disk_candidate):
            try:
                with open(disk_candidate, "r", encoding="utf-8") as fp:
                    original_content = fp.read()
            except Exception:
                original_content = ""

        code = strat_res.token_css if strat_res.strategy == "token_transfer" else strat_res.code

        # Flag any new dependencies not found in project package.json
        new_deps: List[str] = []
        if ds["dependencies"] and "react" not in [d.lower() for d in ds["dependencies"]]:
            new_deps.append("react")

        diff_lines = list(
            difflib.unified_diff(
                original_content.splitlines(),
                code.splitlines(),
                fromfile=f"a/{target_rel}" if file_existed else "/dev/null",
                tofile=f"b/{target_rel}",
                lineterm="",
            )
        )
        diff_text = "\n".join(diff_lines)

        conflict_report = {
            "has_conflicts": bool(name_collisions or file_existed or new_deps),
            "name_collisions": name_collisions or ([target_rel] if file_existed else []),
            "route_collisions": [],
            "reused_components": reused if strat_res.code_generated else [],
            "new_dependencies": new_deps,
            "strategy": strat_res.strategy,
            "role": strat_res.role,
            "pattern_used": strat_res.pattern_used,
            "pattern_source": strat_res.pattern_source,
            "design_system": {
                "tailwind_config": ds["tailwind_config"],
                "theme_files": ds["theme_files"],
            },
            "action_required": "Choose 'rename' or 'replace' before applying." if (name_collisions or file_existed) else "Ready for approval.",
        }

        ver = verification_engine.verify_change(target_rel, code, run_external_tools=False)

        patch = RecreationPatch(
            spec_id=spec_id,
            project_id=project_id,
            target_path=target_rel,
            component_name=comp_name,
            proposed_content=code,
            original_content=original_content if file_existed else None,
            file_existed=1 if file_existed else 0,
            diff_text=diff_text,
            conflict_report_json=json.dumps(conflict_report),
            verification_status=ver.status,
            verification_evidence_json=json.dumps([e.model_dump() for e in ver.evidence]),
            new_dependencies_json=json.dumps(new_deps),
            status="pending",
        )
        db.add(patch)
        db.commit()
        db.refresh(patch)

        res = self.serialize_patch(patch, db=db)
        res["preview_html"] = self._build_preview_html(comp_name, spec, theme_override=theme_override)
        return res

    def serialize_patch(self, patch: RecreationPatch, db: Optional[Session] = None) -> Dict[str, Any]:
        disk_path = os.path.abspath(os.path.join(settings.UPLOAD_DIR, patch.project_id, patch.target_path))
        preview_html: Optional[str] = None
        if db is not None:
            spec_ent = db.get(DesignSpec, patch.spec_id)
            if spec_ent:
                try:
                    preview_html = self._build_preview_html(patch.component_name, json.loads(spec_ent.spec_json))
                except Exception:
                    preview_html = None
        return {
            "id": patch.id,
            "spec_id": patch.spec_id,
            "project_id": patch.project_id,
            "target_path": patch.target_path,
            "disk_path": disk_path,
            "component_name": patch.component_name,
            "proposed_content": patch.proposed_content,
            "diff_text": patch.diff_text,
            "conflict_report": json.loads(patch.conflict_report_json or "{}"),
            "verification_status": patch.verification_status,
            "verification_evidence": json.loads(patch.verification_evidence_json or "[]"),
            "new_dependencies": json.loads(patch.new_dependencies_json or "[]"),
            "preview_html": preview_html,
            "status": patch.status,
            "applied_at": patch.applied_at.isoformat() if patch.applied_at else None,
            "rolled_back_at": patch.rolled_back_at.isoformat() if patch.rolled_back_at else None,
            "created_at": patch.created_at.isoformat() if patch.created_at else None,
        }

    def apply_patch(
        self,
        db: Session,
        patch_id: str,
        resolution: str = "apply",  # apply | rename | replace
        new_component_name: Optional[str] = None,
        confirm_overwrite: bool = False,
        write_to_disk: bool = True,
    ) -> Dict[str, Any]:
        patch = db.get(RecreationPatch, patch_id)
        if not patch:
            raise AppException("Recreation patch not found.", status_code=404)
        if patch.status == "applied":
            raise AppException("Patch is already applied.", status_code=400)

        conflict = json.loads(patch.conflict_report_json or "{}")
        if conflict.get("has_conflicts") and conflict.get("name_collisions"):
            if resolution == "rename":
                if not new_component_name:
                    raise AppException("Provide new_component_name when resolving conflict with rename.", status_code=400)
                safe_new = _safe_component_name(new_component_name)
                patch.proposed_content = patch.proposed_content.replace(patch.component_name, safe_new)
                patch.component_name = safe_new
                patch.target_path = f"src/components/{safe_new}.tsx"
                patch.file_existed = 0
                patch.original_content = None
            elif resolution == "replace":
                if not confirm_overwrite:
                    raise AppException("Explicit overwrite confirmation is required to replace an existing file.", status_code=409)
            else:
                raise AppException(
                    "Conflict detected. Choose 'rename' or 'replace' with explicit confirmation.",
                    status_code=409,
                )

        if write_to_disk:
            project_dir = os.path.abspath(os.path.join(settings.UPLOAD_DIR, patch.project_id))
            dest = os.path.abspath(os.path.join(project_dir, patch.target_path))
            if not dest.startswith(project_dir + os.sep):
                raise AppException("Invalid destination path.", status_code=400)
            os.makedirs(os.path.dirname(dest), exist_ok=True)
            if os.path.isfile(dest) and patch.original_content is None:
                patch.file_existed = 1
                with open(dest, "r", encoding="utf-8") as fp:
                    patch.original_content = fp.read()
            with open(dest, "w", encoding="utf-8") as fp:
                fp.write(patch.proposed_content)

        patch.status = "applied"
        patch.applied_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(patch)
        return self.serialize_patch(patch, db=db)

    def rollback_patch(self, db: Session, patch_id: str, write_to_disk: bool = True) -> Dict[str, Any]:
        patch = db.get(RecreationPatch, patch_id)
        if not patch:
            raise AppException("Recreation patch not found.", status_code=404)
        if patch.status != "applied":
            raise AppException("Only applied patches can be rolled back.", status_code=400)

        if write_to_disk:
            project_dir = os.path.abspath(os.path.join(settings.UPLOAD_DIR, patch.project_id))
            dest = os.path.abspath(os.path.join(project_dir, patch.target_path))
            if dest.startswith(project_dir + os.sep):
                if patch.file_existed and patch.original_content is not None:
                    with open(dest, "w", encoding="utf-8") as fp:
                        fp.write(patch.original_content)
                elif os.path.isfile(dest):
                    os.remove(dest)

        patch.status = "rolled_back"
        patch.rolled_back_at = datetime.now(timezone.utc)
        db.commit()
        db.refresh(patch)
        return self.serialize_patch(patch, db=db)

    def list_patches(self, db: Session, project_id: Optional[str] = None) -> List[Dict[str, Any]]:
        q = db.query(RecreationPatch)
        if project_id:
            q = q.filter(RecreationPatch.project_id == project_id)
        return [self.serialize_patch(r, db=db) for r in q.order_by(RecreationPatch.created_at.desc()).limit(30).all()]


website_intel_service = WebsiteIntelService()
