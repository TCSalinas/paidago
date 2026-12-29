#!/usr/bin/env python3
"""Motor TikZ / pgfplots -> SVG en 3 niveles para Paidago.

Nivel 1: Compilación TeX nativa (pdflatex + dvisvgm / pdftocairo) si están instalados.
Nivel 2A: Transpilador Python determinista de TikZ + pgfplots con alta fidelidad geométrica.
Nivel 3: Fallback limpio si un bloque no contiene elementos renderizables.
"""

from __future__ import annotations

import ast
import hashlib
import html
import math
import operator
import re
import shutil
import subprocess
import tempfile
from pathlib import Path
from typing import Any

# Paleta editorial consistente con DESIGN.md (sin violetas AI-slop)
NAMED_COLORS: dict[str, str] = {
    "demreblue": "#133565",
    "demrecyan": "#007BA8",
    "estrategaorange": "#C8431A",
    "alertred": "#B4232C",
    "softgreen": "#1B6E4B",
    "m2purple": "#2B4C7E",
    "softgray": "#F3F5F8",
    "darkgray": "#334155",
    "bordergray": "#CBD5E1",
    "azulinst": "#133565",
    "azulluz": "#0076A8",
    "verdeinst": "#1B6E4B",
    "naranjainst": "#C8431A",
    "alerta": "#B4232C",
    "black": "#132238",
    "white": "#FFFFFF",
    "gray": "#64748B",
    "red": "#B4232C",
    "blue": "#1D4ED8",
    "green": "#1B6E4B",
    "orange": "#C8431A",
    "yellow": "#D97706",
    "cyan": "#0284C7",
    "magenta": "#BE185D",
    "purple": "#2B4C7E",
    "brown": "#92400E",
    "teal": "#0F766E",
}


def hex_to_rgb(h: str) -> tuple[int, int, int]:
    h = h.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def rgb_to_hex(r: int, g: int, b: int) -> str:
    return f"#{max(0, min(255, r)):02x}{max(0, min(255, g)):02x}{max(0, min(255, b)):02x}"


def resolve_color(spec: str | None, default: str = "#132238") -> str:
    if not spec:
        return default
    spec = spec.strip()
    if spec == "none":
        return "none"
    if spec.startswith("#"):
        return spec if re.fullmatch(r"#[0-9a-fA-F]{3}(?:[0-9a-fA-F]{3})?", spec) else default
    parts = spec.split("!")
    base = NAMED_COLORS.get(parts[0].strip())
    if not base:
        return default
    r, g, b = hex_to_rgb(base)
    idx = 1
    while idx < len(parts):
        try:
            pct = float(parts[idx])
        except ValueError:
            break
        mix_name = parts[idx + 1].strip() if idx + 1 < len(parts) else "white"
        mix_hex = NAMED_COLORS.get(mix_name, "#FFFFFF")
        mr, mg, mb = hex_to_rgb(mix_hex)
        w = pct / 100.0
        r = round(r * w + mr * (1.0 - w))
        g = round(g * w + mg * (1.0 - w))
        b = round(b * w + mb * (1.0 - w))
        idx += 2
    return rgb_to_hex(r, g, b)


def read_balanced(text: str, start: int, open_ch: str = "{", close_ch: str = "}") -> tuple[str, int]:
    if start >= len(text) or text[start] != open_ch:
        return "", start
    depth = 0
    i = start
    while i < len(text):
        ch = text[i]
        if ch == "\\" and i + 1 < len(text):
            i += 2
            continue
        if ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return text[start + 1 : i], i + 1
        i += 1
    return text[start + 1 :], len(text)


def split_top_level(text: str, sep: str = ",") -> list[str]:
    out: list[str] = []
    buf: list[str] = []
    b_brace = b_brack = b_paren = 0
    i = 0
    while i < len(text):
        ch = text[i]
        if ch == "\\" and i + 1 < len(text):
            buf.append(text[i : i + 2])
            i += 2
            continue
        if ch == "{":
            b_brace += 1
        elif ch == "}":
            b_brace = max(0, b_brace - 1)
        elif ch == "[":
            b_brack += 1
        elif ch == "]":
            b_brack = max(0, b_brack - 1)
        elif ch == "(":
            b_paren += 1
        elif ch == ")":
            b_paren = max(0, b_paren - 1)
        if ch == sep and b_brace == 0 and b_brack == 0 and b_paren == 0:
            out.append("".join(buf).strip())
            buf = []
        else:
            buf.append(ch)
        i += 1
    tail = "".join(buf).strip()
    if tail:
        out.append(tail)
    return out


def latex_label_to_text(raw: str) -> str:
    """Convierte etiquetas matemáticas de TikZ en texto Unicode limpio para SVG."""
    s = raw.strip()
    for tok in (
        r"\footnotesize", r"\scriptsize", r"\tiny", r"\small", r"\normalsize",
        r"\large", r"\Large", r"\bfseries", r"\itshape", r"\sffamily",
        r"\centering", r"\strut", r"\displaystyle", r"\textstyle",
    ):
        s = s.replace(tok, " ")
    s = re.sub(r"\\\\\s*(?:\[[^\]]*\])?", "\n", s)
    s = s.replace(r"\$", "\x00DOLLAR\x00")
    s = re.sub(r"\\color\{[^}]*\}", "", s)
    s = re.sub(r"\\textbf\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\textit\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\text\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\mathrm\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\mathbf\{([^{}]*)\}", r"\1", s)
    _bb_map = {"R": "ℝ", "Q": "ℚ", "Z": "ℤ", "N": "ℕ", "I": "𝕀", "C": "ℂ"}
    s = re.sub(
        r"\\mathbb\{([^{}]*)\}",
        lambda m: "".join(_bb_map.get(ch, ch) for ch in m.group(1).strip()),
        s,
    )
    def _fmt_overline(m: re.Match[str]) -> str:
        inner = m.group(1).strip()
        if re.fullmatch(r"[0-9]+", inner):
            return "".join(ch + "\u0304" for ch in inner)
        return inner
    s = re.sub(r"\\overline\{([^{}]*)\}", _fmt_overline, s)
    s = re.sub(r"\\overrightarrow\{([^{}]*)\}", lambda m: m.group(1) + "\u20d7", s)
    s = re.sub(r"\\vec\{([^{}]*)\}", lambda m: m.group(1) + "\u20d7", s)
    s = re.sub(r"\\widehat\{([^{}]*)\}", r"⌒\1", s)
    s = re.sub(r"\\seg\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\arco\{([^{}]*)\}", r"⌒\1", s)
    s = re.sub(r"\\ang\{([^{}]*)\}", r"∠\1", s)
    s = s.replace(r"\textbar", "|")
    _sup_idx_map = str.maketrans("0123456789+-nx", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣ")
    def _fmt_nth_root(m: re.Match[str]) -> str:
        idx = m.group(1).strip().translate(_sup_idx_map)
        rad = m.group(2).strip()
        return f"{idx}√{rad}"
    s = re.sub(r"\\sqrt\[([^\]]+)\]\{([^{}]+)\}", _fmt_nth_root, s)
    s = re.sub(r"\\sqrt\{([^{}]+)\}", r"√\1", s)
    def _fmt_frac(m: re.Match[str]) -> str:
        num = m.group(1).strip()
        den = m.group(2).strip()
        ns = f"({num})" if re.search(r"[+\-\s]", num) else num
        ds = f"({den})" if re.search(r"[+\-\s]", den) else den
        return f"{ns}/{ds}"
    for _ in range(3):
        s = re.sub(r"\\d?t?frac\{([^{}]+)\}\{([^{}]+)\}", _fmt_frac, s)
    s = s.replace("{,}", ",")
    s = s.replace(r"\%", "%").replace(r"\,", " ").replace(r"\;", " ").replace(r"\quad", "  ").replace(r"\qquad", "   ")
    s = s.replace(r"\ ", " ")
    replacements = [
        (r"^\circ", "°"), (r"^{\circ}", "°"), (r"\circ", "°"),
        (r"\alpha", "α"), (r"\beta", "β"), (r"\gamma", "γ"), (r"\delta", "δ"),
        (r"\theta", "θ"), (r"\lambda", "λ"), (r"\mu", "μ"), (r"\sigma", "σ"),
        (r"\pi", "π"), (r"\phi", "φ"), (r"\omega", "ω"), (r"\Delta", "Δ"),
        (r"\times", "×"), (r"\cdot", "·"), (r"\pm", "±"), (r"\leq", "≤"), (r"\le", "≤"),
        (r"\geq", "≥"), (r"\ge", "≥"), (r"\neq", "≠"), (r"\approx", "≈"),
        (r"\infty", "∞"), (r"\Rightarrow", "⇒"), (r"\Leftarrow", "⇐"), (r"\Leftrightarrow", "⇔"),
        (r"\nearrow", "↗"), (r"\searrow", "↘"), (r"\uparrow", "↑"), (r"\downarrow", "↓"),
        (r"\to", "→"), (r"\rightarrow", "→"), (r"\implies", "⇒"), (r"\iff", "⇔"),
        (r"\notin", "∉"), (r"\in", "∈"), (r"\subseteq", "⊆"), (r"\subset", "⊂"),
        (r"\cup", "∪"), (r"\cap", "∩"), (r"\emptyset", "∅"), (r"\ldots", "…"), (r"\dots", "…"),
        (r"\perp", "⊥"), (r"\parallel", "∥"), (r"\angle", "∠"), (r"\measuredangle", "∠"),
        (r"\triangle", "△"), (r"\cong", "≅"), (r"\sim", "~"),
        (r"\R", "ℝ"), (r"\Z", "ℤ"), (r"\Q", "ℚ"), (r"\N", "ℕ"), (r"\I", "𝕀"),
        (r"\sen", "sen"), (r"\sin", "sen"), (r"\cos", "cos"), (r"\tan", "tan"),
        (r"\log", "log"), (r"\ln", "ln"),
    ]
    for a, b in replacements:
        s = s.replace(a, b)
    sup_map = str.maketrans("0123456789+-nx", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻ⁿˣ")
    sub_map = str.maketrans("0123456789+-aeijklmnoprstuvx", "₀₁₂₃₄₅₆₇₈₉₊₋ₐₑᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ")
    s = re.sub(r"\^\{?([0-9+nx-]+)\}?", lambda m: m.group(1).translate(sup_map), s)
    s = re.sub(r"_\{([0-9+aeijklmnoprstuvx-]+)\}", lambda m: m.group(1).translate(sub_map), s)
    s = re.sub(r"_([0-9+aeijklmnoprstuvx])", lambda m: m.group(1).translate(sub_map), s)
    s = re.sub(r"_\{([^{}]+)\}", r" \1", s)
    s = re.sub(r"_([A-Za-z])", r"\1", s)
    s = s.replace("$", "").replace("{", "").replace("}", "")
    s = re.sub(r"\\[a-zA-Z]+", "", s)
    s = s.replace("\x00DOLLAR\x00", "$")
    s = "\n".join(re.sub(r"[ \t]+", " ", ln).strip() for ln in s.split("\n"))
    s = re.sub(r"\n{2,}", "\n", s).strip()
    return s


_SAFE_BINOPS: dict[type[ast.operator], Any] = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.Mod: operator.mod,
}
_SAFE_UNARYOPS: dict[type[ast.unaryop], Any] = {
    ast.UAdd: operator.pos,
    ast.USub: operator.neg,
}


def _eval_ast_node(node: ast.AST, ns: dict[str, Any], depth: int = 0) -> float:
    if depth > 32:
        raise ValueError("Expression too deeply nested")
    if isinstance(node, ast.Expression):
        return _eval_ast_node(node.body, ns, depth + 1)
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)) and not isinstance(node.value, bool):
        return float(node.value)
    if isinstance(node, ast.Name):
        val = ns.get(node.id)
        if isinstance(val, (int, float)) and not isinstance(val, bool):
            return float(val)
        raise ValueError(f"Unsupported identifier: {node.id}")
    if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_BINOPS:
        left = _eval_ast_node(node.left, ns, depth + 1)
        right = _eval_ast_node(node.right, ns, depth + 1)
        if isinstance(node.op, ast.Pow) and abs(right) > 100:
            raise ValueError("Exponent too large")
        return float(_SAFE_BINOPS[type(node.op)](left, right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _SAFE_UNARYOPS:
        return float(_SAFE_UNARYOPS[type(node.op)](_eval_ast_node(node.operand, ns, depth + 1)))
    if isinstance(node, ast.Call) and isinstance(node.func, ast.Name):
        fn = ns.get(node.func.id)
        if callable(fn) and not node.keywords:
            args = [_eval_ast_node(a, ns, depth + 1) for a in node.args]
            res = float(fn(*args))
            if not math.isfinite(res):
                raise ValueError("Non-finite result")
            return res
    raise ValueError(f"Unsupported expression node: {type(node).__name__}")


def _safe_pow(a: float, b: float) -> float:
    if abs(b) > 100:
        raise ValueError("Exponent too large")
    res = float(math.pow(a, b))
    if not math.isfinite(res):
        raise ValueError("Non-finite pow result")
    return res


def safe_eval_math(expr: str, env: dict[str, float]) -> float:
    """Evalúa expresiones matemáticas de TikZ/pgfplots mediante AST estricto (sin eval)."""
    s = expr.strip()
    if not s or len(s) > 256:
        return 0.0
    s = re.sub(r"(\d+(?:\.\d+)?)\s*cm\b", r"(\1)", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*mm\b", r"(\1*0.1)", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*pt\b", r"(\1/28.4527)", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*ex\b", r"(\1*0.15)", s)
    s = re.sub(r"(\d+(?:\.\d+)?)\s*em\b", r"(\1*0.35)", s)
    s = s.replace("{,}", ".")
    for k, v in sorted(env.items(), key=lambda kv: -len(kv[0])):
        s = s.replace(f"\\{k}", f"({v})")
    s = s.replace("^", "**")
    s = re.sub(r"(\d|\))([a-zA-Z(])", r"\1*\2", s)

    ns: dict[str, Any] = {
        "sin": lambda v: math.sin(math.radians(v)),
        "cos": lambda v: math.cos(math.radians(v)),
        "tan": lambda v: math.tan(math.radians(v)),
        "deg": math.degrees,
        "rad": math.radians,
        "ln": math.log,
        "log10": math.log10,
        "log2": math.log2,
        "exp": math.exp,
        "sqrt": math.sqrt,
        "abs": abs,
        "pow": _safe_pow,
        "pi": math.pi,
        "e": math.e,
        "min": min,
        "max": max,
        "floor": math.floor,
        "ceil": math.ceil,
    }
    for k, v in env.items():
        if re.fullmatch(r"[A-Za-z_][A-Za-z0-9_]*", k):
            ns[k] = v
    tree = ast.parse(s, mode="eval")
    return _eval_ast_node(tree, ns)


def parse_style_opts(opt_str: str) -> dict[str, Any]:
    style: dict[str, Any] = {
        "draw": None,
        "fill": None,
        "stroke_width": 1.15,
        "dasharray": None,
        "opacity": 1.0,
        "fill_opacity": None,
        "arrow_start": False,
        "arrow_end": False,
        "font_size": 11.5,
        "font_weight": "normal",
        "font_style": "normal",
        "pos_dir": None,
        "pos_dist": 0.14,
        "pos_t": None,
        "text_color": None,
        "name_path": None,
        "ball_color": None,
        "raw_color": None,
        "rounded_corners": 0.0,
        "scale": 1.0,
        "xshift": 0.0,
        "yshift": 0.0,
        "shift": None,
        "text_width": None,
        "align": None,
        "domain": None,
        "samples": 60,
    }
    if not opt_str:
        return style
    for part in split_top_level(opt_str, ","):
        p = part.strip()
        if not p:
            continue
        if p in ("->", "-Stealth", "-Latex", "-latex") or re.fullmatch(r"-\{.*?\}", p):
            style["arrow_end"] = True
            continue
        if p in ("<-", "Stealth-", "Latex-") or re.fullmatch(r"\{.*?\}-", p):
            style["arrow_start"] = True
            continue
        if p in ("<->", "Stealth-Stealth", "Latex-Latex") or re.fullmatch(r"\{.*?\}-\{.*?\}", p):
            style["arrow_start"] = True
            style["arrow_end"] = True
            continue
        if p == "thin":
            style["stroke_width"] = 0.75
            continue
        if p == "semithick":
            style["stroke_width"] = 1.05
            continue
        if p == "thick":
            style["stroke_width"] = 1.5
            continue
        if p == "very thick":
            style["stroke_width"] = 2.1
            continue
        if p == "ultra thick":
            style["stroke_width"] = 2.8
            continue
        if p in ("dashed", "densely dashed", "loosely dashed"):
            style["dasharray"] = "5,4"
            continue
        if p in ("dotted", "densely dotted", "loosely dotted"):
            style["dasharray"] = "2,3"
            continue
        if p == "midway":
            style["pos_t"] = 0.5
            continue
        if p == "near start":
            style["pos_t"] = 0.25
            continue
        if p == "near end":
            style["pos_t"] = 0.75
            continue
        if p in ("above", "below", "left", "right", "above left", "above right", "below left", "below right"):
            style["pos_dir"] = p
            continue
        if p.startswith("draw="):
            style["draw"] = resolve_color(p[5:])
            continue
        if p == "draw":
            style["draw"] = "#132238"
            continue
        if p.startswith("fill="):
            style["fill"] = resolve_color(p[5:])
            continue
        if p.startswith("text="):
            style["text_color"] = resolve_color(p[5:])
            continue
        if p.startswith("ball color="):
            style["ball_color"] = resolve_color(p[11:])
            continue
        if p.startswith("name path="):
            style["name_path"] = p[10:].strip()
            continue
        if p.startswith("line width="):
            val = p[11:].strip()
            try:
                style["stroke_width"] = max(0.6, safe_eval_math(val, {}) * 28.4527 * 0.95)
            except Exception:
                style["stroke_width"] = 1.8
            continue
        if p.startswith("opacity="):
            try:
                style["opacity"] = float(p[8:])
            except ValueError:
                pass
            continue
        if p.startswith("fill opacity="):
            try:
                style["fill_opacity"] = float(p[13:])
            except ValueError:
                pass
            continue
        if p.startswith("pos="):
            try:
                style["pos_t"] = float(p[4:])
            except ValueError:
                pass
            continue
        if p.startswith("scale="):
            try:
                style["scale"] = float(p[6:])
            except ValueError:
                pass
            continue
        if p.startswith("xshift="):
            try:
                style["xshift"] = safe_eval_math(p[7:], {})
            except Exception:
                pass
            continue
        if p.startswith("yshift="):
            try:
                style["yshift"] = safe_eval_math(p[7:], {})
            except Exception:
                pass
            continue
        if p.startswith("shift="):
            m = re.search(r"\(([^,]+),([^)]+)\)", p[6:])
            if m:
                try:
                    style["shift"] = (safe_eval_math(m.group(1), {}), safe_eval_math(m.group(2), {}))
                except Exception:
                    pass
            continue
        if p.startswith("font="):
            fval = p[5:]
            if r"\tiny" in fval:
                style["font_size"] = 9.5
            elif r"\scriptsize" in fval:
                style["font_size"] = 10.5
            elif r"\footnotesize" in fval:
                style["font_size"] = 11.0
            elif r"\small" in fval:
                style["font_size"] = 12.0
            elif r"\large" in fval:
                style["font_size"] = 13.5
            if r"\bfseries" in fval:
                style["font_weight"] = "600"
            if r"\itshape" in fval:
                style["font_style"] = "italic"
            continue
        m_dir = re.match(r"^(above left|above right|below left|below right|above|below|left|right)\s*=\s*(.+)$", p)
        if m_dir:
            style["pos_dir"] = m_dir.group(1)
            try:
                style["pos_dist"] = max(0.08, safe_eval_math(m_dir.group(2), {}))
            except Exception:
                style["pos_dist"] = 0.16
            continue
        if p.startswith("text width="):
            try:
                style["text_width"] = max(60.0, safe_eval_math(p[11:], {}) * 42.0)
            except Exception:
                pass
            continue
        if p.startswith("align="):
            aval = p[6:].strip()
            if aval in ("left", "center", "right"):
                style["align"] = aval
            continue
        if p.startswith("domain="):
            dparts = p[7:].split(":")
            if len(dparts) == 2:
                try:
                    style["domain"] = (safe_eval_math(dparts[0], {}), safe_eval_math(dparts[1], {}))
                except Exception:
                    pass
            continue
        if p.startswith("samples="):
            try:
                style["samples"] = max(8, min(160, int(float(p[8:]))))
            except Exception:
                pass
            continue
        if p.startswith("rounded corners"):
            style["rounded_corners"] = 4.0
            continue
        first_tok = p.split("!")[0].strip()
        if first_tok in NAMED_COLORS:
            style["raw_color"] = resolve_color(p)
    return style


class TikzTranspiler:
    """Transpilador determinista TikZ + pgfplots -> SVG limpio."""

    SCALE_PX = 42.0

    def __init__(self, tikz_code: str, figure_id: str) -> None:
        self.code = tikz_code
        self.fid = figure_id[:10]
        self.elements: list[str] = []
        self.defs: list[str] = []
        self.min_x = float("inf")
        self.min_y = float("inf")
        self.max_x = float("-inf")
        self.max_y = float("-inf")
        self.coords: dict[str, tuple[float, float]] = {}
        self.vars: dict[str, float] = {}
        self.named_paths: dict[str, dict[str, Any]] = {}
        self.transform_stack: list[tuple[float, float, float]] = [(0.0, 0.0, 1.0)]
        self.arrow_markers: set[str] = set()
        self.grad_counter = 0

    def _cur_tx(self) -> tuple[float, float, float]:
        return self.transform_stack[-1]

    def to_svg_pt(self, x: float, y: float) -> tuple[float, float]:
        dx, dy, sc = self._cur_tx()
        return (x * sc + dx) * self.SCALE_PX, -(y * sc + dy) * self.SCALE_PX

    def expand_bbox(self, sx: float, sy: float, pad: float = 0.0) -> None:
        if math.isnan(sx) or math.isnan(sy) or math.isinf(sx) or math.isinf(sy):
            return
        self.min_x = min(self.min_x, sx - pad)
        self.max_x = max(self.max_x, sx + pad)
        self.min_y = min(self.min_y, sy - pad)
        self.max_y = max(self.max_y, sy + pad)

    def ensure_marker(self, color: str) -> str:
        clean = re.sub(r"[^a-zA-Z0-9]", "", color)
        mid = f"arr-{self.fid}-{clean}"
        if mid not in self.arrow_markers:
            self.arrow_markers.add(mid)
            self.defs.append(
                f'<marker id="{mid}" viewBox="0 0 10 10" refX="8.2" refY="5" '
                f'markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">'
                f'<path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="{color}"/></marker>'
            )
        return mid

    def parse_coord(self, token: str, ref: tuple[float, float] | None = None) -> tuple[float, float] | None:
        t = token.strip()
        if not t:
            return None
        relative = False
        if t.startswith("++"):
            relative = True
            t = t[2:].strip()
        elif t.startswith("+"):
            relative = True
            t = t[1:].strip()
        inner = t[1:-1].strip() if (t.startswith("(") and t.endswith(")")) else t
        if inner in self.coords:
            pt = self.coords[inner]
            return (ref[0] + pt[0], ref[1] + pt[1]) if (relative and ref) else pt
        if inner.startswith("$") and inner.endswith("$"):
            expr = inner[1:-1].strip()
            m_interp = re.match(r"^\(([^)]+)\)!([^!]+)!\(([^)]+)\)$", expr)
            if m_interp:
                try:
                    p1 = self.parse_coord(f"({m_interp.group(1)})")
                    p2 = self.parse_coord(f"({m_interp.group(3)})")
                    tval = safe_eval_math(m_interp.group(2), self.vars)
                    if p1 and p2:
                        return (p1[0] + tval * (p2[0] - p1[0]), p1[1] + tval * (p2[1] - p1[1]))
                except Exception:
                    return None
            m_add = re.match(r"^\(([^)]+)\)\s*([+-])\s*\(([^)]+)\)$", expr)
            if m_add:
                p1 = self.parse_coord(f"({m_add.group(1)})")
                p2 = self.parse_coord(f"({m_add.group(3)})")
                sign = 1.0 if m_add.group(2) == "+" else -1.0
                if p1 and p2:
                    return (p1[0] + sign * p2[0], p1[1] + sign * p2[1])
            return None
        if ":" in inner and "axis cs" not in inner and "=" not in inner:
            try:
                ang_s, rad_s = inner.split(":", 1)
                ang_s = ang_s.strip().strip("{}")
                rad_s = rad_s.strip().strip("{}")
                ang = safe_eval_math(ang_s, self.vars)
                rad = safe_eval_math(rad_s, self.vars)
                px = rad * math.cos(math.radians(ang))
                py = rad * math.sin(math.radians(ang))
                return (ref[0] + px, ref[1] + py) if (relative and ref) else (px, py)
            except Exception:
                return None
        if "," in inner:
            if inner.startswith("axis cs:"):
                inner = inner[8:]
            parts = split_top_level(inner, ",")
            if len(parts) >= 2:
                try:
                    px = safe_eval_math(parts[0], self.vars)
                    py = safe_eval_math(parts[1], self.vars)
                    return (ref[0] + px, ref[1] + py) if (relative and ref) else (px, py)
                except Exception:
                    return None
        return None

    def add_text(self, sx: float, sy: float, label: str, style: dict[str, Any], default_color: str = "#132238") -> None:
        text = latex_label_to_text(label)
        if not text:
            return
        color = style.get("text_color") or style.get("raw_color") or default_color
        fsize = style.get("font_size", 11.5)
        if len(self.transform_stack) > 1 and len(text) > 18:
            fsize = min(fsize, 9.2)
        fweight = style.get("font_weight", "normal")
        fstyle = style.get("font_style", "normal")
        pos_dir = style.get("pos_dir")
        dist = style.get("pos_dist", 0.14) * self.SCALE_PX
        ox = oy = 0.0
        anchor = "middle"
        baseline = "central"
        if pos_dir:
            if "above" in pos_dir:
                oy -= dist + fsize * 0.45
                baseline = "auto"
            if "below" in pos_dir:
                oy += dist + fsize * 0.72
                baseline = "hanging"
            if "left" in pos_dir:
                ox -= dist + 2.0
                anchor = "end"
            if "right" in pos_dir:
                ox += dist + 2.0
                anchor = "start"
        tx, ty = sx + ox, sy + oy
        if style.get("align") == "left" and not pos_dir:
            anchor = "start"
        elif style.get("align") == "right" and not pos_dir:
            anchor = "end"
        raw_lines = [ln for ln in text.split("\n") if ln]
        tw = style.get("text_width")
        if tw:
            max_chars = max(16, int(tw / max(fsize * 0.54, 4.5)))
            lines: list[str] = []
            for rl in raw_lines:
                if len(rl) <= max_chars:
                    lines.append(rl)
                else:
                    cur = ""
                    for word in rl.split(" "):
                        if cur and len(cur) + 1 + len(word) > max_chars:
                            lines.append(cur)
                            cur = word
                        else:
                            cur = f"{cur} {word}".strip()
                    if cur:
                        lines.append(cur)
        else:
            lines = raw_lines
        if not lines:
            return
        max_len = max(len(ln) for ln in lines)
        est_w = max_len * fsize * 0.58
        lh = fsize * 1.28
        if len(lines) == 1:
            if baseline == "hanging":
                y0, y1 = ty, ty + fsize * 1.15
            elif baseline == "auto":
                y0, y1 = ty - fsize * 1.05, ty + fsize * 0.25
            else:
                y0, y1 = ty - fsize * 0.65, ty + fsize * 0.65
        else:
            if pos_dir and "above" in pos_dir:
                ty = ty - (len(lines) - 1) * lh
            elif not pos_dir:
                ty = ty - ((len(lines) - 1) * lh) / 2.0
            y0 = ty - fsize * 0.95
            y1 = ty + (len(lines) - 1) * lh + fsize * 0.35
        if anchor == "middle":
            self.expand_bbox(tx - est_w / 2, y0)
            self.expand_bbox(tx + est_w / 2, y1)
        elif anchor == "start":
            self.expand_bbox(tx, y0)
            self.expand_bbox(tx + est_w, y1)
        else:
            self.expand_bbox(tx - est_w, y0)
            self.expand_bbox(tx, y1)
        if len(lines) == 1:
            self.elements.append(
                f'<text x="{tx:.1f}" y="{ty:.1f}" fill="{color}" font-size="{fsize:.1f}" '
                f'font-weight="{fweight}" font-style="{fstyle}" text-anchor="{anchor}" '
                f'dominant-baseline="{baseline}" font-family="IBM Plex Sans, system-ui, sans-serif">'
                f'{html.escape(lines[0])}</text>'
            )
        else:
            tspans = []
            for idx, ln in enumerate(lines):
                dy = 0 if idx == 0 else lh
                tspans.append(f'<tspan x="{tx:.1f}" dy="{dy:.1f}">{html.escape(ln)}</tspan>')
            self.elements.append(
                f'<text x="{tx:.1f}" y="{ty:.1f}" fill="{color}" font-size="{fsize:.1f}" '
                f'font-weight="{fweight}" font-style="{fstyle}" text-anchor="{anchor}" '
                f'font-family="IBM Plex Sans, system-ui, sans-serif">{"".join(tspans)}</text>'
            )

    def handle_axis(self, axis_opts_str: str, body: str) -> None:
        opts: dict[str, str] = {}
        for item in split_top_level(axis_opts_str, ","):
            if "=" in item:
                k, v = item.split("=", 1)
                opts[k.strip()] = v.strip().strip("{}")
            else:
                opts[item.strip()] = "true"

        at_x = at_y = 0.0
        if "at" in opts:
            m = re.search(r"\(([^,]+),([^)]+)\)", opts["at"])
            if m:
                try:
                    at_x = safe_eval_math(m.group(1), self.vars)
                    at_y = safe_eval_math(m.group(2), self.vars)
                except Exception:
                    pass

        w_cm = 5.4
        h_cm = 4.0
        if "width" in opts:
            wv = opts["width"]
            if r"\linewidth" in wv or r"\textwidth" in wv:
                m = re.match(r"([0-9.]+)", wv)
                w_cm = 12.0 * (float(m.group(1)) if m else 0.5)
            else:
                try:
                    w_cm = max(2.4, safe_eval_math(wv, self.vars))
                except Exception:
                    pass
        if "height" in opts:
            try:
                h_cm = max(2.0, safe_eval_math(opts["height"], self.vars))
            except Exception:
                pass

        plots: list[tuple[str, str, str]] = []
        legends: list[str] = []
        l_idx = 0
        while True:
            lm = re.search(r"\\addlegendentry\s*\{", body[l_idx:])
            if not lm:
                break
            entry, next_pos = read_balanced(body, l_idx + lm.end() - 1, "{", "}")
            legends.append(entry)
            l_idx = next_pos

        p_idx = 0
        while True:
            m = re.search(r"\\addplot\+?\s*", body[p_idx:])
            if not m:
                break
            pos = p_idx + m.end()
            p_opts = ""
            if pos < len(body) and body[pos] == "[":
                p_opts, pos = read_balanced(body, pos, "[", "]")
            while pos < len(body) and body[pos].isspace():
                pos += 1
            if body[pos:].startswith("coordinates"):
                pos += len("coordinates")
                while pos < len(body) and body[pos].isspace():
                    pos += 1
                payload, pos = read_balanced(body, pos, "{", "}")
                plots.append((p_opts, "coords", payload))
            elif pos < len(body) and body[pos] == "{":
                payload, pos = read_balanced(body, pos, "{", "}")
                plots.append((p_opts, "expr", payload))
            else:
                semi = body.find(";", pos)
                pos = semi + 1 if semi != -1 else len(body)
            p_idx = pos

        all_xs: list[float] = []
        all_ys: list[float] = []
        parsed_plots: list[tuple[dict[str, Any], list[tuple[float, float]]]] = []

        def parse_num(k: str) -> float | None:
            if k not in opts:
                return None
            try:
                return safe_eval_math(opts[k], self.vars)
            except Exception:
                return None

        xmin, xmax, ymin, ymax = parse_num("xmin"), parse_num("xmax"), parse_num("ymin"), parse_num("ymax")

        for p_opts, kind, payload in plots:
            pst = parse_style_opts(p_opts)
            p_map: dict[str, str] = {}
            for item in split_top_level(p_opts, ","):
                if "=" in item:
                    k, v = item.split("=", 1)
                    p_map[k.strip()] = v.strip().strip("{}")
            pts: list[tuple[float, float]] = []
            if kind == "coords":
                for cm in re.finditer(r"\(([^,]+),([^)]+)\)", payload):
                    try:
                        pts.append((safe_eval_math(cm.group(1), self.vars), safe_eval_math(cm.group(2), self.vars)))
                    except Exception:
                        pass
            else:
                dom_s = p_map.get("domain") or opts.get("domain") or f"{xmin if xmin is not None else -3}:{xmax if xmax is not None else 3}"
                d0, d1 = -3.0, 3.0
                if ":" in dom_s:
                    a, b = dom_s.split(":", 1)
                    try:
                        d0 = safe_eval_math(a, self.vars)
                        d1 = safe_eval_math(b, self.vars)
                    except Exception:
                        pass
                samples = 64
                for si in range(samples + 1):
                    xv = d0 + (d1 - d0) * si / samples
                    try:
                        yv = safe_eval_math(payload, {**self.vars, "x": xv})
                        if not (math.isnan(yv) or math.isinf(yv)):
                            pts.append((xv, yv))
                    except Exception:
                        continue
            for xv, yv in pts:
                all_xs.append(xv)
                all_ys.append(yv)
            parsed_plots.append((pst, pts))

        if xmin is None:
            xmin = min(all_xs) - 0.5 if all_xs else -3.0
        if xmax is None:
            xmax = max(all_xs) + 0.5 if all_xs else 3.0
        if ymin is None:
            ymin = min(0.0, min(all_ys)) if all_ys else -3.0
        if ymax is None:
            ymax = max(all_ys) * 1.15 if all_ys else 3.0
        if xmax <= xmin:
            xmax = xmin + 1.0
        if ymax <= ymin:
            ymax = ymin + 1.0

        is_ybar = "ybar" in opts
        if is_ybar and "enlarge x limits" in opts:
            span = xmax - xmin
            xmin -= max(0.6, span * 0.2)
            xmax += max(0.6, span * 0.2)

        dx, dy, sc = self._cur_tx()
        ax_x0 = (at_x * sc + dx) * self.SCALE_PX
        ax_y0_bottom = -(at_y * sc + dy) * self.SCALE_PX
        ax_w = w_cm * sc * self.SCALE_PX * 0.78
        ax_h = h_cm * sc * self.SCALE_PX * 0.78
        ax_y0_top = ax_y0_bottom - ax_h

        def map_x(xv: float) -> float:
            return ax_x0 + (xv - xmin) / (xmax - xmin) * ax_w

        def map_y(yv: float) -> float:
            return ax_y0_bottom - (yv - ymin) / (ymax - ymin) * ax_h

        self.expand_bbox(ax_x0 - 20, ax_y0_top - 14)
        self.expand_bbox(ax_x0 + ax_w + 18, ax_y0_bottom + 24)

        clip_id = f"clip-{self.fid}-{self.grad_counter}"
        self.grad_counter += 1
        self.defs.append(
            f'<clipPath id="{clip_id}"><rect x="{ax_x0:.1f}" y="{ax_y0_top:.1f}" '
            f'width="{ax_w:.1f}" height="{ax_h:.1f}"/></clipPath>'
        )

        def parse_ticks(key: str, lo: float, hi: float) -> list[float]:
            val = opts.get(key)
            if val in (r"\empty", "none", ""):
                return []
            if val and val != "data":
                out_t: list[float] = []
                for item in split_top_level(val, ","):
                    if "..." in item:
                        continue
                    try:
                        out_t.append(safe_eval_math(item, self.vars))
                    except Exception:
                        pass
                if out_t:
                    return out_t
            if val == "data" and all_xs:
                return sorted(set(all_xs)) if key == "xtick" else sorted(set(all_ys))
            span = hi - lo
            raw_step = span / 4.0
            mag = 10 ** math.floor(math.log10(max(raw_step, 1e-6)))
            step = mag * (1 if raw_step / mag < 1.5 else 2 if raw_step / mag < 3.5 else 5 if raw_step / mag < 7.5 else 10)
            start_t = math.ceil(lo / step) * step
            res: list[float] = []
            cur = start_t
            while cur <= hi + 1e-9 and len(res) < 12:
                if abs(cur) < 1e-9:
                    cur = 0.0
                res.append(round(cur, 4))
                cur += step
            return res

        xticks = parse_ticks("xtick", xmin, xmax)
        yticks = parse_ticks("ytick", ymin, ymax)

        if "grid" in opts:
            for xt in xticks:
                sx = map_x(xt)
                self.elements.append(
                    f'<line x1="{sx:.1f}" y1="{ax_y0_top:.1f}" x2="{sx:.1f}" y2="{ax_y0_bottom:.1f}" '
                    f'stroke="#E2E8F0" stroke-width="0.8" stroke-dasharray="3,3"/>'
                )
            for yt in yticks:
                sy = map_y(yt)
                self.elements.append(
                    f'<line x1="{ax_x0:.1f}" y1="{sy:.1f}" x2="{ax_x0 + ax_w:.1f}" y2="{sy:.1f}" '
                    f'stroke="#E2E8F0" stroke-width="0.8" stroke-dasharray="3,3"/>'
                )

        axis_lines = opts.get("axis lines", "box")
        arr = self.ensure_marker("#334155")
        if axis_lines == "middle":
            zx = map_x(0.0) if xmin <= 0 <= xmax else ax_x0
            zy = map_y(0.0) if ymin <= 0 <= ymax else ax_y0_bottom
            self.elements.append(f'<line x1="{ax_x0:.1f}" y1="{zy:.1f}" x2="{ax_x0 + ax_w:.1f}" y2="{zy:.1f}" stroke="#334155" stroke-width="1.15" marker-end="url(#{arr})"/>')
            self.elements.append(f'<line x1="{zx:.1f}" y1="{ax_y0_bottom:.1f}" x2="{zx:.1f}" y2="{ax_y0_top:.1f}" stroke="#334155" stroke-width="1.15" marker-end="url(#{arr})"/>')
            tick_y_ref, tick_x_ref = zy, zx
        elif axis_lines == "left":
            self.elements.append(f'<line x1="{ax_x0:.1f}" y1="{ax_y0_bottom:.1f}" x2="{ax_x0 + ax_w:.1f}" y2="{ax_y0_bottom:.1f}" stroke="#334155" stroke-width="1.15" marker-end="url(#{arr})"/>')
            self.elements.append(f'<line x1="{ax_x0:.1f}" y1="{ax_y0_bottom:.1f}" x2="{ax_x0:.1f}" y2="{ax_y0_top:.1f}" stroke="#334155" stroke-width="1.15" marker-end="url(#{arr})"/>')
            tick_y_ref, tick_x_ref = ax_y0_bottom, ax_x0
        else:
            self.elements.append(f'<rect x="{ax_x0:.1f}" y="{ax_y0_top:.1f}" width="{ax_w:.1f}" height="{ax_h:.1f}" fill="none" stroke="#334155" stroke-width="1.1"/>')
            tick_y_ref, tick_x_ref = ax_y0_bottom, ax_x0

        def fmt_tick(v: float) -> str:
            if abs(v - round(v)) < 1e-6:
                return str(int(round(v)))
            return f"{v:.2f}".rstrip("0").rstrip(".").replace(".", ",")

        for xt in xticks:
            if axis_lines == "middle" and abs(xt) < 1e-6:
                continue
            sx = map_x(xt)
            self.elements.append(f'<line x1="{sx:.1f}" y1="{tick_y_ref - 3:.1f}" x2="{sx:.1f}" y2="{tick_y_ref + 3:.1f}" stroke="#334155" stroke-width="0.9"/>')
            self.elements.append(f'<text x="{sx:.1f}" y="{tick_y_ref + 13:.1f}" fill="#475569" font-size="9.5" text-anchor="middle" font-family="IBM Plex Mono, monospace">{fmt_tick(xt)}</text>')
        for yt in yticks:
            if axis_lines == "middle" and abs(yt) < 1e-6:
                continue
            sy = map_y(yt)
            self.elements.append(f'<line x1="{tick_x_ref - 3:.1f}" y1="{sy:.1f}" x2="{tick_x_ref + 3:.1f}" y2="{sy:.1f}" stroke="#334155" stroke-width="0.9"/>')
            self.elements.append(f'<text x="{tick_x_ref - 6:.1f}" y="{sy + 3:.1f}" fill="#475569" font-size="9.5" text-anchor="end" font-family="IBM Plex Mono, monospace">{fmt_tick(yt)}</text>')

        if "xlabel" in opts:
            xl = latex_label_to_text(opts["xlabel"])
            xl_cx = ax_x0 + ax_w / 2
            xl_hw = len(xl) * 3.2
            self.elements.append(f'<text x="{xl_cx:.1f}" y="{ax_y0_bottom + 25:.1f}" fill="#334155" font-size="10.5" font-weight="600" text-anchor="middle" font-family="IBM Plex Sans, sans-serif">{html.escape(xl)}</text>')
            self.expand_bbox(xl_cx - xl_hw, ax_y0_bottom + 29)
            self.expand_bbox(xl_cx + xl_hw, ax_y0_bottom + 29)
        if "ylabel" in opts:
            yl = latex_label_to_text(opts["ylabel"])
            max_ytick_chars = max((len(fmt_tick(yt)) for yt in yticks), default=2)
            ylabel_x = ax_x0 - max(28.0, max_ytick_chars * 6.2 + 16.0)
            ylabel_cy = ax_y0_top + ax_h / 2
            yl_hh = len(yl) * 3.1
            self.elements.append(f'<text x="{ylabel_x:.1f}" y="{ylabel_cy:.1f}" fill="#334155" font-size="10.5" font-weight="600" text-anchor="middle" transform="rotate(-90 {ylabel_x:.1f} {ylabel_cy:.1f})" font-family="IBM Plex Sans, sans-serif">{html.escape(yl)}</text>')
            self.expand_bbox(ylabel_x - 10, ylabel_cy - yl_hh)
            self.expand_bbox(ylabel_x + 4, ylabel_cy + yl_hh)
        if "title" in opts:
            tl = latex_label_to_text(opts["title"])
            tl_cx = ax_x0 + ax_w / 2
            tl_hw = len(tl) * 3.4
            self.elements.append(f'<text x="{tl_cx:.1f}" y="{ax_y0_top - 10:.1f}" fill="#132238" font-size="11" font-weight="600" text-anchor="middle" font-family="IBM Plex Sans, sans-serif">{html.escape(tl)}</text>')
            self.expand_bbox(tl_cx - tl_hw, ax_y0_top - 22)
            self.expand_bbox(tl_cx + tl_hw, ax_y0_top - 22)

        plot_group: list[str] = [f'<g clip-path="url(#{clip_id})">']
        for idx_p, (pst, pts) in enumerate(parsed_plots):
            if not pts:
                continue
            stroke = pst.get("draw") or pst.get("raw_color") or "#133565"
            fill = pst.get("fill") or (resolve_color("demreblue!30") if is_ybar else "none")
            sw = max(1.4, pst.get("stroke_width", 1.8))
            dash = f' stroke-dasharray="{pst["dasharray"]}"' if pst.get("dasharray") else ""
            if is_ybar:
                bar_w = max(12.0, min(28.0, ax_w / max(len(pts) * 1.8, 4.0)))
                base_y = map_y(0.0)
                for xv, yv in pts:
                    bx = map_x(xv) - bar_w / 2
                    by = map_y(yv)
                    bh = max(0.0, base_y - by)
                    plot_group.append(f'<rect x="{bx:.1f}" y="{by:.1f}" width="{bar_w:.1f}" height="{bh:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.1f}" rx="2"/>')
            elif "only marks" in plots[idx_p][0]:
                for xv, yv in pts:
                    plot_group.append(f'<circle cx="{map_x(xv):.1f}" cy="{map_y(yv):.1f}" r="3.2" fill="{stroke}"/>')
            else:
                segs: list[list[tuple[float, float]]] = [[]]
                for xv, yv in pts:
                    sx, sy = map_x(xv), map_y(yv)
                    if segs[-1] and abs(sy - segs[-1][-1][1]) > ax_h * 1.3:
                        segs.append([])
                    segs[-1].append((sx, sy))
                for seg in segs:
                    if len(seg) >= 2:
                        d = "M " + " L ".join(f"{sx:.1f} {sy:.1f}" for sx, sy in seg)
                        plot_group.append(f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{sw:.1f}" stroke-linecap="round" stroke-linejoin="round"{dash}/>')

        for dm in re.finditer(r"\\draw\s*(\[[^\]]*\])?\s*((?:\((?:axis cs:)?[^)]+\)\s*(?:--\s*\((?:axis cs:)?[^)]+\)\s*)+));", body):
            dst = parse_style_opts(dm.group(1)[1:-1] if dm.group(1) else "")
            d_stroke = dst.get("draw") or dst.get("raw_color") or "#64748B"
            d_sw = dst.get("stroke_width", 1.15)
            d_dash = f' stroke-dasharray="{dst["dasharray"]}"' if dst.get("dasharray") else ""
            raw_pts = re.findall(r"\((?:axis cs:)?([^)]+)\)", dm.group(2))
            seg_pts: list[tuple[float, float]] = []
            for rp in raw_pts:
                parts = split_top_level(rp, ",")
                if len(parts) == 2:
                    try:
                        seg_pts.append((map_x(safe_eval_math(parts[0], self.vars)), map_y(safe_eval_math(parts[1], self.vars))))
                    except Exception:
                        pass
            if len(seg_pts) >= 2:
                d_str = "M " + " L ".join(f"{sx:.1f} {sy:.1f}" for sx, sy in seg_pts)
                plot_group.append(f'<path d="{d_str}" fill="none" stroke="{d_stroke}" stroke-width="{d_sw:.1f}" stroke-linecap="round"{d_dash}/>')
        for fm in re.finditer(r"\\(fill|filldraw|draw)\s*(\[[^\]]*\])?\s*\((?:axis cs:)?([^)]+)\)\s*circle\s*\(([^)]+)\)", body):
            fst = parse_style_opts(fm.group(2)[1:-1] if fm.group(2) else "")
            parts = split_top_level(fm.group(3), ",")
            if len(parts) == 2:
                try:
                    cx = map_x(safe_eval_math(parts[0], self.vars))
                    cy = map_y(safe_eval_math(parts[1], self.vars))
                    col = fst.get("fill") or fst.get("raw_color") or "#C8431A"
                    plot_group.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="3.3" fill="{col}"/>')
                except Exception:
                    pass
        n_pos = 0
        while True:
            nm = re.search(r"\\node\b", body[n_pos:])
            if not nm:
                break
            cur_p = n_pos + nm.end()
            while cur_p < len(body) and body[cur_p].isspace():
                cur_p += 1
            n_opts_s = ""
            if cur_p < len(body) and body[cur_p] == "[":
                n_opts_s, cur_p = read_balanced(body, cur_p, "[", "]")
            m_at = re.match(r"\s*at\s*\((?:axis cs:)?([^)]+)\)\s*\{", body[cur_p:])
            if m_at:
                lbl_s, next_p = read_balanced(body, cur_p + m_at.end() - 1, "{", "}")
                nst = parse_style_opts(n_opts_s)
                parts = split_top_level(m_at.group(1), ",")
                if len(parts) == 2:
                    try:
                        nx = map_x(safe_eval_math(parts[0], self.vars))
                        ny = map_y(safe_eval_math(parts[1], self.vars))
                        self.add_text(nx, ny, lbl_s, nst)
                    except Exception:
                        pass
                n_pos = next_p
            else:
                n_pos = cur_p + 1

        plot_group.append("</g>")
        self.elements.extend(plot_group)

        if legends:
            lx = ax_x0 + ax_w - 8
            ly = ax_y0_top + 12
            for li, leg in enumerate(legends):
                col = parsed_plots[li][0].get("draw") or parsed_plots[li][0].get("raw_color") or "#133565" if li < len(parsed_plots) else "#133565"
                txt = latex_label_to_text(leg)
                self.elements.append(f'<text x="{lx:.1f}" y="{ly + li * 13:.1f}" fill="{col}" font-size="9.5" font-weight="600" text-anchor="end" font-family="IBM Plex Sans, sans-serif">{html.escape(txt)}</text>')

    def _expand_foreach(self, body: str) -> str:
        out = body
        for _ in range(30):
            m = re.search(r"\\foreach\s+((?:\\[a-zA-Z]+(?:/\\[a-zA-Z]+)*))\s+in\s*\{", out)
            if not m:
                break
            var_names = [v.lstrip("\\") for v in m.group(1).split("/")]
            list_str, after_list = read_balanced(out, m.end() - 1, "{", "}")
            pos = after_list
            while pos < len(out) and out[pos].isspace():
                pos += 1
            if pos >= len(out) or out[pos] != "{":
                break
            loop_body, after_body = read_balanced(out, pos, "{", "}")
            raw_items = split_top_level(list_str, ",")
            items: list[str] = []
            if len(raw_items) >= 3 and raw_items[1] == "...":
                try:
                    a, b = float(raw_items[0]), float(raw_items[-1])
                    step = 1.0 if b >= a else -1.0
                    cur = a
                    while (cur <= b + 1e-6 if step > 0 else cur >= b - 1e-6) and len(items) < 40:
                        items.append(str(int(cur)) if abs(cur - round(cur)) < 1e-6 else str(cur))
                        cur += step
                except Exception:
                    items = [x for x in raw_items if x != "..."]
            elif len(raw_items) >= 4 and raw_items[2] == "...":
                try:
                    a, a2, b = float(raw_items[0]), float(raw_items[1]), float(raw_items[-1])
                    step = a2 - a
                    if abs(step) > 1e-6:
                        cur = a
                        while (cur <= b + 1e-6 if step > 0 else cur >= b - 1e-6) and len(items) < 40:
                            items.append(str(int(cur)) if abs(cur - round(cur)) < 1e-6 else f"{cur:.4g}")
                            cur += step
                except Exception:
                    items = [x for x in raw_items if x != "..."]
            else:
                items = raw_items

            expanded_parts: list[str] = []
            for item in items:
                vals = item.split("/") if len(var_names) > 1 else [item]
                seg = loop_body
                for vn, vv in zip(var_names, vals):
                    seg = re.sub(rf"\\{vn}\b", lambda _m, val=vv.strip(): val, seg)
                expanded_parts.append(seg)
            out = out[: m.start()] + "\n".join(expanded_parts) + out[after_body:]
        return out

    def _compute_intersection(self, n1: str, n2: str, by_names: list[str]) -> None:
        g1 = self.named_paths.get(n1)
        g2 = self.named_paths.get(n2)
        if not g1 or not g2:
            return
        pts: list[tuple[float, float]] = []
        if g1["type"] == "line" and g2["type"] == "line":
            x1, y1 = g1["p1"]
            x2, y2 = g1["p2"]
            x3, y3 = g2["p1"]
            x4, y4 = g2["p2"]
            den = (x1 - x2) * (y3 - y4) - (y1 - y2) * (x3 - x4)
            if abs(den) > 1e-9:
                px = ((x1 * y2 - y1 * x2) * (x3 - x4) - (x1 - x2) * (x3 * y4 - y3 * x4)) / den
                py = ((x1 * y2 - y1 * x2) * (y3 - y4) - (y1 - y2) * (x3 * y4 - y3 * x4)) / den
                pts.append((px, py))
        else:
            circ, line = (g1, g2) if g1["type"] == "circle" else (g2, g1)
            if circ["type"] == "circle" and line["type"] == "line":
                cx, cy = circ["center"]
                r = circ["r"]
                x1, y1 = line["p1"]
                x2, y2 = line["p2"]
                dx, dy = x2 - x1, y2 - y1
                fx, fy = x1 - cx, y1 - cy
                a = dx * dx + dy * dy
                b = 2 * (fx * dx + fy * dy)
                c = fx * fx + fy * fy - r * r
                disc = b * b - 4 * a * c
                if disc >= 0 and a > 1e-9:
                    sd = math.sqrt(disc)
                    for t in ((-b - sd) / (2 * a), (-b + sd) / (2 * a)):
                        pts.append((x1 + t * dx, y1 + t * dy))
        for name, pt in zip(by_names, pts):
            self.coords[name.strip()] = pt

    def _process_commands(self, text: str) -> None:
        idx = 0
        cleaned_chunks: list[str] = []
        while True:
            m = re.search(r"\\begin\{axis\}", text[idx:])
            if not m:
                cleaned_chunks.append(text[idx:])
                break
            cleaned_chunks.append(text[idx : idx + m.start()])
            pos = idx + m.end()
            a_opts = ""
            if pos < len(text) and text[pos] == "[":
                a_opts, pos = read_balanced(text, pos, "[", "]")
            end_m = re.search(r"\\end\{axis\}", text[pos:])
            if not end_m:
                break
            self.handle_axis(a_opts, text[pos : pos + end_m.start()])
            idx = pos + end_m.end()
        text = "".join(cleaned_chunks)

        idx = 0
        while idx < len(text):
            m_sc = re.search(r"\\begin\{scope\}", text[idx:])
            if not m_sc:
                self._run_flat(text[idx:])
                break
            self._run_flat(text[idx : idx + m_sc.start()])
            pos = idx + m_sc.end()
            s_opts = ""
            if pos < len(text) and text[pos] == "[":
                s_opts, pos = read_balanced(text, pos, "[", "]")
            depth = 1
            scan = pos
            while depth > 0:
                m_next = re.search(r"\\(begin|end)\{scope\}", text[scan:])
                if not m_next:
                    idx = len(text)
                    break
                depth += 1 if m_next.group(1) == "begin" else -1
                if depth == 0:
                    scope_body = text[pos : scan + m_next.start()]
                    idx = scan + m_next.end()
                    st = parse_style_opts(s_opts)
                    pdx, pdy, psc = self._cur_tx()
                    sdx = st["xshift"] + (st["shift"][0] if st["shift"] else 0.0)
                    sdy = st["yshift"] + (st["shift"][1] if st["shift"] else 0.0)
                    self.transform_stack.append((pdx + sdx * psc, pdy + sdy * psc, psc * st["scale"]))
                    saved_vars = dict(self.vars)
                    saved_coords = dict(self.coords)
                    self._process_commands(scope_body)
                    self.vars = saved_vars
                    self.coords = saved_coords
                    self.transform_stack.pop()
                    break
                scan += m_next.end()

    def _run_flat(self, text: str) -> None:
        text = self._expand_foreach(text)
        stmts = split_top_level(text, ";")
        for raw_stmt in stmts:
            stmt = raw_stmt.strip()
            if not stmt:
                continue
            while True:
                m_def = re.match(r"^\\def\\([A-Za-z]+)\{([^}]*)\}\s*", stmt)
                if not m_def:
                    break
                try:
                    self.vars[m_def.group(1)] = safe_eval_math(m_def.group(2), self.vars)
                except Exception:
                    pass
                stmt = stmt[m_def.end() :].strip()
            if not stmt:
                continue

            if stmt.startswith(r"\coordinate"):
                m = re.search(r"\(([^)]+)\)\s*at\s*(\(.+\))$", stmt)
                if m:
                    pt = self.parse_coord(m.group(2))
                    if pt:
                        self.coords[m.group(1).strip()] = pt
                continue

            if "name intersections" in stmt:
                m_of = re.search(r"of=([^\s,]+)\s+and\s+([^\s,}]+)", stmt)
                m_by = re.search(r"by=(?:\{([^}]+)\}|([A-Za-z0-9_]+))", stmt)
                if m_of and m_by:
                    by_str = m_by.group(1) or m_by.group(2)
                    self._compute_intersection(m_of.group(1), m_of.group(2), by_str.split(","))
                continue

            if stmt.startswith(r"\node"):
                pos = len(r"\node")
                while pos < len(stmt) and stmt[pos].isspace():
                    pos += 1
                n_opts = ""
                if pos < len(stmt) and stmt[pos] == "[":
                    n_opts, pos = read_balanced(stmt, pos, "[", "]")
                rest = stmt[pos:].strip()
                m_at = re.search(r"at\s*(\((?:\$[^$]+\$|[^)]+)\))\s*\{", rest)
                if m_at:
                    pt = self.parse_coord(m_at.group(1))
                    lbl, _ = read_balanced(rest, m_at.end() - 1, "{", "}")
                    if pt:
                        st = parse_style_opts(n_opts)
                        sx, sy = self.to_svg_pt(*pt)
                        if st["draw"] or st["fill"]:
                            txt = latex_label_to_text(lbl)
                            bw = max(24.0, len(txt) * st["font_size"] * 0.6 + 14)
                            bh = st["font_size"] * 1.8 + 8
                            rx = st["rounded_corners"] or 3.0
                            self.elements.append(
                                f'<rect x="{sx - bw/2:.1f}" y="{sy - bh/2:.1f}" width="{bw:.1f}" height="{bh:.1f}" '
                                f'rx="{rx:.1f}" fill="{st["fill"] or "#FFFFFF"}" '
                                f'stroke="{st["draw"] or "none"}" stroke-width="{st["stroke_width"]:.1f}"/>'
                            )
                            self.expand_bbox(sx - bw / 2, sy - bh / 2)
                            self.expand_bbox(sx + bw / 2, sy + bh / 2)
                        self.add_text(sx, sy, lbl, st)
                continue

            m_cmd = re.match(r"^\\(draw|filldraw|fill|shade|path)\b", stmt)
            if not m_cmd:
                continue
            cmd = m_cmd.group(1)
            pos = m_cmd.end()
            while pos < len(stmt) and stmt[pos].isspace():
                pos += 1
            opts_str = ""
            if pos < len(stmt) and stmt[pos] == "[":
                opts_str, pos = read_balanced(stmt, pos, "[", "]")
            st = parse_style_opts(opts_str)
            body = stmt[pos:].strip()

            stroke = st["draw"] or st["raw_color"] or ("#132238" if cmd in ("draw", "filldraw") else "none")
            fill = st["fill"] or (st["raw_color"] if cmd in ("fill", "filldraw") else None) or "none"
            if cmd == "fill":
                stroke = "none"
            if cmd == "shade":
                base_c = st["ball_color"] or "#C7D8EE"
                gid = f"grad-{self.fid}-{self.grad_counter}"
                self.grad_counter += 1
                self.defs.append(
                    f'<radialGradient id="{gid}" cx="35%" cy="30%" r="70%">'
                    f'<stop offset="0%" stop-color="#FFFFFF"/>'
                    f'<stop offset="100%" stop-color="{base_c}"/></radialGradient>'
                )
                fill = f"url(#{gid})"
                stroke = "none"
            if cmd == "path":
                self._register_named_path(st.get("name_path"), body)
                continue

            self._draw_path_body(cmd, body, st, stroke, fill)

    def _register_named_path(self, name: str | None, body: str) -> None:
        if not name:
            return
        m_c = re.match(r"^(\([^)]+\))\s*circle\s*\(([^)]+)\)", body)
        if m_c:
            c = self.parse_coord(m_c.group(1))
            try:
                r = safe_eval_math(m_c.group(2), self.vars)
            except Exception:
                return
            if c:
                self.named_paths[name] = {"type": "circle", "center": c, "r": r}
            return
        coords = re.findall(r"\((?:\$[^$]+\$|[^)]+)\)", body)
        if len(coords) >= 2:
            p1 = self.parse_coord(coords[0])
            p2 = self.parse_coord(coords[1])
            if p1 and p2:
                self.named_paths[name] = {"type": "line", "p1": p1, "p2": p2}

    def _draw_path_body(self, cmd: str, body: str, st: dict[str, Any], stroke: str, fill: str) -> None:
        if st.get("name_path"):
            self._register_named_path(st["name_path"], body)

        sw = st["stroke_width"]
        dash = f' stroke-dasharray="{st["dasharray"]}"' if st.get("dasharray") else ""
        op = f' opacity="{st["opacity"]:.2f}"' if st["opacity"] < 0.99 else ""
        fop = f' fill-opacity="{st["fill_opacity"]:.2f}"' if st.get("fill_opacity") is not None else ""
        m_start = f' marker-start="url(#{self.ensure_marker(stroke)})"' if st["arrow_start"] and stroke != "none" else ""
        m_end = f' marker-end="url(#{self.ensure_marker(stroke)})"' if st["arrow_end"] and stroke != "none" else ""

        m_plot = re.match(r"^plot\s*(?:\[[^\]]*\])?\s*\(\s*\\x\s*,\s*(.+?)\s*\)\s*$", body)
        if m_plot and st.get("domain"):
            d0, d1 = st["domain"]
            n_samp = st.get("samples", 60)
            y_expr = m_plot.group(1).strip()
            if y_expr.startswith("{") and y_expr.endswith("}"):
                y_expr = y_expr[1:-1].strip()
            y_expr = y_expr.replace(r"\x", "x")
            pts_svg: list[tuple[float, float]] = []
            for si in range(n_samp + 1):
                xv = d0 + (d1 - d0) * si / n_samp
                try:
                    yv = safe_eval_math(y_expr, {**self.vars, "x": xv})
                    if math.isfinite(yv) and abs(yv) < 1e4:
                        sx, sy = self.to_svg_pt(xv, yv)
                        self.expand_bbox(sx, sy, sw + 2)
                        pts_svg.append((sx, sy))
                except Exception:
                    pass
            if len(pts_svg) >= 2:
                d = "M " + " L ".join(f"{sx:.1f} {sy:.1f}" for sx, sy in pts_svg)
                self.elements.append(
                    f'<path d="{d}" fill="none" stroke="{stroke}" stroke-width="{sw:.1f}" '
                    f'stroke-linecap="round" stroke-linejoin="round"{dash}{op}{m_start}{m_end}/>'
                )
            return

        tokens: list[tuple[str, Any]] = []
        i = 0
        while i < len(body):
            if body[i].isspace():
                i += 1
                continue
            if body[i : i + 2] == "--":
                tokens.append(("op", "--"))
                i += 2
                continue
            if body[i : i + 2] == "++" and i + 2 < len(body) and body[i + 2] == "(":
                c_in, nxt = read_balanced(body, i + 2, "(", ")")
                tokens.append(("coord", f"++({c_in})"))
                i = nxt
                continue
            if body[i] == "(":
                c_in, nxt = read_balanced(body, i, "(", ")")
                tokens.append(("coord", f"({c_in})"))
                i = nxt
                continue
            m_kw = re.match(r"^(circle|arc|rectangle|ellipse|cycle|node)\b", body[i:])
            if m_kw:
                kw = m_kw.group(1)
                i += len(kw)
                while i < len(body) and body[i].isspace():
                    i += 1
                if kw == "node":
                    n_opts = ""
                    if i < len(body) and body[i] == "[":
                        n_opts, i = read_balanced(body, i, "[", "]")
                        while i < len(body) and body[i].isspace():
                            i += 1
                    n_lbl = ""
                    if i < len(body) and body[i] == "{":
                        n_lbl, i = read_balanced(body, i, "{", "}")
                    tokens.append(("node", (n_opts, n_lbl)))
                elif kw in ("circle", "arc", "ellipse"):
                    arg = ""
                    if i < len(body) and body[i] == "(":
                        arg, i = read_balanced(body, i, "(", ")")
                    elif i < len(body) and body[i] == "[":
                        arg, i = read_balanced(body, i, "[", "]")
                    tokens.append((kw, arg))
                else:
                    tokens.append((kw, None))
                continue
            i += 1

        cur_pt: tuple[float, float] | None = None
        last_seg_start: tuple[float, float] | None = None
        poly_pts: list[tuple[float, float]] = []
        closed_poly = False
        sc = self._cur_tx()[2]

        def flush_poly(close_it: bool = False) -> None:
            nonlocal poly_pts
            if len(poly_pts) >= 2:
                svg_pts = [self.to_svg_pt(*p) for p in poly_pts]
                for sx, sy in svg_pts:
                    self.expand_bbox(sx, sy, sw + 2)
                d = "M " + " L ".join(f"{sx:.1f} {sy:.1f}" for sx, sy in svg_pts)
                if close_it:
                    d += " Z"
                self.elements.append(
                    f'<path d="{d}" fill="{fill if (close_it or cmd in ("fill", "filldraw")) else "none"}" '
                    f'stroke="{stroke}" stroke-width="{sw:.1f}" stroke-linecap="round" stroke-linejoin="round"'
                    f'{dash}{op}{fop}{m_start}{m_end}/>'
                )
            poly_pts = []

        ti = 0
        while ti < len(tokens):
            tk, val = tokens[ti]
            if tk == "coord":
                pt = self.parse_coord(val, cur_pt)
                if pt is None:
                    ti += 1
                    continue
                if poly_pts and ti > 0 and tokens[ti - 1][0] == "op":
                    last_seg_start = cur_pt
                    poly_pts.append(pt)
                else:
                    flush_poly(False)
                    poly_pts = [pt]
                    last_seg_start = pt
                cur_pt = pt
            elif tk == "cycle":
                flush_poly(True)
                closed_poly = True
            elif tk == "rectangle":
                if cur_pt is not None and ti + 1 < len(tokens) and tokens[ti + 1][0] == "coord":
                    p2 = self.parse_coord(tokens[ti + 1][1], cur_pt)
                    if p2:
                        sx1, sy1 = self.to_svg_pt(*cur_pt)
                        sx2, sy2 = self.to_svg_pt(*p2)
                        rx_x, rx_y = min(sx1, sx2), min(sy1, sy2)
                        rw, rh = abs(sx2 - sx1), abs(sy2 - sy1)
                        self.expand_bbox(rx_x, rx_y, sw + 2)
                        self.expand_bbox(rx_x + rw, rx_y + rh, sw + 2)
                        rc = st["rounded_corners"]
                        self.elements.append(
                            f'<rect x="{rx_x:.1f}" y="{rx_y:.1f}" width="{rw:.1f}" height="{rh:.1f}" '
                            f'rx="{rc:.1f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.1f}"{dash}{op}{fop}/>'
                        )
                        poly_pts = []
                        cur_pt = p2
                    ti += 1
            elif tk == "circle":
                if cur_pt is not None:
                    try:
                        if " and " in val:
                            a_s, b_s = val.split(" and ", 1)
                            rx = abs(safe_eval_math(a_s, self.vars)) * sc * self.SCALE_PX
                            ry = abs(safe_eval_math(b_s, self.vars)) * sc * self.SCALE_PX
                        else:
                            rx = ry = abs(safe_eval_math(val, self.vars)) * sc * self.SCALE_PX
                        cx, cy = self.to_svg_pt(*cur_pt)
                        self.expand_bbox(cx - rx, cy - ry, sw + 2)
                        self.expand_bbox(cx + rx, cy + ry, sw + 2)
                        if abs(rx - ry) < 0.1:
                            self.elements.append(f'<circle cx="{cx:.1f}" cy="{cy:.1f}" r="{rx:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.1f}"{dash}{op}{fop}/>')
                        else:
                            self.elements.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.2f}" ry="{ry:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.1f}"{dash}{op}{fop}/>')
                    except Exception:
                        pass
                    poly_pts = []
            elif tk == "ellipse":
                if cur_pt is not None and " and " in val:
                    try:
                        a_s, b_s = val.split(" and ", 1)
                        rx = abs(safe_eval_math(a_s, self.vars)) * sc * self.SCALE_PX
                        ry = abs(safe_eval_math(b_s, self.vars)) * sc * self.SCALE_PX
                        cx, cy = self.to_svg_pt(*cur_pt)
                        self.expand_bbox(cx - rx, cy - ry, sw + 2)
                        self.expand_bbox(cx + rx, cy + ry, sw + 2)
                        self.elements.append(f'<ellipse cx="{cx:.1f}" cy="{cy:.1f}" rx="{rx:.2f}" ry="{ry:.2f}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.1f}"{dash}{op}{fop}/>')
                    except Exception:
                        pass
                    poly_pts = []
            elif tk == "arc":
                if cur_pt is not None:
                    try:
                        if "start angle" in val:
                            amap = {k.strip(): v.strip() for k, v in (p.split("=", 1) for p in split_top_level(val, ",") if "=" in p)}
                            a1 = safe_eval_math(amap.get("start angle", "0"), self.vars)
                            a2 = safe_eval_math(amap.get("end angle", "90"), self.vars)
                            rx = ry = safe_eval_math(amap.get("radius", "1"), self.vars)
                        else:
                            aparts = val.split(":")
                            a1 = safe_eval_math(aparts[0], self.vars)
                            a2 = safe_eval_math(aparts[1], self.vars)
                            if " and " in aparts[2]:
                                r1s, r2s = aparts[2].split(" and ", 1)
                                rx = safe_eval_math(r1s, self.vars)
                                ry = safe_eval_math(r2s, self.vars)
                            else:
                                rx = ry = safe_eval_math(aparts[2], self.vars)
                        cx = cur_pt[0] - rx * math.cos(math.radians(a1))
                        cy = cur_pt[1] - ry * math.sin(math.radians(a1))
                        steps = max(16, int(abs(a2 - a1) / 4))
                        if not poly_pts:
                            poly_pts.append(cur_pt)
                        for si in range(1, steps + 1):
                            ang = a1 + (a2 - a1) * si / steps
                            px = cx + rx * math.cos(math.radians(ang))
                            py = cy + ry * math.sin(math.radians(ang))
                            poly_pts.append((px, py))
                        cur_pt = (cx + rx * math.cos(math.radians(a2)), cy + ry * math.sin(math.radians(a2)))
                    except Exception:
                        pass
            elif tk == "node":
                n_opts, n_lbl = val
                nst = parse_style_opts(n_opts)
                if not nst["text_color"] and not nst["raw_color"]:
                    nst["text_color"] = stroke if stroke != "none" else (fill if fill != "none" and not fill.startswith("url(") else "#132238")
                target_pt = cur_pt
                if nst["pos_t"] is not None and last_seg_start and cur_pt:
                    t = nst["pos_t"]
                    target_pt = (
                        last_seg_start[0] + t * (cur_pt[0] - last_seg_start[0]),
                        last_seg_start[1] + t * (cur_pt[1] - last_seg_start[1]),
                    )
                if target_pt:
                    sx, sy = self.to_svg_pt(*target_pt)
                    self.add_text(sx, sy, n_lbl, nst)
            ti += 1

        if not closed_poly:
            flush_poly(False)

    def render(self) -> tuple[str | None, float, float]:
        m = re.match(r"^\s*\\begin\{tikzpicture\}\s*(\[[^\]]*\])?(.*)\\end\{tikzpicture\}\s*$", self.code, re.S)
        if not m:
            return None, 0.0, 0.0
        g_opts = m.group(1)[1:-1] if m.group(1) else ""
        body = re.sub(r"(?<!\\)%[^\n]*", "", m.group(2))
        gst = parse_style_opts(g_opts)
        self.transform_stack = [(0.0, 0.0, gst["scale"])]
        self._process_commands(body)

        if not self.elements or self.min_x == float("inf"):
            return None, 0.0, 0.0

        pad = 14.0
        vx = self.min_x - pad
        vy = self.min_y - pad
        vw = max(80.0, (self.max_x - self.min_x) + 2 * pad)
        vh = max(48.0, (self.max_y - self.min_y) + 2 * pad)
        defs_xml = f"<defs>{''.join(self.defs)}</defs>" if self.defs else ""
        svg = (
            f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{vx:.1f} {vy:.1f} {vw:.1f} {vh:.1f}" '
            f'width="{vw:.0f}" height="{vh:.0f}" role="img">\n'
            f'{defs_xml}\n'
            + "\n".join(self.elements)
            + "\n</svg>\n"
        )
        return svg, vw, vh


def _sanitize_svg(svg: str) -> str:
    svg = re.sub(r"<script\b[^>]*>.*?</script>", "", svg, flags=re.I | re.S)
    svg = re.sub(r"<foreignObject\b[^>]*>.*?</foreignObject>", "", svg, flags=re.I | re.S)
    svg = re.sub(r'\s+on[a-z]+\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]+)', "", svg, flags=re.I)
    return svg


def compile_tier1_tex(tikz_code: str, sty_name: str, latex_root: Path) -> tuple[str | None, float, float]:
    """Nivel 1: compila con pdflatex + dvisvgm/pdftocairo si están instalados."""
    allowed_stys = {
        "paes_estilo",
        "estilo_1ro_medio",
        "estilo_2do_medio",
        "estilo_3ro_medio",
        "estilo_4to_medio",
    }
    if sty_name not in allowed_stys or not shutil.which("pdflatex"):
        return None, 0.0, 0.0
    converter = "dvisvgm" if shutil.which("dvisvgm") else ("pdftocairo" if shutil.which("pdftocairo") else None)
    if not converter:
        return None, 0.0, 0.0
    import os
    tex_env = {**os.environ, "openin_any": "p", "openout_any": "p"}
    with tempfile.TemporaryDirectory() as td:
        td_path = Path(td)
        sty_src = latex_root / f"{sty_name}.sty"
        if sty_src.exists():
            shutil.copy(sty_src, td_path / f"{sty_name}.sty")
        tex_doc = (
            "\\documentclass[tikz,border=4pt]{standalone}\n"
            f"\\usepackage{{{sty_name}}}\n"
            "\\begin{document}\n"
            f"{tikz_code}\n"
            "\\end{document}\n"
        )
        (td_path / "fig.tex").write_text(tex_doc, encoding="utf-8")
        res = subprocess.run(
            ["pdflatex", "-no-shell-escape", "-interaction=nonstopmode", "-halt-on-error", "fig.tex"],
            cwd=td_path,
            env=tex_env,
            capture_output=True,
            timeout=20,
            check=False,
        )
        pdf_file = td_path / "fig.pdf"
        if res.returncode != 0 or not pdf_file.exists():
            return None, 0.0, 0.0
        svg_file = td_path / "fig.svg"
        if converter == "dvisvgm":
            subprocess.run(["dvisvgm", "--pdf", "--no-fonts", "-o", str(svg_file), str(pdf_file)], capture_output=True, timeout=15, check=False)
        else:
            subprocess.run(["pdftocairo", "-svg", str(pdf_file), str(svg_file)], capture_output=True, timeout=15, check=False)
        if not svg_file.exists():
            return None, 0.0, 0.0
        svg = _sanitize_svg(svg_file.read_text(encoding="utf-8", errors="ignore"))
        m_vb = re.search(r'viewBox="([^"]+)"', svg)
        w, h = 400.0, 260.0
        if m_vb:
            nums = [float(x) for x in m_vb.group(1).split()]
            if len(nums) == 4:
                w, h = nums[2], nums[3]
        return svg, w, h


def render_tikz_figure(
    tikz_code: str,
    sty_name: str,
    latex_root: Path,
    out_dir: Path,
) -> dict[str, Any]:
    """Renderiza un bloque tikzpicture a SVG y retorna metadatos + nivel usado."""
    digest = hashlib.sha256(f"{sty_name}\n{tikz_code}".encode("utf-8")).hexdigest()[:16]
    out_dir.mkdir(parents=True, exist_ok=True)
    svg_path = out_dir / f"{digest}.svg"

    svg_text, w, h = compile_tier1_tex(tikz_code, sty_name, latex_root)
    tier = "tier1_tex"
    if not svg_text:
        transpiler = TikzTranspiler(tikz_code, digest)
        svg_text, w, h = transpiler.render()
        tier = "tier2a_transpiler"

    if svg_text and w > 0 and h > 0:
        svg_path.write_text(svg_text, encoding="utf-8")
        return {
            "id": digest,
            "src": f"figures/{digest}.svg",
            "width": round(w),
            "height": round(h),
            "aspectRatio": round(w / h, 4),
            "tier": tier,
            "fallback": False,
        }

    return {
        "id": digest,
        "src": None,
        "width": 480,
        "height": 280,
        "aspectRatio": 1.714,
        "tier": "tier3_fallback",
        "fallback": True,
    }
