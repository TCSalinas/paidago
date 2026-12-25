#!/usr/bin/env bash
# Paidago — Despliegue seguro 1-comando a Cloudflare Workers + Static Assets + D1
# GUARDRAIL OBLIGATORIO: Solo permite desplegar en la cuenta tomas9276@gmail.com.

set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

REQUIRED_EMAIL="tomas9276@gmail.com"
FORBIDDEN_EMAIL="arvinea.organic@gmail.com"
DB_NAME="paidago-db"
PLACEHOLDER_DB_ID="00000000-0000-0000-0000-000000000000"
WRANGLER_CONFIG="${ROOT_DIR}/api/wrangler.jsonc"
SEED_FILE_ABS="${ROOT_DIR}/api/seed/seed_exercises.sql"
# NOTA: `npx --workspace=api` ejecuta wrangler con CWD dentro de `api/`,
# por lo que el path relativo desde `api/` es `seed/seed_exercises.sql`.
SEED_FILE_FROM_API="seed/seed_exercises.sql"

DRY_RUN=0
CHECK_ACCOUNT_ONLY=0
SKIP_SEED=0
WRITE_D1_ID=0

usage() {
  cat <<'EOF'
Uso: bash scripts/deploy_cloudflare.sh [opciones]

Opciones:
  --dry-run         Verifica herramientas, configuración, higiene, build de contenido,
                    seed SQL y build frontend sin exigir login ni tocar Cloudflare remoto.
  --check-account   Verifica únicamente que Wrangler esté autenticado en tomas9276@gmail.com.
  --skip-seed       Omite la ejecución remota de api/seed/seed_exercises.sql en D1.
  --write-d1-id     Si database_id sigue en 0000..., escribe automáticamente el UUID
                    detectado/creado de paidago-db en api/wrangler.jsonc.
  -h, --help        Muestra esta ayuda.
EOF
}

while [[ $# -gt 0 ]]; do
  case "$1" in
    --dry-run)
      DRY_RUN=1
      shift
      ;;
    --check-account)
      CHECK_ACCOUNT_ONLY=1
      shift
      ;;
    --skip-seed)
      SKIP_SEED=1
      shift
      ;;
    --write-d1-id)
      WRITE_D1_ID=1
      shift
      ;;
    -h|--help)
      usage
      exit 0
      ;;
    *)
      echo "❌ Opción desconocida: $1" >&2
      usage >&2
      exit 1
      ;;
  esac
done

echo "🔎 Verificando herramientas locales (npm, python3)..."
command -v npm >/dev/null 2>&1 || { echo "❌ Falta 'npm' (requiere Node.js >= 22)." >&2; exit 1; }
command -v python3 >/dev/null 2>&1 || { echo "❌ Falta 'python3' (requiere Python >= 3.10)." >&2; exit 1; }
[[ -f "${WRANGLER_CONFIG}" ]] || { echo "❌ No existe ${WRANGLER_CONFIG}." >&2; exit 1; }

read_wrangler_db_id() {
  python3 - "${WRANGLER_CONFIG}" <<'PY'
import json, re, sys
from pathlib import Path

raw = Path(sys.argv[1]).read_text(encoding="utf-8")
# Remover comentarios // y /* */ preservando strings JSON
pattern = re.compile(r'("(?:\\.|[^"\\])*")|//[^\n]*|/\*.*?\*/', re.DOTALL)
cleaned = pattern.sub(lambda m: m.group(1) if m.group(1) else "", raw)
cleaned = re.sub(r",(\s*[}\]])", r"\1", cleaned)
cfg = json.loads(cleaned)
dbs = cfg.get("d1_databases") or []
print(dbs[0].get("database_id", "") if dbs else "")
PY
}

verify_cloudflare_account() {
  echo "🔐 Verificando identidad de Cloudflare en Wrangler (guardrail obligatorio)..."
  local whoami_out
  whoami_out="$(npx --workspace=api wrangler whoami 2>&1 || true)"

  if grep -Fqi "${FORBIDDEN_EMAIL}" <<<"${whoami_out}"; then
    cat >&2 <<EOF
❌ ABORTADO POR SEGURIDAD DE CUENTA:
   Wrangler está autenticado con '${FORBIDDEN_EMAIL}', cuenta PROHIBIDA para Paidago.
   El despliegue debe realizarse EXCLUSIVAMENTE con '${REQUIRED_EMAIL}'.

   Ejecuta para cambiar de cuenta:
     npx --workspace=api wrangler logout
     npx --workspace=api wrangler login
   (Inicia sesión en el navegador con ${REQUIRED_EMAIL})
EOF
    exit 1
  fi

  if ! grep -Fqi "${REQUIRED_EMAIL}" <<<"${whoami_out}"; then
    cat >&2 <<EOF
❌ ABORTADO: Wrangler no está autenticado con '${REQUIRED_EMAIL}'.
   Paidago solo puede desplegarse bajo la cuenta '${REQUIRED_EMAIL}'.

   Autentícate ejecutando:
     npx --workspace=api wrangler login
   y selecciona explícitamente la cuenta ${REQUIRED_EMAIL}.
EOF
    exit 1
  fi

  echo "✅ Cuenta Cloudflare verificada: ${REQUIRED_EMAIL}"
}

if [[ "${CHECK_ACCOUNT_ONLY}" -eq 1 ]]; then
  verify_cloudflare_account
  exit 0
fi

if [[ "${DRY_RUN}" -eq 0 ]]; then
  verify_cloudflare_account
else
  echo "🧪 Modo --dry-run activo: se validará el pipeline completo local sin conectar a Cloudflare."
fi

echo "1️⃣ [1/9] Verificando higiene del repositorio..."
npm run hygiene:check

echo "2️⃣ [2/9] Compilando y validando contenido LaTeX -> JSON/SVG (KaTeX estricto)..."
npm run content:build

echo "3️⃣ [3/9] Generando seed determinista D1 (api/seed/seed_exercises.sql)..."
python3 scripts/generate_d1_seed.py

echo "4️⃣ [4/9] Compilando frontend web para Cloudflare Workers Static Assets (same-origin)..."
VITE_BASE_PATH=/ VITE_API_URL= npm --workspace=web run build

CURRENT_DB_ID="$(read_wrangler_db_id)"

if [[ "${DRY_RUN}" -eq 1 ]]; then
  echo "ℹ️  [Dry-Run] database_id actual en api/wrangler.jsonc: ${CURRENT_DB_ID:-<vacío>}"
  if [[ -z "${CURRENT_DB_ID}" || "${CURRENT_DB_ID}" == "${PLACEHOLDER_DB_ID}" ]]; then
    echo "⚠️  [Dry-Run] Antes del primer deploy real deberás crear/vincular '${DB_NAME}' y actualizar database_id en api/wrangler.jsonc."
  fi
  echo "✅ Dry-run finalizado correctamente (build web + seed D1 + validaciones OK)."
  exit 0
fi

echo "5️⃣ [5/9] Verificando base de datos D1 '${DB_NAME}'..."
if [[ -z "${CURRENT_DB_ID}" || "${CURRENT_DB_ID}" == "${PLACEHOLDER_DB_ID}" ]]; then
  echo "⚠️  database_id en api/wrangler.jsonc sigue en placeholder (${PLACEHOLDER_DB_ID})."
  echo "   Buscando '${DB_NAME}' en la cuenta ${REQUIRED_EMAIL}..."
  D1_LIST_JSON="$(npx --workspace=api wrangler d1 list --json 2>/dev/null || echo "[]")"
  DETECTED_ID="$(python3 - "${DB_NAME}" "${D1_LIST_JSON}" <<'PY'
import json, sys
target = sys.argv[1]
try:
    items = json.loads(sys.argv[2])
except Exception:
    items = []
for item in items if isinstance(items, list) else []:
    if isinstance(item, dict) and item.get("name") == target:
        print(item.get("uuid") or item.get("database_id") or "")
        break
PY
)"

  if [[ -z "${DETECTED_ID}" ]]; then
    echo "   No existe '${DB_NAME}' aún; creándola en Cloudflare D1..."
    CREATE_OUT="$(npx --workspace=api wrangler d1 create "${DB_NAME}" 2>&1)"
    DETECTED_ID="$(python3 - "${CREATE_OUT}" <<'PY'
import re, sys
m = re.search(r"[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}", sys.argv[1])
print(m.group(0) if m else "")
PY
)"
  fi

  if [[ -z "${DETECTED_ID}" ]]; then
    echo "❌ No se pudo obtener el UUID de '${DB_NAME}'. Ejecuta manualmente:" >&2
    echo "   npx --workspace=api wrangler d1 create ${DB_NAME}" >&2
    echo "   y copia el database_id en api/wrangler.jsonc." >&2
    exit 1
  fi

  if [[ "${WRITE_D1_ID}" -eq 1 ]]; then
    python3 - "${WRANGLER_CONFIG}" "${PLACEHOLDER_DB_ID}" "${DETECTED_ID}" <<'PY'
import sys
from pathlib import Path
p = Path(sys.argv[1])
p.write_text(p.read_text(encoding="utf-8").replace(sys.argv[2], sys.argv[3], 1), encoding="utf-8")
PY
    echo "✅ api/wrangler.jsonc actualizado con database_id: ${DETECTED_ID}"
  else
    cat <<EOF
📌 Base D1 '${DB_NAME}' lista con UUID:
     database_id = "${DETECTED_ID}"

   Actualiza "database_id" en api/wrangler.jsonc reemplazando "${PLACEHOLDER_DB_ID}"
   por "${DETECTED_ID}" (o vuelve a ejecutar con --write-d1-id) y relanza este script.
EOF
    exit 1
  fi
fi

echo "6️⃣ [6/9] Aplicando migraciones remotas en D1 (${DB_NAME})..."
npx --workspace=api wrangler d1 migrations apply "${DB_NAME}" --remote

if [[ "${SKIP_SEED}" -eq 1 ]]; then
  echo "7️⃣ [7/9] Omitiendo seed remoto (--skip-seed)."
else
  [[ -f "${SEED_FILE_ABS}" ]] || { echo "❌ No existe ${SEED_FILE_ABS}" >&2; exit 1; }
  echo "7️⃣ [7/9] Ejecutando seed idempotente remoto (${SEED_FILE_ABS})..."
  npx --workspace=api wrangler d1 execute "${DB_NAME}" --remote --file="${SEED_FILE_FROM_API}"
fi

echo "8️⃣ [8/9] Verificando nombres de secrets configurados en Cloudflare Worker (sin leer valores)..."
SECRETS_JSON="$(npx --workspace=api wrangler secret list --format json 2>/dev/null || echo "[]")"
python3 - "${SECRETS_JSON}" <<'PY'
import json, sys

try:
    items = json.loads(sys.argv[1])
except Exception:
    items = []

names = {
    str(item.get("name"))
    for item in (items if isinstance(items, list) else [])
    if isinstance(item, dict) and item.get("name")
}

required = ["JWT_SECRET"]
optional = ["INGEST_API_KEY", "GEMINI_API_KEY"]

for sec in required:
    state = "✅ configurado" if sec in names else "⚠️  PENDIENTE (obligatorio para login/sesiones)"
    print(f"   - {sec}: {state}")
for sec in optional:
    state = "✅ configurado" if sec in names else "ℹ️  no configurado (opcional)"
    print(f"   - {sec}: {state}")

if "JWT_SECRET" not in names:
    print("   👉 Recuerda definir JWT_SECRET con: npx --workspace=api wrangler secret put JWT_SECRET")
if "INGEST_API_KEY" not in names:
    print("   👉 Para usar exercise_bank_cli.py:  npx --workspace=api wrangler secret put INGEST_API_KEY")
if "GEMINI_API_KEY" not in names:
    print("   👉 Para variantes IA / PDF / imagen: npx --workspace=api wrangler secret put GEMINI_API_KEY")
PY

echo "9️⃣ [9/9] Desplegando Worker unificado + Static Assets en Cloudflare (${REQUIRED_EMAIL})..."
npx --workspace=api wrangler deploy

echo "🎉 Despliegue de Paidago completado con éxito en Cloudflare Workers."
