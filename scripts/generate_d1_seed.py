#!/usr/bin/env python3
"""Genera un archivo SQL determinista e idempotente para poblar `exercise_bank` en Cloudflare D1.

Lee `web/public/content/manifest.json` y `web/public/content/modules/*.json` y produce
sentencias `INSERT OR IGNORE INTO exercise_bank (...) VALUES (...);` compatibles con
`wrangler d1 execute` (sin `BEGIN`/`COMMIT` explícitos y con escape SQLite estricto).
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import unicodedata
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
DEFAULT_CONTENT_DIR = ROOT / "web" / "public" / "content"
DEFAULT_OUT_PATH = ROOT / "api" / "seed" / "seed_exercises.sql"

VALID_QUESTION_TYPES = {
    "multiple_choice",
    "data_sufficiency",
    "graph_choice",
    "open_ended",
}
VALID_CORRECT_ANSWERS = {"A", "B", "C", "D", "E"}

EXERCISE_BANK_COLUMNS = (
    "id",
    "module_id",
    "track_id",
    "axis_id",
    "oa_codes_json",
    "skill",
    "question_type",
    "difficulty",
    "question_number",
    "section_label",
    "prompt_latex",
    "prompt_blocks_json",
    "options_json",
    "correct_answer",
    "solution_summary_latex",
    "solution_blocks_json",
    "distractor_errors_json",
    "tags_json",
    "source_origin",
    "source_label",
    "parent_exercise_id",
    "status",
    "verified_by_python",
    "search_text",
    "created_by",
    "created_at",
    "updated_at",
)


def sanitize_str(text: str) -> str:
    """Elimina bytes nulos y normaliza saltos de línea CRLF -> LF."""
    return text.replace("\x00", "").replace("\r\n", "\n").replace("\r", "\n")


def sql_literal(value: str | int | float | bool | None) -> str:
    """Convierte un valor escalar de Python a literal SQLite seguro."""
    if value is None:
        return "NULL"
    if isinstance(value, bool):
        return "1" if value else "0"
    if isinstance(value, (int, float)):
        return str(value)
    cleaned = sanitize_str(str(value))
    escaped = cleaned.replace("'", "''")
    return f"'{escaped}'"


def strip_accents(text: str) -> str:
    """Remueve tildes/diacríticos para búsqueda normalizada e inferencias."""
    norm = unicodedata.normalize("NFKD", sanitize_str(text))
    return "".join(ch for ch in norm if not unicodedata.combining(ch))


def slug_tag(text: str) -> str:
    """Normaliza una etiqueta a minúsculas sin tildes y con guiones simples."""
    ascii_low = strip_accents(text).lower().strip()
    slug = re.sub(r"[^a-z0-9]+", "-", ascii_low).strip("-")
    return slug


def inline_nodes_to_latex(nodes: list[dict[str, Any]] | None) -> str:
    """Reconstruye texto/LaTeX limpio desde `InlineNode[]` preservando `$...$`."""
    if not nodes:
        return ""
    parts: list[str] = []
    for node in nodes:
        if not isinstance(node, dict):
            continue
        ntype = node.get("type")
        if ntype == "text":
            parts.append(str(node.get("value", "")))
        elif ntype == "math_inline":
            tex = str(node.get("tex", "")).strip()
            parts.append(f"${tex}$" if tex else "")
        elif ntype == "bold":
            inner = inline_nodes_to_latex(node.get("children"))
            parts.append(f"**{inner}**" if inner else "")
        elif ntype == "italic":
            inner = inline_nodes_to_latex(node.get("children"))
            parts.append(f"*{inner}*" if inner else "")
        elif ntype == "underline":
            parts.append(inline_nodes_to_latex(node.get("children")))
        elif ntype == "code":
            val = str(node.get("value", ""))
            parts.append(f"`{val}`" if val else "")
        elif ntype == "tag":
            val = str(node.get("value", "")).strip()
            parts.append(f"[{val}]" if val else "")
    return sanitize_str("".join(parts))


def inline_nodes_to_plain(nodes: list[dict[str, Any]] | None) -> str:
    """Extrae texto plano legible desde `InlineNode[]` para `search_text`."""
    if not nodes:
        return ""
    parts: list[str] = []
    for node in nodes:
        if not isinstance(node, dict):
            continue
        ntype = node.get("type")
        if ntype == "text":
            parts.append(str(node.get("value", "")))
        elif ntype == "math_inline":
            parts.append(f" {node.get('tex', '')} ")
        elif ntype in ("bold", "italic", "underline"):
            parts.append(inline_nodes_to_plain(node.get("children")))
        elif ntype in ("code", "tag"):
            parts.append(f" {node.get('value', '')} ")
    return sanitize_str("".join(parts))


def blocks_to_latex(blocks: list[dict[str, Any]] | None) -> str:
    """Reconstruye texto/LaTeX limpio desde `ContentBlock[]` preservando `$...$` y `$$...$$`."""
    if not blocks:
        return ""
    chunks: list[str] = []
    for block in blocks:
        if not isinstance(block, dict):
            continue
        btype = block.get("type")
        if btype == "paragraph":
            txt = inline_nodes_to_latex(block.get("content")).strip()
            if txt:
                chunks.append(txt)
        elif btype == "math_display":
            tex = sanitize_str(str(block.get("tex", ""))).strip()
            if tex:
                chunks.append(f"$${tex}$$")
        elif btype == "subheading":
            title = sanitize_str(str(block.get("title", ""))).strip()
            if title:
                chunks.append(f"### {title}")
        elif btype in ("callout", "example"):
            label = block.get("variant") if btype == "callout" else "ejemplo"
            title = sanitize_str(str(block.get("title", ""))).strip()
            header = f"[{label}: {title}]" if title else f"[{label}]"
            inner = blocks_to_latex(block.get("blocks")).strip()
            chunks.append(f"{header}\n{inner}" if inner else header)
        elif btype == "list":
            ordered = bool(block.get("ordered"))
            style = str(block.get("listStyle", ""))
            items = block.get("items") or []
            rendered_items: list[str] = []
            for idx, item_blocks in enumerate(items, start=1):
                item_txt = blocks_to_latex(item_blocks).strip().replace("\n", " ")
                if not item_txt:
                    continue
                if style == "paren_num":
                    prefix = f"({idx})"
                elif ordered:
                    prefix = f"{idx}."
                else:
                    prefix = "-"
                rendered_items.append(f"{prefix} {item_txt}")
            if rendered_items:
                chunks.append("\n".join(rendered_items))
        elif btype == "table":
            rows_out: list[str] = []
            headers = block.get("headers") or []
            if headers:
                h_cells = [
                    inline_nodes_to_latex(cell.get("content")).strip()
                    for cell in headers
                    if isinstance(cell, dict)
                ]
                rows_out.append("| " + " | ".join(h_cells) + " |")
            for row in block.get("rows") or []:
                if not isinstance(row, list):
                    continue
                r_cells = [
                    inline_nodes_to_latex(cell.get("content")).strip()
                    for cell in row
                    if isinstance(cell, dict)
                ]
                rows_out.append("| " + " | ".join(r_cells) + " |")
            if rows_out:
                chunks.append("\n".join(rows_out))
        elif btype == "figure":
            caption = sanitize_str(str(block.get("caption") or "")).strip()
            ref = caption or str(block.get("src") or block.get("id") or "figura")
            chunks.append(f"[Figura: {ref}]")
    return sanitize_str("\n\n".join(chunks)).strip()


def blocks_to_plain(blocks: list[dict[str, Any]] | None) -> str:
    """Extrae texto plano desde `ContentBlock[]` para indexación en `search_text`."""
    if not blocks:
        return ""
    parts: list[str] = []
    for block in blocks:
        if not isinstance(block, dict):
            continue
        btype = block.get("type")
        if btype == "paragraph":
            parts.append(inline_nodes_to_plain(block.get("content")))
        elif btype == "math_display":
            parts.append(str(block.get("tex", "")))
        elif btype == "subheading":
            parts.append(str(block.get("title", "")))
        elif btype in ("callout", "example"):
            parts.append(str(block.get("title", "")))
            parts.append(blocks_to_plain(block.get("blocks")))
        elif btype == "list":
            for item_blocks in block.get("items") or []:
                parts.append(blocks_to_plain(item_blocks))
        elif btype == "table":
            for cell in block.get("headers") or []:
                if isinstance(cell, dict):
                    parts.append(inline_nodes_to_plain(cell.get("content")))
            for row in block.get("rows") or []:
                if isinstance(row, list):
                    for cell in row:
                        if isinstance(cell, dict):
                            parts.append(inline_nodes_to_plain(cell.get("content")))
        elif btype == "figure":
            if block.get("caption"):
                parts.append(str(block.get("caption")))
    return sanitize_str(" ".join(p for p in parts if p))


def infer_difficulty(question: dict[str, Any], module_meta: dict[str, Any]) -> str:
    """Infiere dificultad ('basica' | 'media' | 'alta') por metadatos, tipo, sección y simulacro."""
    raw_meta = str(question.get("rawMeta") or "")
    section = str(question.get("section") or question.get("sectionLabel") or "")
    skill = str(question.get("skill") or "")
    qtype = str(question.get("questionType") or "multiple_choice")
    qnum = int(question.get("number") or 1)
    kind = str(module_meta.get("kind") or "module")
    track_id = str(module_meta.get("trackId") or "")

    hint = strip_accents(f"{raw_meta} {section}").lower()

    if any(tok in hint for tok in ("avanzad", "desafio", "complej", "olimpiada", "nivel 3", "dificil")):
        return "alta"
    if re.search(r"\balta\b", hint):
        return "alta"
    if any(tok in hint for tok in ("basic", "inicial", "aplicacion directa", "mecanizacion", "nivel 1")):
        return "basica"
    if any(tok in hint for tok in ("intermedi", "nivel 2")):
        return "media"

    if qtype == "data_sufficiency":
        return "alta"
    if kind in ("simulacro", "extra"):
        if qnum > 20 or (track_id == "paes-m2" and strip_accents(skill).lower() in ("argumentar", "modelar")):
            return "alta"
        return "media"
    if strip_accents(skill).lower() == "mecanizacion":
        return "basica"
    if track_id == "paes-m2" and strip_accents(skill).lower() == "argumentar":
        return "alta"
    return "media"


def build_tags(
    question: dict[str, Any],
    module_meta: dict[str, Any],
    difficulty: str,
) -> list[str]:
    """Construye lista determinista y sin duplicados de tags normalizados."""
    candidates: list[str] = [
        str(module_meta.get("trackId") or ""),
        str(module_meta.get("axisId") or ""),
        str(module_meta.get("kind") or ""),
        str(question.get("skill") or ""),
        str(question.get("questionType") or ""),
        difficulty,
    ]
    for oa in module_meta.get("oas") or []:
        candidates.append(str(oa))
    if question.get("skillDetail"):
        candidates.append(str(question["skillDetail"]))

    seen: set[str] = set()
    tags: list[str] = []
    for raw in candidates:
        tag = slug_tag(raw)
        if tag and tag not in seen:
            seen.add(tag)
            tags.append(tag)
    return tags


def build_search_text(
    question: dict[str, Any],
    module_meta: dict[str, Any],
    section_label: str,
    source_label: str,
) -> str:
    """Genera texto plano en minúsculas sin acentos para consultas rápidas con `LIKE`."""
    options_plain = " ".join(
        f"{opt.get('key', '')} {inline_nodes_to_plain(opt.get('content'))}"
        for opt in (question.get("options") or [])
        if isinstance(opt, dict)
    )
    oas_plain = " ".join(str(oa) for oa in (module_meta.get("oas") or []))
    pieces = [
        str(module_meta.get("id") or ""),
        str(module_meta.get("trackId") or ""),
        str(module_meta.get("axisId") or ""),
        str(module_meta.get("code") or ""),
        str(module_meta.get("title") or ""),
        oas_plain,
        str(question.get("skill") or ""),
        str(question.get("skillDetail") or ""),
        str(question.get("questionType") or ""),
        section_label,
        source_label,
        blocks_to_plain(question.get("promptBlocks")),
        options_plain,
        inline_nodes_to_plain(question.get("solutionSummary")),
        blocks_to_plain(question.get("solutionBlocks")),
    ]
    normalized = strip_accents(" ".join(pieces)).lower()
    return re.sub(r"\s+", " ", normalized).strip()


def question_to_row(
    question: dict[str, Any],
    module_meta: dict[str, Any],
    fallback_index: int,
    seen_ids: set[str],
) -> dict[str, Any]:
    """Convierte un `QuestionItem` y metadatos del módulo en fila para `exercise_bank`."""
    module_id = str(module_meta["id"]).strip()
    track_id = str(module_meta["trackId"]).strip()
    axis_id = str(module_meta["axisId"]).strip()
    oas = [sanitize_str(str(oa)).strip() for oa in (module_meta.get("oas") or []) if str(oa).strip()]

    raw_number = question.get("number")
    number = int(raw_number) if isinstance(raw_number, int) and raw_number > 0 else fallback_index

    base_id = f"seed-{module_id}-q{number:03d}"
    ex_id = base_id
    dup_counter = 2
    while ex_id in seen_ids:
        ex_id = f"{base_id}-dup{dup_counter}"
        dup_counter += 1
    seen_ids.add(ex_id)

    raw_qtype = str(question.get("questionType") or "multiple_choice").strip()
    qtype = raw_qtype if raw_qtype in VALID_QUESTION_TYPES else "multiple_choice"

    skill = sanitize_str(str(question.get("skill") or "Resolver problemas")).strip() or "Resolver problemas"
    difficulty = infer_difficulty(question, module_meta)
    section_label = sanitize_str(
        str(question.get("section") or question.get("sectionLabel") or "")
    ).strip()

    prompt_blocks = question.get("promptBlocks") if isinstance(question.get("promptBlocks"), list) else []
    options = question.get("options") if isinstance(question.get("options"), list) else []
    solution_summary = question.get("solutionSummary") if isinstance(question.get("solutionSummary"), list) else []
    solution_blocks = question.get("solutionBlocks") if isinstance(question.get("solutionBlocks"), list) else []

    prompt_latex = blocks_to_latex(prompt_blocks)
    if not prompt_latex:
        prompt_latex = f"Pregunta {number} ({module_id})"

    solution_summary_latex = inline_nodes_to_latex(solution_summary).strip()

    raw_correct = question.get("correctAnswer")
    correct_norm = str(raw_correct).strip().upper() if isinstance(raw_correct, str) else ""
    correct_answer: str | None = correct_norm if correct_norm in VALID_CORRECT_ANSWERS else None

    raw_source = sanitize_str(str(question.get("source") or "")).strip()
    raw_meta = sanitize_str(str(question.get("rawMeta") or "")).strip()
    source_label = raw_source if raw_source else raw_meta

    tags = build_tags(question, module_meta, difficulty)
    search_text = build_search_text(question, module_meta, section_label, source_label)

    compact_json = lambda obj: sanitize_str(json.dumps(obj, ensure_ascii=False, separators=(",", ":")))

    return {
        "id": ex_id,
        "module_id": module_id,
        "track_id": track_id,
        "axis_id": axis_id,
        "oa_codes_json": compact_json(oas),
        "skill": skill,
        "question_type": qtype,
        "difficulty": difficulty,
        "question_number": number,
        "section_label": section_label,
        "prompt_latex": prompt_latex,
        "prompt_blocks_json": compact_json(prompt_blocks),
        "options_json": compact_json(options),
        "correct_answer": correct_answer,
        "solution_summary_latex": solution_summary_latex,
        "solution_blocks_json": compact_json(solution_blocks),
        "distractor_errors_json": "{}",
        "tags_json": compact_json(tags),
        "source_origin": "seed",
        "source_label": source_label,
        "parent_exercise_id": None,
        "status": "published",
        "verified_by_python": 0,
        "search_text": search_text,
        "created_by": None,
    }


def row_to_insert_sql(row: dict[str, Any]) -> str:
    """Serializa una fila de `exercise_bank` como `INSERT OR IGNORE` sin transacciones explícitas."""
    cols_sql = ", ".join(EXERCISE_BANK_COLUMNS)
    value_exprs: list[str] = []
    for col in EXERCISE_BANK_COLUMNS:
        if col in ("created_at", "updated_at"):
            value_exprs.append("datetime('now')")
        else:
            value_exprs.append(sql_literal(row.get(col)))
    vals_sql = ", ".join(value_exprs)
    return f"INSERT OR IGNORE INTO exercise_bank ({cols_sql}) VALUES ({vals_sql});"


def generate_seed(content_dir: Path, out_path: Path) -> dict[str, int]:
    """Lee `manifest.json` y `modules/*.json`, escribe el archivo SQL y retorna estadísticas."""
    manifest_path = content_dir / "manifest.json"
    if not manifest_path.exists():
        raise FileNotFoundError(f"No se encontró manifest.json en: {manifest_path}")

    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    modules_list = manifest.get("modules")
    if not isinstance(modules_list, list):
        raise ValueError(f"Formato inválido en {manifest_path}: falta lista 'modules'")

    modules_dir = content_dir / "modules"
    seen_ids: set[str] = set()
    sql_lines: list[str] = [
        "-- Paidago — Seed determinista e idempotente para exercise_bank (Cloudflare D1)",
        "-- Generado automáticamente por scripts/generate_d1_seed.py (sin BEGIN/COMMIT para D1)",
        "",
    ]

    modules_processed = 0
    exercises_generated = 0

    for manifest_mod in modules_list:
        if not isinstance(manifest_mod, dict):
            continue
        if manifest_mod.get("status") != "published":
            continue
        module_id = str(manifest_mod.get("id") or "").strip()
        if not module_id:
            continue

        mod_file = modules_dir / f"{module_id}.json"
        if not mod_file.exists():
            continue

        mod_data = json.loads(mod_file.read_text(encoding="utf-8"))
        if mod_data.get("status", "published") != "published":
            continue

        practice = mod_data.get("practice")
        questions = practice.get("questions") if isinstance(practice, dict) else None
        modules_processed += 1
        if not isinstance(questions, list) or not questions:
            continue

        module_meta = {
            "id": module_id,
            "trackId": mod_data.get("trackId") or manifest_mod.get("trackId") or "paes-m1",
            "axisId": mod_data.get("axisId") or manifest_mod.get("axisId") or "numeros",
            "code": mod_data.get("code") or manifest_mod.get("code") or "",
            "title": mod_data.get("title") or manifest_mod.get("title") or "",
            "oas": mod_data.get("oas") if mod_data.get("oas") is not None else (manifest_mod.get("oas") or []),
            "kind": mod_data.get("kind") or manifest_mod.get("kind") or "module",
        }

        sql_lines.append(f"-- Módulo: {module_id} ({len(questions)} ejercicios)")
        for idx, question in enumerate(questions, start=1):
            if not isinstance(question, dict):
                continue
            row = question_to_row(question, module_meta, idx, seen_ids)
            sql_lines.append(row_to_insert_sql(row))
            exercises_generated += 1
        sql_lines.append("")

    sql_content = "\n".join(sql_lines).rstrip() + "\n"
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_bytes = sql_content.encode("utf-8")
    out_path.write_bytes(out_bytes)

    return {
        "modules_processed": modules_processed,
        "exercises_generated": exercises_generated,
        "sql_bytes": len(out_bytes),
    }


def parse_args(argv: list[str] | None = None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Genera el seed SQL determinista de exercise_bank para Cloudflare D1."
    )
    parser.add_argument(
        "--content-dir",
        type=Path,
        default=DEFAULT_CONTENT_DIR,
        help=f"Directorio con manifest.json y modules/*.json (default: {DEFAULT_CONTENT_DIR})",
    )
    parser.add_argument(
        "--out",
        type=Path,
        default=DEFAULT_OUT_PATH,
        help=f"Ruta de salida del archivo .sql (default: {DEFAULT_OUT_PATH})",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(argv)
    stats = generate_seed(args.content_dir, args.out)
    print(
        f"✅ Seed D1 generado en {args.out}: "
        f"{stats['modules_processed']} módulos procesados, "
        f"{stats['exercises_generated']} ejercicios generados, "
        f"{stats['sql_bytes']} bytes."
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
