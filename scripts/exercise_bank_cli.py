#!/usr/bin/env python3
"""CLI de Paidago para consultar, verificar en Python (AST seguro) e ingestar ejercicios en D1/API.

Usa exclusivamente la biblioteca estándar de Python 3 y nunca imprime secretos
(`PAIDAGO_INGEST_KEY`, `PAIDAGO_ADMIN_TOKEN`, `--key`, `--token`) en salida ni logs.
"""

from __future__ import annotations

import argparse
import ast
import fractions
import json
import math
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Callable

SCRIPT_DIR = Path(__file__).resolve().parent
if str(SCRIPT_DIR) not in sys.path:
    sys.path.insert(0, str(SCRIPT_DIR))

import generate_d1_seed  # noqa: E402

DEFAULT_API_URL = "http://127.0.0.1:8787"
VALID_QUESTION_TYPES = {"multiple_choice", "data_sufficiency", "graph_choice", "open_ended"}
VALID_DIFFICULTIES = {"basica", "media", "alta"}
VALID_STATUSES = {"draft", "published", "archived"}
VALID_FORMATS = {"json", "latex", "markdown", "text"}

MAX_AST_NODES = 250
MAX_EXPONENT = 1000
MAX_FACTORIAL = 200
MAX_COMBINATORICS_N = 1000


class SafeCheckError(ValueError):
    """Error de validación o ejecución aritmética segura en `pythonCheck`."""


def _guarded_pow(base: int | float | fractions.Fraction, exp: int | float | fractions.Fraction) -> Any:
    if isinstance(exp, (int, float, fractions.Fraction)) and abs(float(exp)) > MAX_EXPONENT:
        raise SafeCheckError(f"Exponente fuera de rango permitido (|{exp}| > {MAX_EXPONENT})")
    return base ** exp


def _guarded_factorial(n: int) -> int:
    if not isinstance(n, int) or isinstance(n, bool) or n < 0 or n > MAX_FACTORIAL:
        raise SafeCheckError(f"factorial requiere entero entre 0 y {MAX_FACTORIAL}")
    return math.factorial(n)


def _guarded_comb(n: int, k: int) -> int:
    if (
        not isinstance(n, int)
        or not isinstance(k, int)
        or isinstance(n, bool)
        or isinstance(k, bool)
        or n < 0
        or k < 0
        or n > MAX_COMBINATORICS_N
    ):
        raise SafeCheckError(f"comb requiere enteros entre 0 y {MAX_COMBINATORICS_N}")
    return math.comb(n, k)


def _guarded_perm(n: int, k: int | None = None) -> int:
    if (
        not isinstance(n, int)
        or isinstance(n, bool)
        or n < 0
        or n > MAX_COMBINATORICS_N
        or (k is not None and (not isinstance(k, int) or isinstance(k, bool) or k < 0))
    ):
        raise SafeCheckError(f"perm requiere enteros entre 0 y {MAX_COMBINATORICS_N}")
    return math.perm(n, k)


SAFE_CONSTANTS: dict[str, Any] = {
    "pi": math.pi,
    "e": math.e,
    "tau": math.tau,
    "True": True,
    "False": False,
}

SAFE_FUNCTIONS: dict[str, Callable[..., Any]] = {
    "abs": abs,
    "round": round,
    "min": min,
    "max": max,
    "sum": sum,
    "pow": _guarded_pow,
    "Fraction": fractions.Fraction,
    "gcd": math.gcd,
    "lcm": math.lcm,
    "sqrt": math.sqrt,
    "isqrt": math.isqrt,
    "exp": math.exp,
    "log": math.log,
    "log10": math.log10,
    "log2": math.log2,
    "sin": math.sin,
    "cos": math.cos,
    "tan": math.tan,
    "asin": math.asin,
    "acos": math.acos,
    "atan": math.atan,
    "radians": math.radians,
    "degrees": math.degrees,
    "hypot": math.hypot,
    "factorial": _guarded_factorial,
    "comb": _guarded_comb,
    "perm": _guarded_perm,
    "ceil": math.ceil,
    "floor": math.floor,
    "isclose": math.isclose,
}


def _values_equal(left: Any, right: Any) -> bool:
    if isinstance(left, bool) or isinstance(right, bool):
        return type(left) is type(right) and left == right
    if isinstance(left, float) or isinstance(right, float):
        try:
            return math.isclose(float(left), float(right), rel_tol=1e-9, abs_tol=1e-9)
        except (TypeError, ValueError):
            return False
    return left == right


def eval_safe_ast(expression: str) -> Any:
    """Evalúa una expresión aritmética/comparativa usando AST estricto (NUNCA `eval()`)."""
    if not isinstance(expression, str) or not expression.strip():
        raise SafeCheckError("Expresión pythonCheck vacía")
    if len(expression) > 1000:
        raise SafeCheckError("Expresión pythonCheck excede longitud máxima (1000 chars)")

    try:
        tree = ast.parse(expression.strip(), mode="eval")
    except SyntaxError as exc:
        raise SafeCheckError(f"Error de sintaxis en pythonCheck: {exc.msg}") from exc

    node_count = sum(1 for _ in ast.walk(tree))
    if node_count > MAX_AST_NODES:
        raise SafeCheckError(f"Expresión demasiado compleja ({node_count} nodos AST)")

    def _eval(node: ast.AST) -> Any:
        if isinstance(node, ast.Expression):
            return _eval(node.body)

        if isinstance(node, ast.Constant):
            val = node.value
            if isinstance(val, bool):
                return val
            if isinstance(val, (int, float)):
                if isinstance(val, int) and val.bit_length() > 256:
                    raise SafeCheckError("Entero literal excede 256 bits")
                return val
            raise SafeCheckError(f"Literal no permitido en pythonCheck: {type(val).__name__}")

        if isinstance(node, ast.Name):
            if node.id in SAFE_CONSTANTS:
                return SAFE_CONSTANTS[node.id]
            raise SafeCheckError(f"Identificador no permitido en pythonCheck: '{node.id}'")

        if isinstance(node, (ast.Tuple, ast.List)):
            return [_eval(elt) for elt in node.elts]

        if isinstance(node, ast.UnaryOp):
            operand = _eval(node.operand)
            if isinstance(node.op, ast.UAdd):
                if isinstance(operand, bool) or not isinstance(operand, (int, float, fractions.Fraction)):
                    raise SafeCheckError("Operador unario '+' requiere número")
                return +operand
            if isinstance(node.op, ast.USub):
                if isinstance(operand, bool) or not isinstance(operand, (int, float, fractions.Fraction)):
                    raise SafeCheckError("Operador unario '-' requiere número")
                return -operand
            if isinstance(node.op, ast.Not):
                return not bool(operand)
            raise SafeCheckError(f"Operador unario no soportado: {type(node.op).__name__}")

        if isinstance(node, ast.BinOp):
            left = _eval(node.left)
            right = _eval(node.right)
            if isinstance(left, bool) or isinstance(right, bool):
                raise SafeCheckError("No se permiten booleanos en operaciones aritméticas")
            if not isinstance(left, (int, float, fractions.Fraction)) or not isinstance(
                right, (int, float, fractions.Fraction)
            ):
                raise SafeCheckError("Operación binaria requiere operandos numéricos")
            try:
                if isinstance(node.op, ast.Add):
                    return left + right
                if isinstance(node.op, ast.Sub):
                    return left - right
                if isinstance(node.op, ast.Mult):
                    return left * right
                if isinstance(node.op, ast.Div):
                    if isinstance(left, fractions.Fraction) or isinstance(right, fractions.Fraction):
                        return fractions.Fraction(left) / fractions.Fraction(right)
                    return left / right
                if isinstance(node.op, ast.FloorDiv):
                    return left // right
                if isinstance(node.op, ast.Mod):
                    return left % right
                if isinstance(node.op, ast.Pow):
                    return _guarded_pow(left, right)
            except ZeroDivisionError as exc:
                raise SafeCheckError("División por cero en pythonCheck") from exc
            raise SafeCheckError(f"Operador binario no soportado: {type(node.op).__name__}")

        if isinstance(node, ast.BoolOp):
            if isinstance(node.op, ast.And):
                for val_node in node.values:
                    if not bool(_eval(val_node)):
                        return False
                return True
            if isinstance(node.op, ast.Or):
                for val_node in node.values:
                    if bool(_eval(val_node)):
                        return True
                return False
            raise SafeCheckError(f"Operador booleano no soportado: {type(node.op).__name__}")

        if isinstance(node, ast.Compare):
            left = _eval(node.left)
            for op, comp_node in zip(node.ops, node.comparators):
                right = _eval(comp_node)
                if isinstance(op, ast.Eq):
                    ok = _values_equal(left, right)
                elif isinstance(op, ast.NotEq):
                    ok = not _values_equal(left, right)
                elif isinstance(op, ast.Lt):
                    ok = left < right
                elif isinstance(op, ast.LtE):
                    ok = left < right or _values_equal(left, right)
                elif isinstance(op, ast.Gt):
                    ok = left > right
                elif isinstance(op, ast.GtE):
                    ok = left > right or _values_equal(left, right)
                else:
                    raise SafeCheckError(f"Comparador no permitido: {type(op).__name__}")
                if not ok:
                    return False
                left = right
            return True

        if isinstance(node, ast.Call):
            if not isinstance(node.func, ast.Name):
                raise SafeCheckError("Solo se permiten llamadas directas a funciones matemáticas autorizadas")
            if node.keywords:
                for kw in node.keywords:
                    if kw.arg not in ("rel_tol", "abs_tol") or node.func.id != "isclose":
                        raise SafeCheckError(f"Argumento nombrado no permitido: {kw.arg}")
            fn_name = node.func.id
            fn = SAFE_FUNCTIONS.get(fn_name)
            if fn is None:
                raise SafeCheckError(f"Función no permitida en pythonCheck: '{fn_name}'")
            args = [_eval(arg) for arg in node.args]
            kwargs = {kw.arg: _eval(kw.value) for kw in node.keywords if kw.arg}
            try:
                return fn(*args, **kwargs)
            except SafeCheckError:
                raise
            except Exception as exc:  # noqa: BLE001
                raise SafeCheckError(f"Error al evaluar {fn_name}: {exc}") from exc

        raise SafeCheckError(f"Nodo AST no permitido en pythonCheck: {type(node).__name__}")

    return _eval(tree)


def _extract_items_from_root(data: Any) -> list[Any]:
    if isinstance(data, list):
        return data
    if isinstance(data, dict):
        for key in ("exercises", "questions", "items"):
            if isinstance(data.get(key), list):
                return data[key]
    raise ValueError("El JSON debe ser una lista de ejercicios o un objeto con clave 'exercises'/'questions'.")


def _extract_prompt_text(item: dict[str, Any]) -> str:
    for key in ("promptLatex", "prompt_latex", "prompt"):
        val = item.get(key)
        if isinstance(val, str) and val.strip():
            return val.strip()
    for key in ("promptBlocks", "prompt_blocks"):
        blocks = item.get(key)
        if isinstance(blocks, list) and blocks:
            return generate_d1_seed.blocks_to_latex(blocks).strip()
    return ""


def _extract_options(raw_options: Any) -> list[tuple[str, str]]:
    """Normaliza `options` en lista `[(key, text), ...]`."""
    if raw_options is None:
        return []
    out: list[tuple[str, str]] = []
    if isinstance(raw_options, dict):
        for k, v in raw_options.items():
            key = str(k).strip().upper()
            text = str(v).strip() if not isinstance(v, list) else generate_d1_seed.inline_nodes_to_latex(v).strip()
            out.append((key, text))
        return out
    if isinstance(raw_options, list):
        for opt in raw_options:
            if not isinstance(opt, dict):
                out.append(("", ""))
                continue
            key = str(opt.get("key") or opt.get("label") or "").strip().upper()
            if isinstance(opt.get("content"), list):
                text = generate_d1_seed.inline_nodes_to_latex(opt["content"]).strip()
            else:
                text = str(opt.get("text") or opt.get("latex") or opt.get("value") or "").strip()
            out.append((key, text))
        return out
    raise ValueError("'options' debe ser una lista o diccionario")


def _try_parse_option_numeric(opt_text: str) -> Any | None:
    """Intenta convertir una opción numérica simple (ej. `$-8$`, `3/4`, `1,25`) para cotejar con pythonCheck."""
    cleaned = opt_text.strip().strip("$").strip()
    cleaned = cleaned.replace("\\,", "").replace(" ", "").replace("{,}", ".")
    m_frac = re.fullmatch(r"(-?)\\(?:d?frac)\{([+-]?\d+)\}\{([+-]?\d+)\}", cleaned)
    if m_frac:
        sign = -1 if m_frac.group(1) == "-" else 1
        num = int(m_frac.group(2))
        den = int(m_frac.group(3))
        if den != 0:
            return sign * fractions.Fraction(num, den)
    if re.fullmatch(r"[+-]?\d+/\d+", cleaned):
        num_s, den_s = cleaned.split("/", 1)
        if int(den_s) != 0:
            return fractions.Fraction(int(num_s), int(den_s))
    if re.fullmatch(r"[+-]?\d+(?:\.\d+)?", cleaned):
        return float(cleaned) if "." in cleaned else int(cleaned)
    return None


def _verify_python_check(spec: Any, correct_option_text: str | None) -> None:
    if isinstance(spec, dict):
        expr = spec.get("expr") or spec.get("expression")
        if not isinstance(expr, str):
            raise SafeCheckError("pythonCheck objeto requiere campo string 'expr'")
        actual = eval_safe_ast(expr)
        if "expected" not in spec:
            if actual is not True:
                raise SafeCheckError(f"pythonCheck '{expr}' evaluó a {actual!r} (se esperaba True)")
            return
        expected_raw = spec["expected"]
        expected = eval_safe_ast(expected_raw) if isinstance(expected_raw, str) else expected_raw
        if not _values_equal(actual, expected):
            raise SafeCheckError(f"pythonCheck '{expr}' dio {actual!r} != expected {expected!r}")
        return

    if isinstance(spec, str):
        result = eval_safe_ast(spec)
        if isinstance(result, bool):
            if not result:
                raise SafeCheckError(f"pythonCheck '{spec}' evaluó a False")
            return
        if isinstance(result, (int, float, fractions.Fraction)) and correct_option_text is not None:
            opt_num = _try_parse_option_numeric(correct_option_text)
            if opt_num is None:
                raise SafeCheckError(
                    f"pythonCheck '{spec}' retornó número ({result!r}), pero la alternativa correcta "
                    f"('{correct_option_text}') no es un literal numérico directo; usa una comparación '==' que evalúe a True."
                )
            if not _values_equal(result, opt_num):
                raise SafeCheckError(
                    f"pythonCheck '{spec}' dio {result!r}, distinto de la alternativa correcta ({opt_num!r})"
                )
            return
        raise SafeCheckError("pythonCheck debe evaluar a True o coincidir numéricamente con la opción correcta")

    raise SafeCheckError("pythonCheck debe ser un string o un objeto {'expr', 'expected'}")


def verify_exercises_data(data: Any) -> dict[str, Any]:
    """Valida estructura, opciones, clave, duplicados y `pythonCheck` de un lote JSON."""
    errors: list[str] = []
    try:
        items = _extract_items_from_root(data)
    except ValueError as exc:
        return {"ok": False, "count": 0, "pythonChecked": 0, "errors": [str(exc)]}

    if not items:
        return {"ok": False, "count": 0, "pythonChecked": 0, "errors": ["La lista de ejercicios está vacía."]}

    seen_ids: set[str] = set()
    seen_prompts: dict[str, int] = {}
    python_checked = 0

    for idx, item in enumerate(items, start=1):
        prefix = f"Ejercicio #{idx}"
        if not isinstance(item, dict):
            errors.append(f"{prefix}: debe ser un objeto JSON.")
            continue

        ex_id = item.get("id")
        if ex_id is not None:
            ex_id_str = str(ex_id).strip()
            if not ex_id_str:
                errors.append(f"{prefix}: 'id' no puede ser vacío.")
            elif ex_id_str in seen_ids:
                errors.append(f"{prefix}: 'id' duplicado '{ex_id_str}'.")
            else:
                seen_ids.add(ex_id_str)

        qtype = str(item.get("questionType") or item.get("question_type") or "multiple_choice").strip()
        if qtype not in VALID_QUESTION_TYPES:
            errors.append(f"{prefix}: questionType inválido '{qtype}'.")
            continue

        diff = item.get("difficulty")
        if diff is not None and str(diff).strip() not in VALID_DIFFICULTIES:
            errors.append(f"{prefix}: difficulty inválida '{diff}' (esperado: basica|media|alta).")

        status = item.get("status")
        if status is not None and str(status).strip() not in VALID_STATUSES:
            errors.append(f"{prefix}: status inválido '{status}' (esperado: draft|published|archived).")

        prompt_text = _extract_prompt_text(item)
        if not prompt_text:
            errors.append(f"{prefix}: falta enunciado ('promptLatex', 'prompt' o 'promptBlocks').")
        else:
            norm_prompt = re.sub(r"\s+", " ", generate_d1_seed.strip_accents(prompt_text).lower()).strip()
            if norm_prompt in seen_prompts:
                errors.append(
                    f"{prefix}: enunciado duplicado respecto al Ejercicio #{seen_prompts[norm_prompt]}."
                )
            else:
                seen_prompts[norm_prompt] = idx

        try:
            options = _extract_options(item.get("options"))
        except ValueError as exc:
            errors.append(f"{prefix}: {exc}")
            continue

        raw_ca = item.get("correctAnswer") if "correctAnswer" in item else item.get("correct_answer")
        correct_key = str(raw_ca).strip().upper() if isinstance(raw_ca, str) and raw_ca.strip() else None

        option_map: dict[str, str] = {}
        if qtype in ("multiple_choice", "graph_choice", "data_sufficiency"):
            expected_keys = ["A", "B", "C", "D", "E"] if qtype == "data_sufficiency" else ["A", "B", "C", "D"]
            if len(options) != len(expected_keys):
                errors.append(
                    f"{prefix} ({qtype}): debe tener exactamente {len(expected_keys)} alternativas "
                    f"({', '.join(expected_keys)}), pero tiene {len(options)}."
                )
            seen_opt_texts: dict[str, str] = {}
            for opt_key, opt_text in options:
                if not opt_key:
                    errors.append(f"{prefix}: alternativa sin clave ('A'..'E').")
                    continue
                if opt_key in option_map:
                    errors.append(f"{prefix}: clave de alternativa duplicada '{opt_key}'.")
                    continue
                if not opt_text:
                    errors.append(f"{prefix}: la alternativa '{opt_key}' tiene texto vacío.")
                    continue
                option_map[opt_key] = opt_text
                norm_opt = re.sub(r"\s+", " ", opt_text).strip().lower()
                if norm_opt in seen_opt_texts:
                    errors.append(
                        f"{prefix}: alternativas '{seen_opt_texts[norm_opt]}' y '{opt_key}' están duplicadas ('{opt_text}')."
                    )
                else:
                    seen_opt_texts[norm_opt] = opt_key

            if list(option_map.keys()) and set(option_map.keys()) != set(expected_keys):
                errors.append(
                    f"{prefix}: las claves de alternativas deben ser {expected_keys}, recibido {sorted(option_map.keys())}."
                )

            if not correct_key:
                errors.append(f"{prefix}: falta 'correctAnswer'.")
            elif correct_key not in option_map:
                errors.append(
                    f"{prefix}: correctAnswer '{correct_key}' no está presente en las opciones {sorted(option_map.keys())}."
                )
        else:
            if correct_key and options and correct_key not in {k for k, _ in options}:
                errors.append(f"{prefix}: correctAnswer '{correct_key}' no coincide con opciones declaradas.")

        py_check = item.get("pythonCheck") if "pythonCheck" in item else item.get("python_check")
        if py_check is not None:
            correct_text = option_map.get(correct_key) if correct_key else None
            try:
                _verify_python_check(py_check, correct_text)
                python_checked += 1
            except SafeCheckError as exc:
                errors.append(f"{prefix}: fallo en pythonCheck -> {exc}")

    return {
        "ok": len(errors) == 0,
        "count": len(items),
        "pythonChecked": python_checked,
        "errors": errors,
    }


def _strip_python_check_fields(data: Any) -> tuple[Any, int]:
    """Remueve `pythonCheck`/`python_check` y marca `verifiedByPython=True` en los ítems verificados."""
    marked = 0

    def _clean_item(item: Any) -> Any:
        nonlocal marked
        if not isinstance(item, dict):
            return item
        had_check = "pythonCheck" in item or "python_check" in item
        cleaned = {k: v for k, v in item.items() if k not in ("pythonCheck", "python_check")}
        if had_check:
            cleaned.setdefault("verifiedByPython", True)
            marked += 1
        return cleaned

    if isinstance(data, list):
        return [_clean_item(x) for x in data], marked
    if isinstance(data, dict):
        out = dict(data)
        for key in ("exercises", "questions", "items"):
            if isinstance(out.get(key), list):
                out[key] = [_clean_item(x) for x in out[key]]
        return out, marked
    return data, 0


def _infer_format(file_path: Path, explicit_format: str | None) -> str:
    if explicit_format:
        fmt = explicit_format.strip().lower()
        if fmt not in VALID_FORMATS:
            raise ValueError(f"Formato no soportado: {explicit_format}")
        return fmt
    ext = file_path.suffix.lower()
    if ext == ".json":
        return "json"
    if ext in (".tex", ".sty"):
        return "latex"
    if ext in (".md", ".markdown"):
        return "markdown"
    return "text"


def _build_auth_headers(key_arg: str | None, token_arg: str | None) -> tuple[dict[str, str], list[str]]:
    """Construye headers de autenticación y una lista de secretos a redactar en cualquier mensaje."""
    ingest_key = (key_arg if key_arg is not None else os.environ.get("PAIDAGO_INGEST_KEY", "")).strip()
    admin_token = (token_arg if token_arg is not None else os.environ.get("PAIDAGO_ADMIN_TOKEN", "")).strip()

    secrets_to_redact = [s for s in (ingest_key, admin_token) if s]
    headers: dict[str, str] = {
        "Accept": "application/json",
        "User-Agent": "PaidagoExerciseBankCLI/1.0",
    }

    if ingest_key:
        if ingest_key.lower().startswith("bearer "):
            raw_tok = ingest_key[7:].strip()
            if raw_tok:
                secrets_to_redact.append(raw_tok)
                headers["Authorization"] = f"Bearer {raw_tok}"
        else:
            headers["X-Ingest-Key"] = ingest_key
    if admin_token and "Authorization" not in headers:
        tok = admin_token[7:].strip() if admin_token.lower().startswith("bearer ") else admin_token
        if tok:
            secrets_to_redact.append(tok)
            headers["Authorization"] = f"Bearer {tok}"

    return headers, secrets_to_redact


def _redact(text: str, secrets: list[str]) -> str:
    out = text
    for secret in secrets:
        if secret:
            out = out.replace(secret, "***REDACTED***")
    return out


def _http_json_request(
    method: str,
    url: str,
    headers: dict[str, str],
    secrets: list[str],
    payload: dict[str, Any] | None = None,
) -> Any:
    req_headers = dict(headers)
    body_bytes: bytes | None = None
    if payload is not None:
        req_headers["Content-Type"] = "application/json; charset=utf-8"
        body_bytes = json.dumps(payload, ensure_ascii=False).encode("utf-8")

    req = urllib.request.Request(url=url, data=body_bytes, headers=req_headers, method=method)
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            raw = resp.read().decode("utf-8", errors="replace")
            return json.loads(raw) if raw.strip() else {}
    except urllib.error.HTTPError as exc:
        err_body = ""
        try:
            err_body = exc.read().decode("utf-8", errors="replace")
        except Exception:  # noqa: BLE001
            err_body = ""
        safe_body = _redact(err_body[:600], secrets)
        raise RuntimeError(f"HTTP {exc.code} en {method} {url}: {safe_body}") from None
    except urllib.error.URLError as exc:
        safe_reason = _redact(str(exc.reason), secrets)
        raise RuntimeError(f"Error de red al conectar con {url}: {safe_reason}") from None


def _resolve_base_url(url_arg: str | None) -> str:
    base = (url_arg if url_arg is not None else os.environ.get("PAIDAGO_API_URL", DEFAULT_API_URL)).strip()
    return (base or DEFAULT_API_URL).rstrip("/")


def cmd_verify_json(args: argparse.Namespace) -> int:
    fpath: Path = args.file
    if not fpath.exists():
        print(f"❌ Archivo no encontrado: {fpath}", file=sys.stderr)
        return 1
    try:
        data = json.loads(fpath.read_text(encoding="utf-8"))
    except json.JSONDecodeError as exc:
        print(f"❌ JSON inválido en {fpath}: {exc}", file=sys.stderr)
        return 1

    report = verify_exercises_data(data)
    if args.json:
        print(json.dumps(report, ensure_ascii=False, indent=2))
    elif report["ok"]:
        print(
            f"✅ verify-json OK ({fpath}): {report['count']} ejercicios válidos, "
            f"{report['pythonChecked']} verificados con pythonCheck AST."
        )
    else:
        print(f"❌ verify-json FALLÓ ({fpath}) con {len(report['errors'])} errores:", file=sys.stderr)
        for err in report["errors"]:
            print(f"  - {err}", file=sys.stderr)
    return 0 if report["ok"] else 1


def cmd_list(args: argparse.Namespace) -> int:
    base_url = _resolve_base_url(args.url)
    headers, secrets = _build_auth_headers(args.key, args.token)

    query: dict[str, str] = {}
    if args.oa:
        query["oa"] = args.oa
    if args.track:
        query["track"] = args.track
    if args.module:
        query["moduleId"] = args.module
    if args.axis:
        query["axis"] = args.axis
    if args.status:
        query["status"] = args.status
    if args.q:
        query["q"] = args.q
    if args.limit is not None:
        query["limit"] = str(args.limit)
    if args.offset is not None:
        query["offset"] = str(args.offset)

    qs = urllib.parse.urlencode(query)
    full_url = f"{base_url}/api/admin/exercises" + (f"?{qs}" if qs else "")

    try:
        resp = _http_json_request("GET", full_url, headers, secrets)
    except RuntimeError as exc:
        print(f"❌ {_redact(str(exc), secrets)}", file=sys.stderr)
        return 1

    if args.json:
        print(_redact(json.dumps(resp, ensure_ascii=False, indent=2), secrets))
        return 0

    items = resp.get("exercises") if isinstance(resp, dict) else None
    if items is None and isinstance(resp, dict):
        items = resp.get("items")
    if items is None and isinstance(resp, list):
        items = resp
    items = items or []
    total = resp.get("total", len(items)) if isinstance(resp, dict) else len(items)
    print(f"📚 Ejercicios encontrados: {len(items)} (total={total})")
    for ex in items:
        if not isinstance(ex, dict):
            continue
        ex_id = ex.get("id", "?")
        track = ex.get("trackId") or ex.get("track_id") or "?"
        status = ex.get("status", "?")
        qtype = ex.get("questionType") or ex.get("question_type") or "?"
        prompt = str(ex.get("promptLatex") or ex.get("prompt_latex") or "").replace("\n", " ")[:80]
        print(f"  - [{status}] {ex_id} ({track} · {qtype}): {prompt}")
    return 0


def cmd_similar(args: argparse.Namespace) -> int:
    base_url = _resolve_base_url(args.url)
    headers, secrets = _build_auth_headers(args.key, args.token)
    safe_id = urllib.parse.quote(args.exercise_id.strip(), safe="")
    qs = urllib.parse.urlencode({"limit": str(args.limit)})
    full_url = f"{base_url}/api/admin/exercises/{safe_id}/similar?{qs}"

    try:
        resp = _http_json_request("GET", full_url, headers, secrets)
    except RuntimeError as exc:
        print(f"❌ {_redact(str(exc), secrets)}", file=sys.stderr)
        return 1

    if args.json:
        print(_redact(json.dumps(resp, ensure_ascii=False, indent=2), secrets))
        return 0

    matches = (
        resp.get("similar")
        or resp.get("matches")
        or resp.get("localMatches")
        or resp.get("exercises")
        or []
        if isinstance(resp, dict)
        else (resp if isinstance(resp, list) else [])
    )
    print(f"🔎 Similares para {args.exercise_id}: {len(matches)} coincidencias")
    for match in matches:
        if not isinstance(match, dict):
            continue
        ex = match.get("exercise") if isinstance(match.get("exercise"), dict) else match
        score = match.get("score")
        score_str = f" (score={score:.3f})" if isinstance(score, (int, float)) else ""
        ex_id = ex.get("id", "?")
        prompt = str(ex.get("promptLatex") or ex.get("prompt_latex") or "").replace("\n", " ")[:80]
        print(f"  - {ex_id}{score_str}: {prompt}")
    return 0


def cmd_ingest(args: argparse.Namespace) -> int:
    fpath: Path = args.file
    if not fpath.exists():
        print(f"❌ Archivo no encontrado: {fpath}", file=sys.stderr)
        return 1

    try:
        input_format = _infer_format(fpath, args.format)
    except ValueError as exc:
        print(f"❌ {exc}", file=sys.stderr)
        return 1

    raw_text = fpath.read_text(encoding="utf-8")
    content_to_send = raw_text
    verified_count = 0

    if input_format == "json":
        try:
            parsed_json = json.loads(raw_text)
        except json.JSONDecodeError as exc:
            print(f"❌ JSON inválido en {fpath}: {exc}", file=sys.stderr)
            return 1
        if not args.skip_verify:
            report = verify_exercises_data(parsed_json)
            if not report["ok"]:
                print(f"❌ Verificación local previa a ingesta falló ({fpath}):", file=sys.stderr)
                for err in report["errors"]:
                    print(f"  - {err}", file=sys.stderr)
                return 1
            verified_count = report["pythonChecked"]
        cleaned_json, _ = _strip_python_check_fields(parsed_json)
        content_to_send = json.dumps(cleaned_json, ensure_ascii=False)

    defaults: dict[str, Any] = {
        "trackId": args.track,
        "axisId": args.axis,
        "status": args.status,
    }
    if args.module:
        defaults["moduleId"] = args.module
    if args.difficulty:
        defaults["difficulty"] = args.difficulty
    if args.oa:
        oa_list = [part.strip() for part in args.oa.split(",") if part.strip()]
        if oa_list:
            defaults["oaCodes"] = oa_list

    payload: dict[str, Any] = {
        "title": args.title or fpath.stem,
        "inputFormat": input_format,
        "content": content_to_send,
        "defaults": defaults,
    }

    base_url = _resolve_base_url(args.url)
    headers, secrets = _build_auth_headers(args.key, args.token)
    target_url = f"{base_url}/api/admin/exercises/ingest"

    if args.dry_run:
        redacted_headers = {
            k: ("***REDACTED***" if k.lower() in ("x-ingest-key", "authorization") else v)
            for k, v in headers.items()
        }
        summary = {
            "dryRun": True,
            "endpoint": f"POST {target_url}",
            "headers": redacted_headers,
            "title": payload["title"],
            "inputFormat": input_format,
            "contentBytes": len(content_to_send.encode("utf-8")),
            "pythonChecked": verified_count,
            "defaults": defaults,
        }
        print(_redact(json.dumps(summary, ensure_ascii=False, indent=2), secrets))
        return 0

    if "X-Ingest-Key" not in headers and "Authorization" not in headers:
        print(
            "❌ Falta credencial de ingesta: define PAIDAGO_INGEST_KEY (o --key) "
            "o PAIDAGO_ADMIN_TOKEN (o --token).",
            file=sys.stderr,
        )
        return 1

    try:
        resp = _http_json_request("POST", target_url, headers, secrets, payload=payload)
    except RuntimeError as exc:
        print(f"❌ {_redact(str(exc), secrets)}", file=sys.stderr)
        return 1

    if args.json:
        print(_redact(json.dumps(resp, ensure_ascii=False, indent=2), secrets))
    else:
        created = (
            resp.get("itemsCreated")
            or resp.get("createdCount")
            or (len(resp["exercises"]) if isinstance(resp, dict) and isinstance(resp.get("exercises"), list) else None)
            or (len(resp["created"]) if isinstance(resp, dict) and isinstance(resp.get("created"), list) else None)
        )
        batch_id = resp.get("batchId") or (resp.get("batch", {}) or {}).get("id") if isinstance(resp, dict) else None
        extra = f" (lote: {batch_id})" if batch_id else ""
        count_txt = f"{created} ejercicios" if created is not None else "respuesta OK"
        print(f"✅ Ingesta completada en {target_url}: {count_txt}{extra} [status={args.status}].")
    return 0


def cmd_export_seed(args: argparse.Namespace) -> int:
    stats = generate_d1_seed.generate_seed(args.content_dir, args.out)
    print(
        f"✅ Seed exportado en {args.out}: "
        f"{stats['modules_processed']} módulos, "
        f"{stats['exercises_generated']} ejercicios ({stats['sql_bytes']} bytes)."
    )
    return 0


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="exercise_bank_cli.py",
        description="CLI de banco de ejercicios Paidago (consulta, verificación AST en Python e ingesta autenticada).",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    # list
    p_list = sub.add_parser("list", help="Consulta GET /api/admin/exercises")
    p_list.add_argument("--oa", help="Filtrar por código OA MINEDUC (ej. 'MA1M OA 01')")
    p_list.add_argument("--track", help="Filtrar por ruta/curso (1m, 2m, 3m, 4m, paes-m1, paes-m2)")
    p_list.add_argument("--module", help="Filtrar por moduleId")
    p_list.add_argument("--axis", help="Filtrar por eje (numeros, algebra_funciones, geometria, probabilidad_estadistica)")
    p_list.add_argument("--status", choices=sorted(VALID_STATUSES), help="Filtrar por estado")
    p_list.add_argument("--q", help="Texto de búsqueda libre")
    p_list.add_argument("--limit", type=int, default=25, help="Máximo de filas a retornar (default: 25)")
    p_list.add_argument("--offset", type=int, default=0, help="Desplazamiento de paginación")
    p_list.add_argument("--url", help=f"URL base del API (default: PAIDAGO_API_URL o {DEFAULT_API_URL})")
    p_list.add_argument("--key", help="Clave X-Ingest-Key (default: PAIDAGO_INGEST_KEY)")
    p_list.add_argument("--token", help="Bearer Admin JWT (default: PAIDAGO_ADMIN_TOKEN)")
    p_list.add_argument("--json", action="store_true", help="Imprimir respuesta JSON cruda")
    p_list.set_defaults(func=cmd_list)

    # similar
    p_sim = sub.add_parser("similar", help="Consulta GET /api/admin/exercises/<id>/similar")
    p_sim.add_argument("exercise_id", help="ID del ejercicio base (ej. seed-paes-m1-01-q001)")
    p_sim.add_argument("--limit", type=int, default=8, help="Cantidad máxima de similares (default: 8)")
    p_sim.add_argument("--url", help=f"URL base del API (default: PAIDAGO_API_URL o {DEFAULT_API_URL})")
    p_sim.add_argument("--key", help="Clave X-Ingest-Key (default: PAIDAGO_INGEST_KEY)")
    p_sim.add_argument("--token", help="Bearer Admin JWT (default: PAIDAGO_ADMIN_TOKEN)")
    p_sim.add_argument("--json", action="store_true", help="Imprimir respuesta JSON cruda")
    p_sim.set_defaults(func=cmd_similar)

    # verify-json
    p_ver = sub.add_parser("verify-json", help="Valida esquema, opciones, claves, duplicados y pythonCheck (AST)")
    p_ver.add_argument("file", type=Path, help="Ruta al archivo .json de ejercicios")
    p_ver.add_argument("--json", action="store_true", help="Imprimir reporte en JSON")
    p_ver.set_defaults(func=cmd_verify_json)

    # ingest
    p_ing = sub.add_parser("ingest", help="Envía POST /api/admin/exercises/ingest")
    p_ing.add_argument("file", type=Path, help="Archivo de ejercicios (.json, .tex, .md, .txt)")
    p_ing.add_argument("--url", help=f"URL base del API (default: PAIDAGO_API_URL o {DEFAULT_API_URL})")
    p_ing.add_argument("--key", help="Clave X-Ingest-Key (default: PAIDAGO_INGEST_KEY)")
    p_ing.add_argument("--token", help="Bearer Admin JWT (default: PAIDAGO_ADMIN_TOKEN)")
    p_ing.add_argument("--format", choices=sorted(VALID_FORMATS), help="Formato de entrada (auto por extensión si se omite)")
    p_ing.add_argument("--title", help="Título del lote de ingesta")
    p_ing.add_argument("--track", default="paes-m1", help="Track por defecto (default: paes-m1)")
    p_ing.add_argument("--axis", default="numeros", help="Eje por defecto (default: numeros)")
    p_ing.add_argument("--module", help="Módulo destino opcional (moduleId)")
    p_ing.add_argument("--oa", help="Códigos OA separados por coma (ej. 'MA1M OA 01,MA1M OA 02')")
    p_ing.add_argument("--difficulty", choices=sorted(VALID_DIFFICULTIES), help="Dificultad por defecto")
    p_ing.add_argument("--status", default="draft", choices=sorted(VALID_STATUSES), help="Estado inicial (default: draft)")
    p_ing.add_argument("--skip-verify", action="store_true", help="Omitir verify-json local antes de enviar JSON")
    p_ing.add_argument("--dry-run", action="store_true", help="Validar y mostrar resumen sin enviar petición HTTP")
    p_ing.add_argument("--json", action="store_true", help="Imprimir respuesta JSON cruda")
    p_ing.set_defaults(func=cmd_ingest)

    # export-seed
    p_exp = sub.add_parser("export-seed", help="Regenera api/seed/seed_exercises.sql vía generate_d1_seed.py")
    p_exp.add_argument(
        "--content-dir",
        type=Path,
        default=generate_d1_seed.DEFAULT_CONTENT_DIR,
        help="Directorio de contenido compilado (web/public/content)",
    )
    p_exp.add_argument(
        "--out",
        type=Path,
        default=generate_d1_seed.DEFAULT_OUT_PATH,
        help="Archivo SQL destino (api/seed/seed_exercises.sql)",
    )
    p_exp.set_defaults(func=cmd_export_seed)

    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)
    return int(args.func(args))


if __name__ == "__main__":
    sys.exit(main())
