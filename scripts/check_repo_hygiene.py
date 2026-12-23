#!/usr/bin/env python3
"""Verifica la higiene y seguridad del repositorio Paidago antes de build/commit."""

from __future__ import annotations

import os
import re
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent

REQUIRED_GITIGNORE_PATTERNS = [
    "*Gmail*.pdf",
    "*Arvinea*.pdf",
    "*ARV-*",
    "⏳*",
    "3ro imagnees{/",
    "99_Archivo_Versiones_Anteriores_y_LaTeX/",
    "00_Temarios_Ensayos_y_Libros/",
    "articles-34359_programa.pdf",
    ".env",
    ".env.*",
    ".dev.vars",
    "*.pem",
    "*.key",
    "node_modules/",
    "web/dist/",
    "web/public/pdfs/",
    "api/.wrangler/",
]

FORBIDDEN_PATH_PARTS = [
    "3ro imagnees{",
    "99_Archivo_Versiones_Anteriores_y_LaTeX",
    "00_Temarios_Ensayos_y_Libros",
    "articles-34359_programa.pdf",
]

SECRET_PATTERNS = [
    ("OpenAI/API Key (sk-)", re.compile(r"\bsk-[A-Za-z0-9_-]{20,}\b")),
    ("GitHub Token (ghp_)", re.compile(r"\bghp_[A-Za-z0-9]{20,}\b")),
    ("Google API Key (AIza)", re.compile(r"\bAIza[0-9A-Za-z_-]{30,}\b")),
    ("Private Key Block", re.compile(r"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
]

SKIP_DIRS = {
    ".git",
    "node_modules",
    "dist",
    ".wrangler",
    ".cloudflare",
    ".figure_cache",
    "99_Archivo_Versiones_Anteriores_y_LaTeX",
    "00_Temarios_Ensayos_y_Libros",
    "3ro imagnees{",
    "01_PAES_M1",
    "02_PAES_M2",
    "04_1ro_Medio",
    "05_3ro_Medio",
}

TEXT_EXTENSIONS = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".jsonc",
    ".py", ".sql", ".yml", ".yaml", ".md", ".css", ".html", ".txt", ".tex", ".sty",
}

MAX_FILE_BYTES = 5 * 1024 * 1024  # 5 MB


def check_gitignore(errors: list[str]) -> None:
    gi = ROOT / ".gitignore"
    if not gi.exists():
        errors.append("Falta el archivo .gitignore en la raíz del proyecto.")
        return
    content = gi.read_text(encoding="utf-8")
    lines = {line.strip() for line in content.splitlines() if line.strip() and not line.strip().startswith("#")}
    for pat in REQUIRED_GITIGNORE_PATTERNS:
        if pat not in lines:
            errors.append(f".gitignore no contiene la regla obligatoria: {pat}")


def check_secrets_and_sizes(errors: list[str]) -> None:
    for target in ("web", "api", "scripts", ".github"):
        base = ROOT / target
        if not base.exists():
            continue
        for dirpath, dirnames, filenames in os.walk(base):
            dirnames[:] = [d for d in dirnames if d not in SKIP_DIRS]
            for fname in filenames:
                fpath = Path(dirpath) / fname
                rel = fpath.relative_to(ROOT)
                try:
                    size = fpath.stat().st_size
                except OSError:
                    continue
                if target in ("web", "api") and size > MAX_FILE_BYTES:
                    errors.append(f"Archivo supera 5 MB en {target}/: {rel} ({size / (1024*1024):.2f} MB)")
                if fname.endswith(".example") or fname == "check_repo_hygiene.py":
                    continue
                if fpath.suffix.lower() in TEXT_EXTENSIONS or fname.startswith(".env") or fname.startswith(".dev.vars"):
                    if fname in (".env", ".dev.vars"):
                        errors.append(f"Archivo de entorno sensible detectado: {rel} (asegúrate de no subirlo)")
                        continue
                    try:
                        text = fpath.read_text(encoding="utf-8", errors="ignore")
                    except OSError:
                        continue
                    for label, rx in SECRET_PATTERNS:
                        if rx.search(text):
                            errors.append(f"Posible secreto detectado [{label}] en {rel}")


def check_git_tracked(errors: list[str]) -> None:
    if not (ROOT / ".git").exists():
        return
    res = subprocess.run(
        ["git", "ls-files"],
        cwd=ROOT,
        capture_output=True,
        text=True,
        check=False,
    )
    if res.returncode != 0:
        return
    for line in res.stdout.splitlines():
        norm = line.strip()
        if any(part in norm for part in FORBIDDEN_PATH_PARTS):
            errors.append(f"Archivo prohibido rastreado por git: {norm}")
        if any(tok in norm for tok in ("Gmail", "Arvinea", "ARV-", "⏳")):
            errors.append(f"Archivo personal/PII rastreado por git: {norm}")


def main() -> int:
    errors: list[str] = []
    check_gitignore(errors)
    check_secrets_and_sizes(errors)
    check_git_tracked(errors)
    if errors:
        print("❌ HYGIENE CHECK FAILED:")
        for e in errors:
            print(f"  - {e}")
        return 1
    print("✅ Repo hygiene OK: .gitignore completo, sin secretos ni archivos pesados en web/api.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
