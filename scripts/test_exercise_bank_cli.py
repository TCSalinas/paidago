#!/usr/bin/env python3
"""Suite de pruebas unitarias e integración para `generate_d1_seed.py` y `exercise_bank_cli.py`."""

from __future__ import annotations

import contextlib
import http.server
import io
import json
import os
import sqlite3
import sys
import tempfile
import threading
import unittest
import urllib.parse
from pathlib import Path
from typing import Any

SCRIPT_DIR = Path(__file__).resolve().parent
ROOT = SCRIPT_DIR.parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import exercise_bank_cli  # noqa: E402
import generate_d1_seed  # noqa: E402

FALLBACK_EXERCISE_BANK_DDL = """
CREATE TABLE IF NOT EXISTS exercise_bank (
  id TEXT PRIMARY KEY,
  module_id TEXT,
  track_id TEXT NOT NULL,
  axis_id TEXT NOT NULL,
  oa_codes_json TEXT NOT NULL DEFAULT '[]',
  skill TEXT NOT NULL DEFAULT 'Resolver problemas',
  question_type TEXT NOT NULL CHECK (question_type IN ('multiple_choice','data_sufficiency','graph_choice','open_ended')),
  difficulty TEXT NOT NULL DEFAULT 'media' CHECK (difficulty IN ('basica','media','alta')),
  question_number INTEGER,
  section_label TEXT NOT NULL DEFAULT '',
  prompt_latex TEXT NOT NULL,
  prompt_blocks_json TEXT,
  options_json TEXT NOT NULL DEFAULT '[]',
  correct_answer TEXT,
  solution_summary_latex TEXT NOT NULL DEFAULT '',
  solution_blocks_json TEXT NOT NULL DEFAULT '[]',
  distractor_errors_json TEXT NOT NULL DEFAULT '{}',
  tags_json TEXT NOT NULL DEFAULT '[]',
  source_origin TEXT NOT NULL DEFAULT 'seed' CHECK (source_origin IN ('seed','admin_manual','ingested','ai_isomorphic','agent_verified')),
  source_label TEXT NOT NULL DEFAULT '',
  parent_exercise_id TEXT REFERENCES exercise_bank(id) ON DELETE SET NULL,
  status TEXT NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','archived')),
  verified_by_python INTEGER NOT NULL DEFAULT 0 CHECK (verified_by_python IN (0,1)),
  search_text TEXT NOT NULL DEFAULT '',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
"""


def _init_sqlite_db() -> sqlite3.Connection:
    conn = sqlite3.connect(":memory:")
    conn.execute("PRAGMA foreign_keys = ON;")
    mig_0001 = ROOT / "api" / "migrations" / "0001_init.sql"
    if mig_0001.exists():
        conn.executescript(mig_0001.read_text(encoding="utf-8"))
    mig_0002_candidates = sorted((ROOT / "api" / "migrations").glob("0002*.sql"))
    if mig_0002_candidates:
        for mig in mig_0002_candidates:
            conn.executescript(mig.read_text(encoding="utf-8"))
    else:
        conn.executescript(FALLBACK_EXERCISE_BANK_DDL)
    return conn


class GenerateD1SeedTests(unittest.TestCase):
    def _create_fixture_content(self, base: Path) -> Path:
        content_dir = base / "content"
        modules_dir = content_dir / "modules"
        modules_dir.mkdir(parents=True, exist_ok=True)

        manifest = {
            "version": "1.0.0",
            "brand": "Paidago",
            "axes": [],
            "tracks": [],
            "modules": [
                {
                    "id": "paes-m2-test",
                    "trackId": "paes-m2",
                    "axisId": "numeros",
                    "order": 1,
                    "code": "C01",
                    "title": "Logaritmos y Suficiencia",
                    "subtitle": "Prueba unitaria",
                    "oas": ["MA2M OA 02"],
                    "kind": "module",
                    "status": "published",
                },
                {
                    "id": "3m-coming-soon",
                    "trackId": "3m",
                    "axisId": "geometria",
                    "order": 2,
                    "code": "C02",
                    "title": "Próximamente",
                    "subtitle": "No publicado",
                    "oas": ["FG-MATE-3M-OAC-01"],
                    "kind": "module",
                    "status": "coming_soon",
                },
            ],
        }
        (content_dir / "manifest.json").write_text(json.dumps(manifest), encoding="utf-8")

        module_payload = {
            "id": "paes-m2-test",
            "trackId": "paes-m2",
            "axisId": "numeros",
            "code": "C01",
            "title": "Logaritmos y Suficiencia",
            "oas": ["MA2M OA 02"],
            "kind": "module",
            "status": "published",
            "lesson": None,
            "practice": {
                "sty": "guia",
                "kicker": "Guía",
                "title": "Práctica",
                "subtitle": "",
                "introBlocks": [],
                "questions": [
                    {
                        "number": 1,
                        "section": "Parte I: Cálculo básico",
                        "rawMeta": "Básico · Mecanización con comilla 'simple'\x00",
                        "questionType": "multiple_choice",
                        "promptBlocks": [
                            {
                                "type": "paragraph",
                                "content": [
                                    {"type": "text", "value": "Si f'(x) evalúa l'Hôpital en "},
                                    {"type": "math_inline", "tex": "2^3 + 1"},
                                    {"type": "text", "value": ", ¿cuánto resulta?"},
                                ],
                            },
                            {"type": "math_display", "tex": "x = 2^3 + 1"},
                        ],
                        "options": [
                            {"key": "A", "content": [{"type": "math_inline", "tex": "7"}]},
                            {"key": "B", "content": [{"type": "math_inline", "tex": "8"}]},
                            {"key": "C", "content": [{"type": "math_inline", "tex": "9"}]},
                            {"key": "D", "content": [{"type": "math_inline", "tex": "10"}]},
                        ],
                        "correctAnswer": "C",
                        "solutionSummary": [{"type": "text", "value": "C"}],
                        "skill": "Mecanización",
                        "skillDetail": "Potencias",
                        "source": "",
                        "solutionBlocks": [
                            {
                                "type": "paragraph",
                                "content": [{"type": "text", "value": "Se calcula 8 + 1 = 9."}],
                            }
                        ],
                    },
                    {
                        "number": 2,
                        "section": "Parte II: Suficiencia de Datos",
                        "rawMeta": "Propuesto | Argumentar",
                        "questionType": "data_sufficiency",
                        "promptBlocks": [
                            {
                                "type": "paragraph",
                                "content": [{"type": "text", "value": "Se puede hallar x si:"}],
                            },
                            {
                                "type": "list",
                                "ordered": True,
                                "listStyle": "paren_num",
                                "items": [
                                    [{"type": "paragraph", "content": [{"type": "math_inline", "tex": "x > 0"}]}],
                                    [{"type": "paragraph", "content": [{"type": "math_inline", "tex": "x^2 = 4"}]}],
                                ],
                            },
                        ],
                        "options": [
                            {"key": "A", "content": [{"type": "text", "value": "(1) por sí sola"}]},
                            {"key": "B", "content": [{"type": "text", "value": "(2) por sí sola"}]},
                            {"key": "C", "content": [{"type": "text", "value": "Ambas juntas, (1) y (2)"}]},
                            {"key": "D", "content": [{"type": "text", "value": "Cada una por sí sola"}]},
                            {"key": "E", "content": [{"type": "text", "value": "Se requiere información adicional"}]},
                        ],
                        "correctAnswer": "C",
                        "solutionSummary": [{"type": "text", "value": "C"}],
                        "skill": "Argumentar",
                        "skillDetail": "Suficiencia",
                        "source": "Original Paidago",
                        "solutionBlocks": [],
                    },
                    {
                        "number": 3,
                        "section": "Parte III: Desarrollo",
                        "rawMeta": "Desarrollo abierto",
                        "questionType": "open_ended",
                        "promptBlocks": [
                            {
                                "type": "paragraph",
                                "content": [{"type": "text", "value": "Justifica paso a paso tu respuesta."}],
                            }
                        ],
                        "options": [],
                        "correctAnswer": None,
                        "solutionSummary": [],
                        "skill": "Argumentar",
                        "skillDetail": "",
                        "source": "MA2M OA 02",
                        "solutionBlocks": [],
                    },
                ],
            },
        }
        (modules_dir / "paes-m2-test.json").write_text(
            json.dumps(module_payload, ensure_ascii=False), encoding="utf-8"
        )
        return content_dir

    def test_synthetic_seed_determinism_escaping_and_sqlite(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            tmp_path = Path(tmp)
            content_dir = self._create_fixture_content(tmp_path)
            out_a = tmp_path / "seed_a.sql"
            out_b = tmp_path / "seed_b.sql"

            stats_a = generate_d1_seed.generate_seed(content_dir, out_a)
            stats_b = generate_d1_seed.generate_seed(content_dir, out_b)

            self.assertEqual(stats_a["modules_processed"], 1)
            self.assertEqual(stats_a["exercises_generated"], 3)
            self.assertEqual(out_a.read_bytes(), out_b.read_bytes())

            sql_text = out_a.read_text(encoding="utf-8")
            self.assertNotIn("\x00", sql_text)
            self.assertNotIn("BEGIN;", sql_text.upper())
            self.assertNotIn("COMMIT;", sql_text.upper())
            self.assertIn("INSERT OR IGNORE INTO exercise_bank", sql_text)

            conn = _init_sqlite_db()
            try:
                conn.executescript(sql_text)
                # Segunda ejecución para comprobar idempotencia INSERT OR IGNORE
                conn.executescript(sql_text)

                rows = conn.execute(
                    "SELECT id, difficulty, correct_answer, prompt_latex, search_text, source_origin, status "
                    "FROM exercise_bank ORDER BY question_number ASC"
                ).fetchall()
                self.assertEqual(len(rows), 3)

                self.assertEqual(rows[0][0], "seed-paes-m2-test-q001")
                self.assertEqual(rows[0][1], "basica")
                self.assertEqual(rows[0][2], "C")
                self.assertIn("l'Hôpital", rows[0][3])
                self.assertIn("$2^3 + 1$", rows[0][3])
                self.assertIn("$$x = 2^3 + 1$$", rows[0][3])
                self.assertIn("l'hopital", rows[0][4])
                self.assertEqual(rows[0][5], "seed")
                self.assertEqual(rows[0][6], "published")

                self.assertEqual(rows[1][0], "seed-paes-m2-test-q002")
                self.assertEqual(rows[1][1], "alta")
                self.assertIn("(1) $x > 0$", rows[1][3])

                self.assertEqual(rows[2][0], "seed-paes-m2-test-q003")
                self.assertIsNone(rows[2][2])
            finally:
                conn.close()

    def test_real_content_manifest_sqlite_integrity(self) -> None:
        real_content_dir = ROOT / "web" / "public" / "content"
        manifest_file = real_content_dir / "manifest.json"
        if not manifest_file.exists():
            self.skipTest("web/public/content/manifest.json no disponible")

        manifest = json.loads(manifest_file.read_text(encoding="utf-8"))
        expected_questions = 0
        for mod in manifest.get("modules", []):
            if mod.get("status") != "published":
                continue
            mod_file = real_content_dir / "modules" / f"{mod['id']}.json"
            if not mod_file.exists():
                continue
            mod_data = json.loads(mod_file.read_text(encoding="utf-8"))
            if mod_data.get("status", "published") != "published":
                continue
            prac = mod_data.get("practice") or {}
            expected_questions += len(prac.get("questions") or [])

        with tempfile.TemporaryDirectory() as tmp:
            out_sql = Path(tmp) / "real_seed.sql"
            stats = generate_d1_seed.generate_seed(real_content_dir, out_sql)
            self.assertEqual(stats["exercises_generated"], expected_questions)
            self.assertGreaterEqual(stats["exercises_generated"], 786)

            sql_text = out_sql.read_text(encoding="utf-8")
            conn = _init_sqlite_db()
            try:
                conn.executescript(sql_text)
                count_first = conn.execute("SELECT COUNT(*) FROM exercise_bank").fetchone()[0]
                self.assertEqual(count_first, expected_questions)

                # Idempotencia completa sobre los 786+ ejercicios reales
                conn.executescript(sql_text)
                count_second = conn.execute("SELECT COUNT(*) FROM exercise_bank").fetchone()[0]
                self.assertEqual(count_second, expected_questions)
            finally:
                conn.close()


class _MockAdminExercisesHandler(http.server.BaseHTTPRequestHandler):
    expected_ingest_key = "test-secret-ingest-key-999"
    expected_bearer = "test-admin-jwt-token-888"
    recorded_requests: list[dict[str, Any]] = []

    def log_message(self, format: str, *args: Any) -> None:  # noqa: A002
        return  # Silenciar salida HTTP durante unittest

    def _is_authorized(self) -> bool:
        x_key = self.headers.get("X-Ingest-Key", "")
        auth = self.headers.get("Authorization", "")
        return x_key == self.expected_ingest_key or auth == f"Bearer {self.expected_bearer}"

    def _send_json(self, status: int, body: dict[str, Any]) -> None:
        raw = json.dumps(body, ensure_ascii=False).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(raw)))
        self.end_headers()
        self.wfile.write(raw)

    def do_GET(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        query = dict(urllib.parse.parse_qsl(parsed.query))
        self.recorded_requests.append(
            {
                "method": "GET",
                "path": parsed.path,
                "query": query,
                "x_ingest_key": self.headers.get("X-Ingest-Key"),
                "authorization": self.headers.get("Authorization"),
            }
        )
        if not self._is_authorized():
            # Incluso si un servidor devolviera el header por error, el CLI debe redactarlo
            self._send_json(401, {"error": f"Unauthorized key={self.headers.get('X-Ingest-Key', '')}"})
            return

        if parsed.path == "/api/admin/exercises":
            self._send_json(
                200,
                {
                    "total": 1,
                    "exercises": [
                        {
                            "id": "seed-paes-m1-01-q001",
                            "trackId": query.get("track", "paes-m1"),
                            "status": query.get("status", "published"),
                            "questionType": "multiple_choice",
                            "promptLatex": "¿Cuál es el valor de $2 + 3$?",
                        }
                    ],
                },
            )
            return

        if parsed.path.endswith("/similar"):
            self._send_json(
                200,
                {
                    "similar": [
                        {
                            "score": 0.91,
                            "exercise": {
                                "id": "seed-paes-m1-01-q004",
                                "promptLatex": "Calcula $5 - 2 \\cdot (-3)$.",
                            },
                        }
                    ]
                },
            )
            return

        self._send_json(404, {"error": "Not found"})

    def do_POST(self) -> None:  # noqa: N802
        parsed = urllib.parse.urlparse(self.path)
        length = int(self.headers.get("Content-Length", "0"))
        raw_body = self.rfile.read(length).decode("utf-8") if length else "{}"
        body = json.loads(raw_body)
        self.recorded_requests.append(
            {
                "method": "POST",
                "path": parsed.path,
                "body": body,
                "x_ingest_key": self.headers.get("X-Ingest-Key"),
                "authorization": self.headers.get("Authorization"),
            }
        )
        if not self._is_authorized():
            self._send_json(401, {"error": "Unauthorized"})
            return

        if parsed.path == "/api/admin/exercises/ingest":
            self._send_json(
                201,
                {
                    "ok": True,
                    "batchId": "batch-mock-001",
                    "itemsCreated": 2,
                },
            )
            return

        self._send_json(404, {"error": "Not found"})


class ExerciseBankCLITests(unittest.TestCase):
    def _run_cli(self, argv: list[str], env_overrides: dict[str, str] | None = None) -> tuple[int, str, str]:
        out_buf = io.StringIO()
        err_buf = io.StringIO()
        old_env = os.environ.copy()
        try:
            if env_overrides:
                os.environ.update(env_overrides)
            with contextlib.redirect_stdout(out_buf), contextlib.redirect_stderr(err_buf):
                code = exercise_bank_cli.main(argv)
        finally:
            os.environ.clear()
            os.environ.update(old_env)
        return code, out_buf.getvalue(), err_buf.getvalue()

    def test_verify_json_valid_mc_ds_and_safe_ast(self) -> None:
        valid_batch = [
            {
                "id": "custom-m1-001",
                "questionType": "multiple_choice",
                "difficulty": "media",
                "promptLatex": "¿Cuál es el valor de $\\frac{1}{2} + \\frac{1}{3}$?",
                "options": [
                    {"key": "A", "text": "$\\frac{2}{5}$"},
                    {"key": "B", "text": "$\\frac{5}{6}$"},
                    {"key": "C", "text": "$\\frac{1}{6}$"},
                    {"key": "D", "text": "$\\frac{3}{5}$"},
                ],
                "correctAnswer": "B",
                "pythonCheck": "Fraction(1, 2) + Fraction(1, 3) == Fraction(5, 6) and comb(5, 2) == 10",
            },
            {
                "id": "custom-m2-ds-001",
                "questionType": "data_sufficiency",
                "difficulty": "alta",
                "promptLatex": "Se puede determinar $x > 0$ si: (1) $x^2 = 9$ (2) $x > 1$",
                "options": [
                    {"key": "A", "text": "(1) por sí sola"},
                    {"key": "B", "text": "(2) por sí sola"},
                    {"key": "C", "text": "Ambas juntas, (1) y (2)"},
                    {"key": "D", "text": "Cada una por sí sola, (1) ó (2)"},
                    {"key": "E", "text": "Se requiere información adicional"},
                ],
                "correctAnswer": "C",
                "pythonCheck": {"expr": "isclose(sqrt(9), 3.0)", "expected": True},
            },
        ]
        with tempfile.TemporaryDirectory() as tmp:
            fpath = Path(tmp) / "valid.json"
            fpath.write_text(json.dumps(valid_batch, ensure_ascii=False), encoding="utf-8")
            code, out, err = self._run_cli(["verify-json", str(fpath)])
            self.assertEqual(code, 0, msg=err)
            self.assertIn("2 ejercicios válidos", out)
            self.assertIn("2 verificados con pythonCheck AST", out)

    def test_verify_json_rejects_invalid_schema_duplicates_and_unsafe_ast(self) -> None:
        invalid_cases: list[tuple[str, Any, str]] = [
            (
                "3_opciones_en_mc",
                [
                    {
                        "questionType": "multiple_choice",
                        "promptLatex": "¿Cuánto es 2+2?",
                        "options": [
                            {"key": "A", "text": "3"},
                            {"key": "B", "text": "4"},
                            {"key": "C", "text": "5"},
                        ],
                        "correctAnswer": "B",
                    }
                ],
                "exactamente 4 alternativas",
            ),
            (
                "4_opciones_en_suficiencia",
                [
                    {
                        "questionType": "data_sufficiency",
                        "promptLatex": "Suficiencia con 4 opciones",
                        "options": [
                            {"key": "A", "text": "(1)"},
                            {"key": "B", "text": "(2)"},
                            {"key": "C", "text": "Ambas"},
                            {"key": "D", "text": "Cada una"},
                        ],
                        "correctAnswer": "C",
                    }
                ],
                "exactamente 5 alternativas",
            ),
            (
                "clave_fuera_de_opciones",
                [
                    {
                        "questionType": "multiple_choice",
                        "promptLatex": "Clave inexistente",
                        "options": [
                            {"key": "A", "text": "1"},
                            {"key": "B", "text": "2"},
                            {"key": "C", "text": "3"},
                            {"key": "D", "text": "4"},
                        ],
                        "correctAnswer": "E",
                    }
                ],
                "no está presente en las opciones",
            ),
            (
                "opciones_duplicadas",
                [
                    {
                        "questionType": "multiple_choice",
                        "promptLatex": "Distractor repetido",
                        "options": [
                            {"key": "A", "text": "$12$"},
                            {"key": "B", "text": "$15$"},
                            {"key": "C", "text": "$12$"},
                            {"key": "D", "text": "$18$"},
                        ],
                        "correctAnswer": "B",
                    }
                ],
                "duplicadas",
            ),
            (
                "ejercicios_duplicados",
                [
                    {
                        "promptLatex": "Calcula $3 \\cdot 4$",
                        "options": {"A": "7", "B": "12", "C": "14", "D": "9"},
                        "correctAnswer": "B",
                    },
                    {
                        "promptLatex": "calcula   $3 \\cdot 4$ ",
                        "options": {"A": "7", "B": "12", "C": "14", "D": "9"},
                        "correctAnswer": "B",
                    },
                ],
                "enunciado duplicado",
            ),
            (
                "python_check_falso",
                [
                    {
                        "promptLatex": "Error de cálculo",
                        "options": {"A": "10", "B": "-8", "C": "-28", "D": "54"},
                        "correctAnswer": "A",
                        "pythonCheck": "20 - 2 * (5 - 3 * (4 - 7)) == 10",
                    }
                ],
                "evaluó a False",
            ),
            (
                "python_check_inyeccion_bloqueada",
                [
                    {
                        "promptLatex": "Intento malicioso",
                        "options": {"A": "1", "B": "2", "C": "3", "D": "4"},
                        "correctAnswer": "A",
                        "pythonCheck": "__import__('os').system('echo exploit')",
                    }
                ],
                "Solo se permiten llamadas directas",
            ),
            (
                "python_check_atributos_bloqueados",
                [
                    {
                        "promptLatex": "Intento atributo dunder",
                        "options": {"A": "1", "B": "2", "C": "3", "D": "4"},
                        "correctAnswer": "A",
                        "pythonCheck": "(1).__class__ == 1",
                    }
                ],
                "Nodo AST no permitido",
            ),
        ]

        with tempfile.TemporaryDirectory() as tmp:
            for name, payload, expected_err in invalid_cases:
                with self.subTest(case=name):
                    fpath = Path(tmp) / f"{name}.json"
                    fpath.write_text(json.dumps(payload, ensure_ascii=False), encoding="utf-8")
                    code, _out, err = self._run_cli(["verify-json", str(fpath)])
                    self.assertEqual(code, 1)
                    self.assertIn(expected_err, err)

    def test_ingest_dry_run_never_leaks_secrets(self) -> None:
        secret_key = "PAIDAGO_TOP_SECRET_INGEST_VALUE_42"
        secret_jwt = "PAIDAGO_TOP_SECRET_JWT_VALUE_99"
        batch = [
            {
                "promptLatex": "¿Cuánto vale $5^2 - 3^2$?",
                "options": {"A": "4", "B": "16", "C": "22", "D": "34"},
                "correctAnswer": "B",
                "pythonCheck": "5**2 - 3**2 == 16",
            }
        ]
        with tempfile.TemporaryDirectory() as tmp:
            fpath = Path(tmp) / "lote_potencias.json"
            fpath.write_text(json.dumps(batch, ensure_ascii=False), encoding="utf-8")
            code, out, err = self._run_cli(
                [
                    "ingest",
                    str(fpath),
                    "--track",
                    "paes-m1",
                    "--axis",
                    "numeros",
                    "--oa",
                    "MA1M OA 02",
                    "--dry-run",
                ],
                env_overrides={
                    "PAIDAGO_INGEST_KEY": secret_key,
                    "PAIDAGO_ADMIN_TOKEN": secret_jwt,
                },
            )
            self.assertEqual(code, 0, msg=err)
            self.assertNotIn(secret_key, out)
            self.assertNotIn(secret_key, err)
            self.assertNotIn(secret_jwt, out)
            self.assertNotIn(secret_jwt, err)
            parsed = json.loads(out)
            self.assertTrue(parsed["dryRun"])
            self.assertEqual(parsed["pythonChecked"], 1)
            self.assertEqual(parsed["defaults"]["status"], "draft")
            self.assertEqual(parsed["defaults"]["oaCodes"], ["MA1M OA 02"])

    def test_list_similar_and_ingest_against_mock_http_server(self) -> None:
        _MockAdminExercisesHandler.recorded_requests = []
        server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), _MockAdminExercisesHandler)
        port = server.server_address[1]
        base_url = f"http://127.0.0.1:{port}"
        thread = threading.Thread(target=server.serve_forever, daemon=True)
        thread.start()

        try:
            # 1) list con X-Ingest-Key
            code, out, err = self._run_cli(
                [
                    "list",
                    "--url",
                    base_url,
                    "--key",
                    _MockAdminExercisesHandler.expected_ingest_key,
                    "--oa",
                    "MA1M OA 01",
                    "--track",
                    "paes-m1",
                    "--status",
                    "published",
                    "--q",
                    "valor",
                    "--limit",
                    "10",
                ]
            )
            self.assertEqual(code, 0, msg=err)
            self.assertIn("seed-paes-m1-01-q001", out)
            self.assertNotIn(_MockAdminExercisesHandler.expected_ingest_key, out + err)

            req_list = _MockAdminExercisesHandler.recorded_requests[-1]
            self.assertEqual(req_list["method"], "GET")
            self.assertEqual(req_list["x_ingest_key"], _MockAdminExercisesHandler.expected_ingest_key)
            self.assertEqual(req_list["query"]["oa"], "MA1M OA 01")
            self.assertEqual(req_list["query"]["track"], "paes-m1")
            self.assertEqual(req_list["query"]["limit"], "10")

            # 2) similar con Bearer PAIDAGO_ADMIN_TOKEN por variable de entorno
            code, out, err = self._run_cli(
                ["similar", "seed-paes-m1-01-q001", "--url", base_url, "--limit", "5"],
                env_overrides={"PAIDAGO_ADMIN_TOKEN": _MockAdminExercisesHandler.expected_bearer},
            )
            self.assertEqual(code, 0, msg=err)
            self.assertIn("seed-paes-m1-01-q004", out)
            self.assertNotIn(_MockAdminExercisesHandler.expected_bearer, out + err)

            # 3) ingest JSON validado con X-Ingest-Key (verifica que pythonCheck se limpie antes de enviar)
            batch = [
                {
                    "promptLatex": "Evalúa $20 - 2 \\cdot (5 - 3 \\cdot (4 - 7))$",
                    "options": {"A": "10", "B": "-8", "C": "-28", "D": "54"},
                    "correctAnswer": "B",
                    "pythonCheck": "20 - 2 * (5 - 3 * (4 - 7))",
                },
                {
                    "promptLatex": "Evalúa $3^3 - 7$",
                    "options": {"A": "2", "B": "19", "C": "20", "D": "27"},
                    "correctAnswer": "C",
                    "pythonCheck": "3**3 - 7 == 20",
                },
            ]
            with tempfile.TemporaryDirectory() as tmp:
                fpath = Path(tmp) / "ingesta_test.json"
                fpath.write_text(json.dumps(batch, ensure_ascii=False), encoding="utf-8")
                code, out, err = self._run_cli(
                    [
                        "ingest",
                        str(fpath),
                        "--url",
                        base_url,
                        "--key",
                        _MockAdminExercisesHandler.expected_ingest_key,
                        "--track",
                        "paes-m1",
                        "--axis",
                        "numeros",
                        "--module",
                        "paes-m1-01",
                    ]
                )
                self.assertEqual(code, 0, msg=err)
                self.assertIn("2 ejercicios", out)
                self.assertIn("batch-mock-001", out)
                self.assertNotIn(_MockAdminExercisesHandler.expected_ingest_key, out + err)

            req_ing = _MockAdminExercisesHandler.recorded_requests[-1]
            self.assertEqual(req_ing["method"], "POST")
            self.assertEqual(req_ing["path"], "/api/admin/exercises/ingest")
            self.assertEqual(req_ing["x_ingest_key"], _MockAdminExercisesHandler.expected_ingest_key)
            self.assertEqual(req_ing["body"]["inputFormat"], "json")
            self.assertEqual(req_ing["body"]["defaults"]["status"], "draft")
            self.assertEqual(req_ing["body"]["defaults"]["moduleId"], "paes-m1-01")
            sent_items = json.loads(req_ing["body"]["content"])
            self.assertNotIn("pythonCheck", sent_items[0])
            self.assertTrue(sent_items[0]["verifiedByPython"])

            # 4) clave incorrecta: incluso si el servidor devuelve la clave en el error HTTP 401, se redacta
            wrong_secret = "WRONG_SECRET_THAT_MUST_BE_REDACTED_123"
            code, out, err = self._run_cli(
                ["list", "--url", base_url, "--key", wrong_secret]
            )
            self.assertEqual(code, 1)
            self.assertNotIn(wrong_secret, out)
            self.assertNotIn(wrong_secret, err)
            self.assertIn("***REDACTED***", err)
        finally:
            server.shutdown()
            server.server_close()


if __name__ == "__main__":
    unittest.main()
