#!/usr/bin/env python3
"""Orquestador determinista: 03_Fuentes_LaTeX/ + curriculum_registry.json -> web/public/content/ + figures/."""

from __future__ import annotations

import json
import sys
from collections import Counter
from pathlib import Path
from typing import Any

from latex_ast import parse_guide_and_solution, parse_lesson_tex
from tikz_to_svg import render_tikz_figure

ROOT = Path(__file__).resolve().parent.parent
LATEX_ROOT = ROOT / "03_Fuentes_LaTeX"
REGISTRY_PATH = ROOT / "scripts" / "curriculum_registry.json"
OUT_CONTENT = ROOT / "web" / "public" / "content"
OUT_MODULES = OUT_CONTENT / "modules"
OUT_FIGURES = ROOT / "web" / "public" / "figures"


def discover_unregistered_tex(registry: dict[str, Any]) -> None:
    """Autodescubrimiento de futuros .tex en 06_2do_Medio, 05_3ro_Medio o 07_4to_Medio."""
    known_tex: set[str] = set()
    for mod in registry["modules"]:
        src = mod.get("sources") or {}
        for k in ("lessonTex", "guideTex", "solutionTex"):
            if src.get(k):
                known_tex.add(src[k])

    track_dir_map = {t["sourceDir"]: t["id"] for t in registry["tracks"] if t.get("sourceDir")}
    for folder_name, track_id in track_dir_map.items():
        clases_dir = LATEX_ROOT / folder_name / "Clases"
        if not clases_dir.exists():
            continue
        for tex_file in sorted(clases_dir.glob("*.tex")):
            rel = tex_file.relative_to(LATEX_ROOT).as_posix()
            if rel in known_tex:
                continue
            stem = tex_file.stem
            mod_id = f"{track_id}-auto-{stem.lower()[:28]}"
            guide_cand = LATEX_ROOT / folder_name / "Guias" / tex_file.name.replace("_", "_Guia_", 1)
            sol_cand = LATEX_ROOT / folder_name / "Solucionarios" / tex_file.name.replace("_", "_Solucionario_", 1)
            sources: dict[str, Any] = {"lessonTex": rel}
            if guide_cand.exists():
                sources["guideTex"] = guide_cand.relative_to(LATEX_ROOT).as_posix()
            if sol_cand.exists():
                sources["solutionTex"] = sol_cand.relative_to(LATEX_ROOT).as_posix()
            registry["modules"].append({
                "id": mod_id,
                "trackId": track_id,
                "axisId": "numeros",
                "order": 99,
                "code": stem[:10],
                "title": stem.replace("_", " "),
                "subtitle": "Módulo descubierto automáticamente desde 03_Fuentes_LaTeX",
                "oas": [],
                "kind": "module",
                "estimatedMinutes": 35,
                "sources": sources,
                "relatedModules": [],
            })


def main() -> int:
    registry = json.loads(REGISTRY_PATH.read_text(encoding="utf-8"))
    discover_unregistered_tex(registry)

    OUT_MODULES.mkdir(parents=True, exist_ok=True)
    OUT_FIGURES.mkdir(parents=True, exist_ok=True)

    figure_tiers = Counter()
    q_types = Counter()
    processed_tex: set[str] = set()
    total_questions = 0
    total_figures = 0
    unique_figures: set[str] = set()
    manifest_modules: list[dict[str, Any]] = []

    for mod in registry["modules"]:
        sources = mod.get("sources") or {}
        lesson_rel = sources.get("lessonTex")
        guide_rel = sources.get("guideTex")
        sol_rel = sources.get("solutionTex")

        lesson_path = LATEX_ROOT / lesson_rel if lesson_rel else None
        guide_path = LATEX_ROOT / guide_rel if guide_rel else None
        sol_path = LATEX_ROOT / sol_rel if sol_rel else None

        has_lesson = bool(lesson_path and lesson_path.exists())
        has_guide = bool(guide_path and guide_path.exists() and sol_path and sol_path.exists())

        if not has_lesson and not has_guide:
            manifest_modules.append({
                **{k: v for k, v in mod.items() if k != "sources"},
                "status": mod.get("status", "coming_soon"),
                "hasLesson": False,
                "hasPractice": False,
                "pdfPaths": sources.get("pdfPaths") or {},
                "sectionTitles": [],
                "stats": {
                    "lessonSections": 0,
                    "questionCount": 0,
                    "hasDataSufficiency": False,
                    "hasOpenEnded": False,
                    "figureCount": 0,
                },
            })
            continue

        mod_figures = 0

        def fig_cb(tikz_code: str, caption: str | None, sty_name: str) -> dict[str, Any]:
            nonlocal mod_figures, total_figures
            meta = render_tikz_figure(tikz_code, sty_name, LATEX_ROOT, OUT_FIGURES)
            mod_figures += 1
            total_figures += 1
            unique_figures.add(meta["id"])
            figure_tiers[meta["tier"]] += 1
            if caption:
                meta["caption"] = caption
            return meta

        lesson_data = None
        if has_lesson and lesson_path:
            lesson_data = parse_lesson_tex(lesson_path, fig_cb)
            processed_tex.add(lesson_rel)

        practice_data = None
        if has_guide and guide_path and sol_path:
            practice_data = parse_guide_and_solution(guide_path, sol_path, fig_cb)
            processed_tex.add(guide_rel)
            processed_tex.add(sol_rel)
            for q in practice_data["questions"]:
                q_types[q["questionType"]] += 1
                total_questions += 1

        section_titles = [s["title"] for s in (lesson_data["sections"] if lesson_data else [])]
        q_list = practice_data["questions"] if practice_data else []
        stats = {
            "lessonSections": len(section_titles),
            "questionCount": len(q_list),
            "hasDataSufficiency": any(q["questionType"] == "data_sufficiency" for q in q_list),
            "hasOpenEnded": any(q["questionType"] == "open_ended" for q in q_list),
            "figureCount": mod_figures,
        }

        module_payload = {
            "id": mod["id"],
            "trackId": mod["trackId"],
            "axisId": mod["axisId"],
            "unitNumber": mod.get("unitNumber"),
            "order": mod["order"],
            "code": mod["code"],
            "title": mod["title"],
            "subtitle": mod["subtitle"],
            "oas": mod.get("oas", []),
            "kind": mod["kind"],
            "estimatedMinutes": mod.get("estimatedMinutes", 35),
            "status": "published",
            "relatedModules": mod.get("relatedModules", []),
            "pdfPaths": sources.get("pdfPaths", {}),
            "stats": stats,
            "lesson": lesson_data,
            "practice": practice_data,
        }

        (OUT_MODULES / f"{mod['id']}.json").write_text(
            json.dumps(module_payload, ensure_ascii=False, separators=(",", ":")),
            encoding="utf-8",
        )

        manifest_modules.append({
            "id": mod["id"],
            "trackId": mod["trackId"],
            "axisId": mod["axisId"],
            "unitNumber": mod.get("unitNumber"),
            "order": mod["order"],
            "code": mod["code"],
            "title": mod["title"],
            "subtitle": mod["subtitle"],
            "oas": mod.get("oas", []),
            "kind": mod["kind"],
            "estimatedMinutes": mod.get("estimatedMinutes", 35),
            "status": "published",
            "hasLesson": has_lesson,
            "hasPractice": has_guide,
            "relatedModules": mod.get("relatedModules", []),
            "pdfPaths": sources.get("pdfPaths", {}),
            "sectionTitles": section_titles,
            "stats": stats,
        })

    manifest = {
        "version": registry["version"],
        "brand": registry["brand"],
        "axes": registry["axes"],
        "tracks": registry["tracks"],
        "modules": manifest_modules,
        "summary": {
            "publishedModules": sum(1 for m in manifest_modules if m["status"] == "published"),
            "comingSoonModules": sum(1 for m in manifest_modules if m["status"] != "published"),
            "totalQuestions": total_questions,
            "totalFigures": total_figures,
            "uniqueFigures": len(unique_figures),
            "processedTexFiles": len(processed_tex),
        },
    }

    (OUT_CONTENT / "manifest.json").write_text(
        json.dumps(manifest, ensure_ascii=False, indent=2),
        encoding="utf-8",
    )

    all_disk_tex = {p.relative_to(LATEX_ROOT).as_posix() for p in LATEX_ROOT.rglob("*.tex")}
    unprocessed = sorted(all_disk_tex - processed_tex)

    report = {
        "processedTexFiles": len(processed_tex),
        "totalTexOnDisk": len(all_disk_tex),
        "unprocessedTexFiles": unprocessed,
        "totalQuestions": total_questions,
        "questionTypes": dict(q_types),
        "totalFigures": total_figures,
        "uniqueFigures": len(unique_figures),
        "figureTiers": dict(figure_tiers),
    }
    (OUT_CONTENT / "build-report.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")

    print("✅ Paidago content build complete:")
    print(json.dumps(report, ensure_ascii=False, indent=2))
    if unprocessed:
        print(f"⚠️ Unprocessed .tex files: {unprocessed}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
