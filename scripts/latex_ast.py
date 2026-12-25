#!/usr/bin/env python3
"""Parser determinista de llaves balanceadas para 03_Fuentes_LaTeX/ -> AST JSON + KaTeX."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any, Callable

CALLOUT_DEFAULTS: dict[str, str] = {
    "estratega": "Mentalidad del Estratega PAES",
    "definicion": "Definición",
    "atajo": "Atajo y Táctica Óptima PAES",
    "demretip": "Alerta DEMRE: Trampa Frecuente",
    "puenteMdos": "Puente a PAES M2",
    "panorama": "Objetivos de Aprendizaje del Módulo",
    "procedimiento": "Procedimiento Paso a Paso",
    "ojoerror": "Error Frecuente — ¡Fíjate Bien!",
    "instrucciones": "Instrucciones de Trabajo",
    "suficienciabox": "¿Cómo responder Suficiencia de Datos? (Exclusivo PAES M2)",
}

CALLOUT_ENVS = set(CALLOUT_DEFAULTS.keys())


def strip_comments(tex: str) -> str:
    lines: list[str] = []
    for line in tex.splitlines():
        out: list[str] = []
        i = 0
        while i < len(line):
            ch = line[i]
            if ch == "\\" and i + 1 < len(line):
                out.append(line[i : i + 2])
                i += 2
                continue
            if ch == "%":
                break
            out.append(ch)
            i += 1
        lines.append("".join(out))
    return "\n".join(lines)


def skip_ws(text: str, pos: int) -> int:
    while pos < len(text) and text[pos].isspace():
        pos += 1
    return pos


def read_braced(text: str, pos: int, open_ch: str = "{", close_ch: str = "}") -> tuple[str | None, int]:
    pos = skip_ws(text, pos)
    if pos >= len(text) or text[pos] != open_ch:
        return None, pos
    depth = 0
    i = pos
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
                return text[pos + 1 : i], i + 1
        i += 1
    return text[pos + 1 :], len(text)


def find_env_end(text: str, start: int, env_name: str) -> tuple[str, int]:
    depth = 1
    pos = start
    rx = re.compile(rf"\\(begin|end)\{{{re.escape(env_name)}\}}")
    while depth > 0:
        m = rx.search(text, pos)
        if not m:
            return text[start:], len(text)
        if m.group(1) == "begin":
            depth += 1
        else:
            depth -= 1
            if depth == 0:
                return text[start : m.start()], m.end()
        pos = m.end()
    return text[start:], len(text)


def normalize_math(expr: str) -> str:
    """Limpia sintaxis LaTeX de matemática para compatibilidad estricta con KaTeX."""
    s = expr.strip()
    s = re.sub(r"\\begin\{align\*?\}", r"\\begin{aligned}", s)
    s = re.sub(r"\\end\{align\*?\}", r"\\end{aligned}", s)
    s = s.replace(r"\$", r"\text{\$}")
    # \text{\textbar} -> \text{|} (antes de convertir \textbar -> \mid)
    s = s.replace(r"\text{\textbar}", r"\text{|}")
    s = s.replace(r"\textbar", r"\mid")
    s = s.replace("—", "-")
    return s


def clean_plain_text(s: str) -> str:
    s = s.replace(r"\textbar", "|")
    s = s.replace(r"\textbackslash", "\\")
    s = s.replace(r"\&", "&")
    s = s.replace(r"\%", "%")
    s = s.replace(r"\$", "$")
    s = s.replace(r"\_", "_")
    s = s.replace(r"\#", "#")
    s = s.replace(r"\,", "\u202f")
    s = s.replace(r"\;", " ")
    s = s.replace(r"\quad", "  ")
    s = s.replace(r"\qquad", "   ")
    s = s.replace(r"\ ", " ")
    s = s.replace("~", "\u00a0")
    s = s.replace("---", "—").replace("--", "–")
    s = s.replace("``", "«").replace("''", "»")
    for cmd in (
        r"\noindent", r"\par", r"\ignorespaces", r"\hfill", r"\centering",
        r"\small", r"\footnotesize", r"\scriptsize", r"\tiny", r"\normalsize",
        r"\large", r"\Large", r"\LARGE", r"\bfseries", r"\itshape", r"\newpage",
        r"\clearpage", r"\smallskip", r"\medskip", r"\bigskip", r"\hrule",
    ):
        s = re.sub(rf"{re.escape(cmd)}\b", "", s)
    s = re.sub(r"\\vspace\*?\{[^}]*\}", "", s)
    s = re.sub(r"\\hspace\*?\{[^}]*\}", " ", s)
    s = re.sub(r"\\needspace\{[^}]*\}", "", s)
    s = re.sub(r"\\color\{[^}]*\}", "", s)
    s = re.sub(r"\\MakeUppercase\{([^{}]*)\}", lambda m: m.group(1).upper(), s)
    s = re.sub(r"\\\\(?:\[[^\]]*\])?", "\n", s)
    s = re.sub(r"[ \t]+", " ", s)
    return s


def parse_inline(text: str) -> list[dict[str, Any]]:
    """Convierte texto LaTeX inline en nodos tipados seguros (cero HTML crudo)."""
    nodes: list[dict[str, Any]] = []
    buf: list[str] = []

    def flush_text() -> None:
        if not buf:
            return
        txt = clean_plain_text("".join(buf))
        buf.clear()
        if txt:
            if nodes and nodes[-1]["type"] == "text":
                nodes[-1]["value"] += txt
            else:
                nodes.append({"type": "text", "value": txt})

    i = 0
    n = len(text)
    while i < n:
        ch = text[i]
        if ch == "\\" and i + 1 < n and text[i + 1] in "$%&_{}#\\,; ":
            buf.append(text[i : i + 2])
            i += 2
            continue
        if ch == "$":
            flush_text()
            if i + 1 < n and text[i + 1] == "$":
                end = text.find("$$", i + 2)
                if end == -1:
                    end = n
                expr = normalize_math(text[i + 2 : end])
                if expr:
                    nodes.append({"type": "math_inline", "tex": expr})
                i = end + 2
                continue
            j = i + 1
            while j < n:
                if text[j] == "\\" and j + 1 < n:
                    j += 2
                    continue
                if text[j] == "$":
                    break
                j += 1
            expr = normalize_math(text[i + 1 : j])
            if expr:
                nodes.append({"type": "math_inline", "tex": expr})
            i = j + 1
            continue
        if text[i : i + 2] == r"\(":
            flush_text()
            end = text.find(r"\)", i + 2)
            if end == -1:
                end = n
            expr = normalize_math(text[i + 2 : end])
            if expr:
                nodes.append({"type": "math_inline", "tex": expr})
            i = end + 2
            continue
        if ch == "\\":
            m = re.match(r"^\\(textbf|textit|emph|underline|texttt|etiqueta|etiquetaMdos|habilidad)\b", text[i:])
            if m:
                cmd = m.group(1)
                arg, nxt = read_braced(text, i + m.end())
                if arg is not None:
                    flush_text()
                    children = parse_inline(arg)
                    if cmd == "textbf":
                        nodes.append({"type": "bold", "children": children})
                    elif cmd in ("textit", "emph"):
                        nodes.append({"type": "italic", "children": children})
                    elif cmd == "texttt":
                        nodes.append({"type": "code", "value": inline_to_plain(children)})
                    elif cmd == "underline":
                        nodes.append({"type": "underline", "children": children})
                    else:
                        nodes.append({"type": "tag", "value": inline_to_plain(children)})
                    i = nxt
                    continue
            m_tc = re.match(r"^\\textcolor\b", text[i:])
            if m_tc:
                _, p1 = read_braced(text, i + m_tc.end())
                arg, p2 = read_braced(text, p1)
                if arg is not None:
                    flush_text()
                    nodes.extend(parse_inline(arg))
                    i = p2
                    continue
            m_cmd_skip = re.match(r"^\\(vspace\*?|hspace\*?|needspace|color)\b", text[i:])
            if m_cmd_skip:
                _, nxt = read_braced(text, i + m_cmd_skip.end())
                i = nxt
                continue
        if ch == "{":
            inner, nxt = read_braced(text, i)
            if inner is not None:
                flush_text()
                nodes.extend(parse_inline(inner))
                i = nxt
                continue
        buf.append(ch)
        i += 1
    flush_text()
    return nodes


def _math_tex_to_plain(tex: str) -> str:
    s = tex
    for a, b in (
        (r"\R", "ℝ"), (r"\Z", "ℤ"), (r"\Q", "ℚ"), (r"\N", "ℕ"), (r"\I", "𝕀"),
        (r"\mathbb{R}", "ℝ"), (r"\mathbb{Z}", "ℤ"), (r"\mathbb{Q}", "ℚ"), (r"\mathbb{N}", "ℕ"),
        (r"\sen", "sen"), (r"\cos", "cos"), (r"\tan", "tan"),
        (r"\times", "×"), (r"\cdot", "·"), (r"\leq", "≤"), (r"\le", "≤"),
        (r"\geq", "≥"), (r"\ge", "≥"), (r"\neq", "≠"), (r"\sim", "∼"), (r"\in", "∈"),
        (r"\setminus", "∖"), (r"\cup", "∪"), (r"\cap", "∩"),
        (r"\Rightarrow", "⇒"), (r"\implies", "⇒"), (r"\iff", "⇔"), (r"\to", "→"),
        (r"\alpha", "α"), (r"\beta", "β"), (r"\gamma", "γ"), (r"\pi", "π"), (r"\theta", "θ"),
        (r"\mu", "μ"), (r"\sigma", "σ"),
        (r"^\circ", "°"), (r"^{\circ}", "°"), (r"\circ", "°"),
        (r"\perp", "⊥"), (r"\parallel", "∥"), (r"\cong", "≅"),
        ("{,}", ","), (r"\%", "%"), (r"\,", " "), (r"\;", " "), (r"\quad", " "),
    ):
        s = s.replace(a, b)
    s = re.sub(r"\\arco\{([^{}]*)\}", r"⌒\1", s)
    s = re.sub(r"\\seg\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\ang\{([^{}]*)\}", r"∠\1", s)
    s = re.sub(r"\\text\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\mathrm\{([^{}]*)\}", r"\1", s)
    s = re.sub(r"\\[a-zA-Z]+", "", s)
    s = s.replace(r"\{", "{").replace(r"\}", "}")
    s = re.sub(r"[ \t]+", " ", s)
    return s.replace("{", "").replace("}", "").strip()


def inline_to_plain(nodes: list[dict[str, Any]]) -> str:
    parts: list[str] = []
    for nd in nodes:
        t = nd["type"]
        if t in ("text", "code", "tag"):
            parts.append(nd["value"])
        elif t == "math_inline":
            parts.append(_math_tex_to_plain(nd["tex"]))
        elif "children" in nd:
            parts.append(inline_to_plain(nd["children"]))
    return "".join(parts).strip()


def split_top_level_items(body: str) -> list[str]:
    items: list[str] = []
    cur: list[str] = []
    depth = 0
    i = 0
    n = len(body)
    started = False
    while i < n:
        m_env = re.match(r"\\(begin|end)\{(itemize|enumerate|opciones|opcionescols)\}", body[i:])
        if m_env:
            depth += 1 if m_env.group(1) == "begin" else -1
            cur.append(m_env.group(0))
            i += len(m_env.group(0))
            continue
        if depth == 0:
            m_it = re.match(r"\\item\b\s*(\[[^\]]*\])?", body[i:])
            if m_it:
                if started:
                    items.append("".join(cur).strip())
                cur = []
                started = True
                if m_it.group(1):
                    lbl = m_it.group(1)[1:-1].strip()
                    if lbl:
                        cur.append(f"\\textbf{{{lbl}}} ")
                i += len(m_it.group(0))
                continue
        cur.append(body[i])
        i += 1
    if started:
        items.append("".join(cur).strip())
    return items


def parse_tabular(body: str, col_spec: str) -> dict[str, Any]:
    cleaned = re.sub(r"\\(toprule|midrule|bottomrule|hline|cline\{[^}]*\}|rowcolor\{[^}]*\})", "", body)
    raw_rows: list[str] = []
    buf: list[str] = []
    depth = 0
    i = 0
    while i < len(cleaned):
        ch = cleaned[i]
        if ch == "{":
            depth += 1
        elif ch == "}":
            depth = max(0, depth - 1)
        if depth == 0 and cleaned[i : i + 2] == r"\\":
            raw_rows.append("".join(buf).strip())
            buf = []
            i += 2
            if i < len(cleaned) and cleaned[i] == "[":
                _, i = read_braced(cleaned, i, "[", "]")
            continue
        buf.append(ch)
        i += 1
    tail = "".join(buf).strip()
    if tail:
        raw_rows.append(tail)

    rows: list[list[dict[str, Any]]] = []
    for r in raw_rows:
        if not r:
            continue
        cells_raw: list[str] = []
        cbuf: list[str] = []
        cdepth = 0
        j = 0
        while j < len(r):
            if r[j] == "\\" and j + 1 < len(r):
                cbuf.append(r[j : j + 2])
                j += 2
                continue
            if r[j] == "{":
                cdepth += 1
            elif r[j] == "}":
                cdepth = max(0, cdepth - 1)
            if cdepth == 0 and r[j] == "&":
                cells_raw.append("".join(cbuf).strip())
                cbuf = []
                j += 1
                continue
            cbuf.append(r[j])
            j += 1
        cells_raw.append("".join(cbuf).strip())

        row_cells: list[dict[str, Any]] = []
        for c in cells_raw:
            colspan = 1
            m_mc = re.match(r"^\\multicolumn\{(\d+)\}\{[^}]*\}\{(.*)\}$", c, re.S)
            if m_mc:
                colspan = int(m_mc.group(1))
                c = m_mc.group(2)
            m_mr = re.match(r"^\\multirow\{[^}]*\}\{[^}]*\}\{(.*)\}$", c, re.S)
            if m_mr:
                c = m_mr.group(1)
            m_mk = re.match(r"^\\makecell(?:\[[^\]]*\])?\{(.*)\}$", c, re.S)
            if m_mk:
                c = m_mk.group(1)
            row_cells.append({"colspan": colspan, "content": parse_inline(c)})
        if row_cells:
            rows.append(row_cells)

    headers = rows[0] if rows else []
    data_rows = rows[1:] if len(rows) > 1 else []
    aligns = [ch for ch in col_spec if ch in ("l", "c", "r")]
    return {"type": "table", "align": aligns, "headers": headers, "rows": data_rows}


def parse_blocks(
    text: str,
    figure_cb: Callable[[str, str | None], dict[str, Any]],
) -> list[dict[str, Any]]:
    blocks: list[dict[str, Any]] = []
    pos = 0
    n = len(text)
    para_buf: list[str] = []

    def flush_paragraph() -> None:
        raw = "".join(para_buf).strip()
        para_buf.clear()
        if not raw:
            return
        for chunk in re.split(r"\n\s*\n+", raw):
            c = chunk.strip()
            if not c:
                continue
            inlines = parse_inline(c)
            if inlines and any(nd["type"] != "text" or nd["value"].strip() for nd in inlines):
                blocks.append({"type": "paragraph", "content": inlines})

    while pos < n:
        m_skip = re.match(
            r"\\(newpage|clearpage|smallskip|medskip|bigskip|par|noindent|hfill|centering|small|footnotesize|scriptsize|tiny)\b",
            text[pos:],
        )
        if m_skip:
            if m_skip.group(1) in ("par", "newpage", "clearpage"):
                flush_paragraph()
            pos += m_skip.end()
            continue

        m_vsp = re.match(r"\\(vspace\*?|hspace\*?|needspace)\{[^}]*\}", text[pos:])
        if m_vsp:
            pos += m_vsp.end()
            continue

        # Salto de línea LaTeX \\[4pt] (evita que \[ sea confundido con display math)
        if text[pos : pos + 2] == r"\\":
            pos += 2
            if pos < n and text[pos] == "[":
                _, pos = read_braced(text, pos, "[", "]")
            para_buf.append("\n")
            continue

        if text[pos : pos + 2] == r"\[":
            flush_paragraph()
            end = text.find(r"\]", pos + 2)
            if end == -1:
                end = n
            expr = normalize_math(text[pos + 2 : end])
            if expr:
                blocks.append({"type": "math_display", "tex": expr})
            pos = end + 2
            continue

        m_sub = re.match(r"\\(subsection\*?|seccionMuno|seccionMdos|seccion)\b", text[pos:])
        if m_sub:
            title, nxt = read_braced(text, pos + m_sub.end())
            if title is not None:
                flush_paragraph()
                blocks.append({"type": "subheading", "title": inline_to_plain(parse_inline(title))})
                pos = nxt
                continue

        m_beg = re.match(r"\\begin\{([^}]+)\}", text[pos:])
        if m_beg:
            env = m_beg.group(1)
            after_beg = pos + m_beg.end()

            if env in ("align*", "align", "equation*", "equation", "gather*", "cases"):
                flush_paragraph()
                inner, nxt = find_env_end(text, after_beg, env)
                if env == "cases":
                    tex = f"\\begin{{cases}}\n{inner.strip()}\n\\end{{cases}}"
                elif env in ("align*", "align"):
                    tex = f"\\begin{{aligned}}\n{inner.strip()}\n\\end{{aligned}}"
                elif env == "gather*":
                    tex = f"\\begin{{gathered}}\n{inner.strip()}\n\\end{{gathered}}"
                else:
                    tex = inner.strip()
                blocks.append({"type": "math_display", "tex": normalize_math(tex)})
                pos = nxt
                continue

            if env == "tikzpicture":
                flush_paragraph()
                _, nxt = find_env_end(text, after_beg, "tikzpicture")
                fig_meta = figure_cb(text[pos:nxt], None)
                blocks.append({"type": "figure", **fig_meta})
                pos = nxt
                continue

            if env == "figure":
                flush_paragraph()
                p2 = skip_ws(text, after_beg)
                if p2 < n and text[p2] == "[":
                    _, p2 = read_braced(text, p2, "[", "]")
                inner, nxt = find_env_end(text, p2, "figure")
                cap_m = re.search(r"\\caption\{", inner)
                caption = None
                if cap_m:
                    cap_raw, _ = read_braced(inner, cap_m.end() - 1)
                    if cap_raw:
                        caption = inline_to_plain(parse_inline(cap_raw))
                t_m = re.search(r"\\begin\{tikzpicture\}.*?\\end\{tikzpicture\}", inner, re.S)
                if t_m:
                    fig_meta = figure_cb(t_m.group(0), caption)
                    blocks.append({"type": "figure", **fig_meta})
                pos = nxt
                continue

            if env in ("center", "minipage"):
                flush_paragraph()
                p2 = after_beg
                if env == "minipage":
                    if skip_ws(text, p2) < n and text[skip_ws(text, p2)] == "[":
                        _, p2 = read_braced(text, p2, "[", "]")
                    _, p2 = read_braced(text, p2, "{", "}")
                inner, nxt = find_env_end(text, p2, env)
                blocks.extend(parse_blocks(inner, figure_cb))
                pos = nxt
                continue

            if env == "tabular":
                flush_paragraph()
                col_spec, p2 = read_braced(text, after_beg, "{", "}")
                inner, nxt = find_env_end(text, p2, "tabular")
                blocks.append(parse_tabular(inner, col_spec or ""))
                pos = nxt
                continue

            if env in ("itemize", "enumerate"):
                flush_paragraph()
                p2 = skip_ws(text, after_beg)
                list_opt = ""
                if p2 < n and text[p2] == "[":
                    list_opt, p2 = read_braced(text, p2, "[", "]")
                inner, nxt = find_env_end(text, p2, env)
                items_raw = split_top_level_items(inner)
                list_style = "bullet" if env == "itemize" else "decimal"
                if r"\alph" in (list_opt or ""):
                    list_style = "alpha"
                elif r"(\arabic*)" in (list_opt or ""):
                    list_style = "paren_num"
                elif r"\Roman" in (list_opt or ""):
                    list_style = "roman"
                blocks.append({
                    "type": "list",
                    "ordered": env == "enumerate",
                    "listStyle": list_style,
                    "items": [parse_blocks(it, figure_cb) for it in items_raw],
                })
                pos = nxt
                continue

            if env in CALLOUT_ENVS:
                flush_paragraph()
                p2 = skip_ws(text, after_beg)
                title = CALLOUT_DEFAULTS[env]
                if env in ("definicion", "puenteMdos"):
                    arg, p2 = read_braced(text, p2, "{", "}")
                    if arg:
                        clean_t = inline_to_plain(parse_inline(arg))
                        title = f"Puente a PAES M2 — {clean_t}" if env == "puenteMdos" else clean_t
                elif p2 < n and text[p2] == "[":
                    arg, p2 = read_braced(text, p2, "[", "]")
                    if arg:
                        title = inline_to_plain(parse_inline(arg))
                inner, nxt = find_env_end(text, p2, env)
                blocks.append({
                    "type": "callout",
                    "variant": env,
                    "title": title,
                    "blocks": parse_blocks(inner, figure_cb),
                })
                pos = nxt
                continue

            if env == "ejemplo":
                flush_paragraph()
                arg, p2 = read_braced(text, after_beg, "{", "}")
                inner, nxt = find_env_end(text, p2, "ejemplo")
                blocks.append({
                    "type": "example",
                    "title": inline_to_plain(parse_inline(arg or "Ejemplo resuelto")),
                    "blocks": parse_blocks(inner, figure_cb),
                })
                pos = nxt
                continue

            inner, nxt = find_env_end(text, after_beg, env)
            blocks.extend(parse_blocks(inner, figure_cb))
            pos = nxt
            continue

        para_buf.append(text[pos])
        pos += 1

    flush_paragraph()
    return blocks


def extract_document_body(tex: str) -> tuple[str, str]:
    m_sty = re.search(
        r"\\usepackage\{(?:[^}]*/)?(paes_estilo|estilo_1ro_medio|estilo_2do_medio|estilo_3ro_medio|estilo_4to_medio)\}",
        tex,
    )
    sty = m_sty.group(1) if m_sty else "paes_estilo"
    tex = strip_comments(tex)
    m_doc = re.search(r"\\begin\{document\}(.*)\\end\{document\}", tex, re.S)
    return sty, (m_doc.group(1) if m_doc else tex)


def extract_portada(body: str) -> tuple[dict[str, str], str]:
    m = re.search(r"\\portada(?:Muno|Mdos)?", body)
    if not m:
        return {"kicker": "", "title": "", "subtitle": ""}, body
    p = m.end()
    a1, p = read_braced(body, p)
    a2, p = read_braced(body, p)
    a3, p = read_braced(body, p)
    meta = {
        "kicker": inline_to_plain(parse_inline(a1 or "")),
        "title": inline_to_plain(parse_inline(a2 or "")),
        "subtitle": inline_to_plain(parse_inline(a3 or "")),
    }
    return meta, body[: m.start()] + body[p:]


def slugify(s: str) -> str:
    s = s.lower()
    for a, b in [("á", "a"), ("é", "e"), ("í", "i"), ("ó", "o"), ("ú", "u"), ("ñ", "n")]:
        s = s.replace(a, b)
    s = re.sub(r"[^a-z0-9]+", "-", s).strip("-")
    return s or "seccion"


def parse_lesson_tex(
    tex_path: Path,
    figure_cb: Callable[[str, str | None, str], dict[str, Any]],
) -> dict[str, Any]:
    raw = tex_path.read_text(encoding="utf-8", errors="replace")
    sty, body = extract_document_body(raw)
    portada, body = extract_portada(body)

    sec_rx = re.compile(r"\\seccion(?:Muno|Mdos)?\b")
    matches = list(sec_rx.finditer(body))
    sections: list[dict[str, Any]] = []
    intro_blocks: list[dict[str, Any]] = []

    def cb(tikz_code: str, caption: str | None) -> dict[str, Any]:
        return figure_cb(tikz_code, caption, sty)

    if not matches:
        sections.append({
            "id": "contenido",
            "title": portada["title"] or "Contenido",
            "blocks": parse_blocks(body, cb),
        })
    else:
        pre = body[: matches[0].start()].strip()
        if pre:
            intro_blocks = parse_blocks(pre, cb)
        used_slugs: dict[str, int] = {}
        for idx, m in enumerate(matches):
            sec_title_raw, content_start = read_braced(body, m.end())
            content_end = matches[idx + 1].start() if idx + 1 < len(matches) else len(body)
            sec_title = inline_to_plain(parse_inline(sec_title_raw or f"Sección {idx + 1}"))
            base_slug = slugify(sec_title)
            cnt = used_slugs.get(base_slug, 0) + 1
            used_slugs[base_slug] = cnt
            slug = base_slug if cnt == 1 else f"{base_slug}-{cnt}"
            sections.append({"id": slug, "title": sec_title, "blocks": parse_blocks(body[content_start:content_end], cb)})

    return {
        "sty": sty,
        "kicker": portada["kicker"],
        "title": portada["title"],
        "subtitle": portada["subtitle"],
        "introBlocks": intro_blocks,
        "sections": sections,
    }


def normalize_skill(raw_skill: str) -> str:
    s = raw_skill.strip().lower()
    if "model" in s:
        return "Modelar"
    if "repres" in s:
        return "Representar"
    if "argum" in s:
        return "Argumentar"
    if "resolv" in s:
        return "Resolver problemas"
    if "mecan" in s:
        return "Mecanización"
    return "Resolver problemas"


def parse_guide_and_solution(
    guide_path: Path,
    solution_path: Path,
    figure_cb: Callable[[str, str | None, str], dict[str, Any]],
) -> dict[str, Any]:
    g_raw = guide_path.read_text(encoding="utf-8", errors="replace")
    sty, g_body = extract_document_body(g_raw)
    g_portada, g_body = extract_portada(g_body)

    def cb(tikz_code: str, caption: str | None) -> dict[str, Any]:
        return figure_cb(tikz_code, caption, sty)

    first_q = re.search(r"\\pregunta(?:Mdos)?\b", g_body)
    pre_body = g_body[: first_q.start()] if first_q else ""
    # Eliminar encabezados \seccion* del preámbulo de guía (se muestran por pregunta)
    pre_body = re.sub(r"\\seccion(?:Muno|Mdos)?\{[^{}]*\}", "", pre_body)
    intro_blocks = parse_blocks(pre_body, cb) if pre_body.strip() else []

    sec_positions: list[tuple[int, str]] = []
    for sm in re.finditer(r"\\seccion(?:Muno|Mdos)?\b", g_body):
        stitle, _ = read_braced(g_body, sm.end())
        sec_positions.append((sm.start(), inline_to_plain(parse_inline(stitle or ""))))

    q_rx = re.compile(r"\\pregunta(?:Mdos)?\b")
    q_matches = list(q_rx.finditer(g_body))
    questions: list[dict[str, Any]] = []

    for idx, qm in enumerate(q_matches):
        qnum_raw, p1 = read_braced(g_body, qm.end())
        qmeta_raw, p2 = read_braced(g_body, p1)
        q_end = q_matches[idx + 1].start() if idx + 1 < len(q_matches) else len(g_body)
        q_chunk = g_body[p2:q_end]
        m_next_sec = re.search(r"\\seccion(?:Muno|Mdos)?\b", q_chunk)
        if m_next_sec:
            q_chunk = q_chunk[: m_next_sec.start()]

        sec_label = ""
        for spos, stit in sec_positions:
            if spos < qm.start():
                sec_label = stit

        qnum = int(re.sub(r"[^0-9]", "", qnum_raw or str(idx + 1)))
        raw_meta = inline_to_plain(parse_inline(qmeta_raw or ""))

        question_type = "open_ended"
        options: list[dict[str, Any]] = []
        prompt_latex = q_chunk

        if r"\opcionesSuficiencia" in q_chunk:
            question_type = "data_sufficiency"
            prompt_latex = q_chunk.replace(r"\opcionesSuficiencia", "")
            options = [
                {"key": "A", "content": parse_inline("(1) por sí sola")},
                {"key": "B", "content": parse_inline("(2) por sí sola")},
                {"key": "C", "content": parse_inline("Ambas juntas, (1) y (2)")},
                {"key": "D", "content": parse_inline("Cada una por sí sola, (1) ó (2)")},
                {"key": "E", "content": parse_inline("Se requiere información adicional")},
            ]
        else:
            m_opt = re.search(r"\\begin\{(opcionescols|opciones)\}", q_chunk)
            if m_opt:
                env_o = m_opt.group(1)
                o_start = m_opt.end()
                if env_o == "opcionescols" and skip_ws(q_chunk, o_start) < len(q_chunk) and q_chunk[skip_ws(q_chunk, o_start)] == "[":
                    _, o_start = read_braced(q_chunk, o_start, "[", "]")
                o_inner, o_end = find_env_end(q_chunk, o_start, env_o)
                items = split_top_level_items(o_inner)
                letters = ["A", "B", "C", "D", "E"]
                for oi, item_txt in enumerate(items[:5]):
                    options.append({"key": letters[oi], "content": parse_inline(item_txt)})
                question_type = "multiple_choice"
                prompt_latex = (q_chunk[: m_opt.start()] + "\n" + q_chunk[o_end:]).strip()

        questions.append({
            "number": qnum,
            "section": sec_label,
            "rawMeta": raw_meta,
            "questionType": question_type,
            "promptBlocks": parse_blocks(prompt_latex, cb),
            "options": options,
            "hasGraphLetters": bool(re.search(r"\{A\)\}", q_chunk) and re.search(r"\{D\)\}", q_chunk)),
        })

    s_raw = solution_path.read_text(encoding="utf-8", errors="replace")
    s_sty, s_body = extract_document_body(s_raw)

    def scb(tikz_code: str, caption: str | None) -> dict[str, Any]:
        return figure_cb(tikz_code, caption, s_sty)

    master_keys: dict[int, str] = {}
    m_tab = re.search(r"\\begin\{tabular\}", s_body)
    if m_tab:
        _col_spec, t_start = read_braced(s_body, m_tab.end())
        tab_inner, _t_end = find_env_end(s_body, t_start, "tabular")
        tab_text = re.sub(r"\\(toprule|midrule|bottomrule|hline)", "", tab_inner)
        rows = [r.strip() for r in tab_text.split(r"\\") if r.strip()]
        pending_nums: list[int | None] = []
        for row in rows:
            cells = [inline_to_plain(parse_inline(c)).strip() for c in row.split("&")]
            if any(re.fullmatch(r"\d+", c) for c in cells) and not any(re.fullmatch(r"[A-E]", c) for c in cells):
                pending_nums = [int(c) if re.fullmatch(r"\d+", c) else None for c in cells]
            elif pending_nums and any(re.fullmatch(r"[A-E]", c) for c in cells):
                for num, ans in zip(pending_nums, cells):
                    if num is not None and re.fullmatch(r"[A-E]", ans):
                        master_keys[num] = ans
                pending_nums = []

    sol_map: dict[int, dict[str, Any]] = {}
    sol_rx = re.compile(r"\\begin\{(solucionMdos|solucion)\}")
    s_pos = 0
    while True:
        sm = sol_rx.search(s_body, s_pos)
        if not sm:
            break
        env_s = sm.group(1)
        p = sm.end()
        snum_raw, p = read_braced(s_body, p)
        sans_raw, p = read_braced(s_body, p)
        s_inner, s_end = find_env_end(s_body, p, env_s)
        s_pos = s_end

        snum = int(re.sub(r"[^0-9]", "", snum_raw or "0"))
        skill_raw = ""
        source_raw = ""
        m_ms = re.search(r"\\metadatosol\b", s_inner)
        if m_ms:
            sk, mp = read_braced(s_inner, m_ms.end())
            src, mp2 = read_braced(s_inner, mp)
            skill_raw = inline_to_plain(parse_inline(sk or ""))
            source_raw = inline_to_plain(parse_inline(src or ""))
            s_inner = (s_inner[: m_ms.start()] + s_inner[mp2:]).strip()

        ans_clean = inline_to_plain(parse_inline(sans_raw or "")).strip()
        sol_map[snum] = {
            "answerRaw": sans_raw or "",
            "answerPlain": ans_clean,
            "answerInline": parse_inline(sans_raw or ""),
            "skillRaw": skill_raw,
            "skill": normalize_skill(skill_raw),
            "source": source_raw,
            "blocks": parse_blocks(s_inner, scb),
        }

    mismatches: list[str] = []
    for q in questions:
        num = q["number"]
        sol = sol_map.get(num)
        if not sol:
            mismatches.append(f"{guide_path.name} P{num}: falta solución en {solution_path.name}")
            continue
        ans_letter = sol["answerPlain"] if re.fullmatch(r"[A-E]", sol["answerPlain"]) else None
        if q["questionType"] == "open_ended" and ans_letter in ("A", "B", "C", "D") and q["hasGraphLetters"]:
            q["questionType"] = "graph_choice"
            q["options"] = [
                {"key": "A", "content": [{"type": "text", "value": "Gráfica A"}]},
                {"key": "B", "content": [{"type": "text", "value": "Gráfica B"}]},
                {"key": "C", "content": [{"type": "text", "value": "Gráfica C"}]},
                {"key": "D", "content": [{"type": "text", "value": "Gráfica D"}]},
            ]
        if ans_letter and num in master_keys and master_keys[num] != ans_letter:
            mismatches.append(
                f"{solution_path.name} P{num}: clave en solucion ({ans_letter}) != tabla maestra ({master_keys[num]})"
            )
        skill = sol["skill"]
        if not sol["skillRaw"] and q["rawMeta"]:
            skill = normalize_skill(q["rawMeta"])
        q["correctAnswer"] = ans_letter
        q["solutionSummary"] = sol["answerInline"]
        q["skill"] = skill
        q["skillDetail"] = sol["skillRaw"] or q["rawMeta"]
        q["source"] = sol["source"]
        q["solutionBlocks"] = sol["blocks"]
        del q["hasGraphLetters"]

    if mismatches:
        raise ValueError("Errores de consistencia guía/solucionario:\n  " + "\n  ".join(mismatches))

    return {
        "sty": sty,
        "kicker": g_portada["kicker"],
        "title": g_portada["title"],
        "subtitle": g_portada["subtitle"],
        "introBlocks": intro_blocks,
        "questions": questions,
    }
