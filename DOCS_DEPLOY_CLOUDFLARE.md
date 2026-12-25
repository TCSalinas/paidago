# Guía de Desarrollo Local, Despliegue en Cloudflare Workers e Ingesta de Ejercicios (Paidago)

Esta guía documenta paso a paso cómo ejecutar **Paidago** en modo full-stack local (Frontend React + Cloudflare Worker API + D1 SQLite), cómo desplegar a producción de forma segura exclusivamente bajo la cuenta **`tomas9276@gmail.com`**, cómo activar el despliegue continuo en GitHub Actions en reemplazo de GitHub Pages y cómo operar el CLI de banco de ejercicios (`scripts/exercise_bank_cli.py`).

---

## Regla crítica de cuenta Cloudflare

> **IMPORTANTE:** Todo despliegue de Paidago debe realizarse **EXCLUSIVAMENTE** con la cuenta de Cloudflare **`tomas9276@gmail.com`**.
> - **Nunca** uses herramientas MCP de Cloudflare conectadas a `arvinea.organic@gmail.com`.
> - El script `scripts/deploy_cloudflare.sh` incorpora un **guardrail automático** que verifica `wrangler whoami` y **aborta de inmediato** si detecta `arvinea.organic@gmail.com` o si no está autenticado como `tomas9276@gmail.com`.

---

## A. Ejecutar Paidago Full-Stack en Local

Requisitos previos: **Node.js >= 22** y **Python >= 3.10**.

### 1. Instalar dependencias y configurar `api/.dev.vars`

```bash
npm install
cp api/.dev.vars.example api/.dev.vars
```

Edita `api/.dev.vars` (este archivo está ignorado por `.gitignore`; nunca lo subas a Git) y define valores locales seguros:

```dotenv
JWT_SECRET=secreto-local-desarrollo-paidago-minimo-32-caracteres
INGEST_API_KEY=clave-local-ingesta-paidago-desarrollo
# Opcional: habilita generación de ejercicios isomórficos con Gemini e ingesta PDF/imagen
# GEMINI_API_KEY=tu_clave_gemini_opcional
# GEMINI_MODEL=gemini-2.5-flash
```

### 2. Aplicar migraciones D1 locales y poblar el banco de ejercicios

```bash
# Aplica 0001_init.sql + 0002_admin_cms_exercise_bank.sql en SQLite local (.wrangler)
npm run db:migrate:local

# Genera api/seed/seed_exercises.sql desde web/public/content y lo carga en D1 local
npm run db:seed:local
```

> **Nota sobre rutas en npm workspaces:** `npx --workspace=api wrangler ...` cambia el directorio de trabajo a `api/`, por lo que el script `db:seed:local` pasa `--file=seed/seed_exercises.sql` (que apunta a `api/seed/seed_exercises.sql`).

### 3. Levantar el entorno local

Tienes dos modalidades de desarrollo:

- **Modo Full-Stack unificado en un solo puerto (`http://127.0.0.1:8787`)** — idéntico a producción (Worker sirviendo Static Assets + `/api/*` same-origin):
  ```bash
  VITE_BASE_PATH=/ VITE_API_URL= npm run build:web
  npm run dev:full
  ```
- **Modo Hot-Reload (Vite en `:5173` con proxy `/api` hacia Wrangler en `:8787`)**:
  ```bash
  # Terminal 1: Worker + D1 local
  npm run dev:full

  # Terminal 2: Vite con HMR
  npm run dev:web
  ```

Al registrarte en `/cuenta` con el correo **`tomas9276@gmail.com`** (definido en `ADMIN_EMAILS` de `api/wrangler.jsonc`), tu cuenta recibe automáticamente rol `admin` y habilita el **Panel de Administración** (`/admin`).

---

## B. Primer Despliegue a Producción en Cloudflare (`tomas9276@gmail.com`)

### 1. Autenticar Wrangler en la cuenta correcta

```bash
# Si alguna vez iniciaste sesión con otra cuenta, cierra sesión primero:
npx --workspace=api wrangler logout

# Inicia sesión en el navegador EXCLUSIVAMENTE con tomas9276@gmail.com:
npx --workspace=api wrangler login

# Comprueba el guardrail de cuenta:
bash scripts/deploy_cloudflare.sh --check-account
```

### 2. Crear la base de datos D1 `paidago-db`

```bash
npx --workspace=api wrangler d1 create paidago-db
```

Copia el `database_id` (UUID) que entrega Wrangler y reemplaza `"00000000-0000-0000-0000-000000000000"` en `api/wrangler.jsonc` (además de ajustar `APP_URL` y `ALLOWED_ORIGINS` a tu dominio `.workers.dev` o dominio propio si corresponde).

> También puedes dejar que el script la detecte/cree automáticamente pasando `--write-d1-id`:
> `bash scripts/deploy_cloudflare.sh --write-d1-id`

### 3. Configurar Secrets de producción en Cloudflare Workers

Ejecuta los siguientes comandos (Wrangler solicitará el valor por entrada estándar sin guardarlo en archivos ni historial):

```bash
# OBLIGATORIO: firma de tokens JWT de sesión (usa una cadena aleatoria >= 32 bytes, ej: openssl rand -hex 32)
npx --workspace=api wrangler secret put JWT_SECRET

# RECOMENDADO: clave para ingestar ejercicios desde terminal / Antigravity con exercise_bank_cli.py
npx --workspace=api wrangler secret put INGEST_API_KEY

# OPCIONAL: activa generación de ejercicios similares isomórficos con IA e ingesta de PDF/imagen
npx --workspace=api wrangler secret put GEMINI_API_KEY
```

### 4. Validar con `--dry-run` y desplegar en 1 comando

```bash
# Ensayo local completo sin tocar Cloudflare remoto:
bash scripts/deploy_cloudflare.sh --dry-run

# Despliegue completo (higiene -> content:build -> seed SQL -> web build -> migraciones D1 -> seed D1 -> deploy):
npm run deploy:cloudflare
```

Para redespliegues posteriores donde solo cambiaste código frontend/API y no necesitas re-ejecutar el seed de ejercicios:

```bash
bash scripts/deploy_cloudflare.sh --skip-seed
```

---

## C. Activar Despliegue Automático en GitHub Actions (y Desactivar GitHub Pages)

El repositorio incluye `.github/workflows/deploy-cloudflare.yml`, que compila el contenido LaTeX, ejecuta todas las pruebas (`web`, `api` y `scripts/test_exercise_bank_cli.py`) y despliega automáticamente el Worker + Static Assets + migraciones D1 en cada `push` a `main`.

> Mientras no configures los secretos de Cloudflare en GitHub, el workflow ejecuta toda la verificación CI (higiene, KaTeX, build, typecheck y tests) y **omite limpiamente** los pasos remotos gracias al check `CF_READY == 'true'`, sin romper CI.

### 1. Crear API Token en Cloudflare (`tomas9276@gmail.com`)

1. Inicia sesión en `https://dash.cloudflare.com` con **`tomas9276@gmail.com`**.
2. Copia tu **Account ID** (visible en la barra lateral de *Workers & Pages*).
3. Ve a **My Profile → API Tokens → Create Token** y usa la plantilla **Edit Cloudflare Workers**, asegurándote de incluir permisos:
   - `Account -> Workers Scripts -> Edit`
   - `Account -> D1 -> Edit`
   - `Account -> Account Settings -> Read`

### 2. Guardar Secrets en GitHub

En tu repositorio GitHub ve a **Settings → Secrets and variables → Actions → New repository secret** y agrega:

- `CLOUDFLARE_API_TOKEN`: el token recién creado en `tomas9276@gmail.com`.
- `CLOUDFLARE_ACCOUNT_ID`: el Account ID de `tomas9276@gmail.com`.

Asegúrate también de haber commiteado el `database_id` real de `paidago-db` en `api/wrangler.jsonc`.

### 3. Desactivar GitHub Pages

Con Cloudflare Workers Static Assets sirviendo tanto la SPA (`/`) como la API (`/api/*`) en el mismo origen (`VITE_BASE_PATH=/`), GitHub Pages deja de ser necesario:

1. En GitHub ve a **Settings → Pages** y en **Build and deployment → Source** cámbialo a **None** (o **Unpublish site**).
2. En **Actions → Deploy Paidago to GitHub Pages** (`.github/workflows/deploy.yml`), haz clic en `...` → **Disable workflow** para evitar ejecuciones duplicadas en `push` a `main` mientras se conserva el archivo por compatibilidad histórica entre ramas.

---

## D. Uso del CLI de Banco de Ejercicios (`scripts/exercise_bank_cli.py`)

El script `scripts/exercise_bank_cli.py` (100% Python stdlib) permite consultar ejercicios, buscar similares, verificar cálculos matemáticos en Python mediante un evaluador **AST seguro** (sin `eval()`) e ingestar nuevos lotes directamente al Worker local o remoto sin imprimir jamás `PAIDAGO_INGEST_KEY` ni `PAIDAGO_ADMIN_TOKEN`.

### Variables de entorno recomendadas

```bash
# Para entorno local:
export PAIDAGO_API_URL="http://127.0.0.1:8787"
export PAIDAGO_INGEST_KEY="tu-clave-definida-en-dev-vars-o-wrangler-secret"

# O usando un Admin JWT Bearer en lugar de X-Ingest-Key:
# export PAIDAGO_ADMIN_TOKEN="tu-jwt-admin"
```

### 1. Verificar localmente un lote JSON con `pythonCheck` antes de ingestar

Crea un archivo JSON (por ejemplo `/tmp/nuevos_ejercicios.json`) con 4 alternativas (`A`–`D`) en selección múltiple o 5 (`A`–`E`) en `data_sufficiency`, incluyendo `pythonCheck` para comprobar la matemática con `Fraction`, `sqrt`, `comb`, `perm`, `gcd`, `lcm`, `log`, `isclose`, etc.:

```json
[
  {
    "questionType": "multiple_choice",
    "difficulty": "media",
    "skill": "Resolver problemas",
    "promptLatex": "Un producto cuesta $\\$40\\,000$. Si sube un $20\\%$ y luego baja un $25\\%$, ¿cuál es su precio final?",
    "options": [
      { "key": "A", "text": "$\\$36\\,000$" },
      { "key": "B", "text": "$\\$38\\,000$" },
      { "key": "C", "text": "$\\$39\\,000$" },
      { "key": "D", "text": "$\\$40\\,000$" }
    ],
    "correctAnswer": "A",
    "solutionSummaryLatex": "El factor compuesto es $1{,}20 \\cdot 0{,}75 = 0{,}90$, dando $\\$36\\,000$.",
    "pythonCheck": "40000 * Fraction(120, 100) * Fraction(75, 100) == 36000"
  }
]
```

Ejecuta la verificación local:

```bash
python3 scripts/exercise_bank_cli.py verify-json /tmp/nuevos_ejercicios.json
```

`verify-json` rechaza cualquier lote con cantidad errónea de alternativas, `correctAnswer` ausente, distractores duplicados, enunciados repetidos o `pythonCheck` falso.

### 2. Ensayar e ingestar ejercicios (`draft` por defecto)

```bash
# Ensayo sin red (muestra resumen con credenciales redactadas):
python3 scripts/exercise_bank_cli.py ingest /tmp/nuevos_ejercicios.json \
  --track paes-m1 \
  --axis numeros \
  --module paes-m1-01 \
  --oa "MA1M OA 01" \
  --status draft \
  --dry-run

# Ingesta real hacia local o producción (según PAIDAGO_API_URL o --url):
python3 scripts/exercise_bank_cli.py ingest /tmp/nuevos_ejercicios.json \
  --track paes-m1 \
  --axis numeros \
  --module paes-m1-01 \
  --oa "MA1M OA 01" \
  --status draft
```

También puedes ingestar archivos `.tex` (macros Paidago `\pregunta`, `\opciones`, `\opcionesSuficiencia`), `.md` o `.txt` indicando `--format latex|markdown|text` (o dejando que el CLI lo detecte por extensión). Luego puedes revisar y publicar los borradores en un clic desde `/admin/ejercicios`.

### 3. Consultar el banco y buscar ejercicios similares

```bash
# Listar ejercicios filtrando por OA, ruta, estado o texto libre:
python3 scripts/exercise_bank_cli.py list --track paes-m1 --oa "MA1M OA 01" --status published --limit 15

# Buscar ejercicios similares por OA, eje, habilidad y tokens:
python3 scripts/exercise_bank_cli.py similar seed-paes-m1-01-q001 --limit 8

# Regenerar api/seed/seed_exercises.sql desde el contenido compilado:
python3 scripts/exercise_bank_cli.py export-seed
```
