# Acta de Auditoría Final — Compuerta Adversarial (`@verifier`)

- **Proyecto:** Paidago (`/mnt/c/Users/tomas/Desktop/EstudiosChicos`)
- **Fecha de cierre:** 25 de diciembre de 2026
- **Auditor:** `@verifier` (compuerta adversarial independiente; sin edición de código fuente)
- **Historial de rondas:**
  - **Ronda 1:** **RECHAZADO** (2 bloqueantes en `03_Fuentes_LaTeX/07_4to_Medio/`: `@{}` en los 4 solucionarios truncando `P1` de `master_keys` en `scripts/latex_ast.py`, y slugs técnicos `4m-u*` expuestos en prosa estudiantil en 8 `.tex` de `Clases/` y `Guias/`).
  - **Ronda 2 (actual):** **APROBADO** — Ambos bloqueantes corregidos (`6620ddcc` de `@clases-4m` + endurecimiento de `scripts/latex_ast.py` con `read_braced` + `find_env_end` por `@coordinator`), pipeline regenerado y re-verificado de forma independiente en terminal y navegador real.

---

## Veredicto Final: **APROBADO**

---

## 1. Checklist de Compuerta Adversarial por Criterio

| # | Criterio auditado | Ronda 1 | Ronda 2 (Final) | Evidencia independiente verificada |
| :---: | :--- | :---: | :---: | :--- |
| 1 | Recálculo matemático independiente en Python (2°M: 56 ejercicios) | APROBADO | **APROBADO** | 56/56 ejercicios (16 desarrollo + 40 SM 4 opciones) recalculados desde cero con `fractions`/`math`; clave única y 3 distractores falsos plausibles por ítem. |
| 2 | Recálculo matemático independiente en Python (4°M FG: 56 ejercicios incl. 12 SD A–E) | APROBADO | **APROBADO** | 56/56 ejercicios (36 SM + 12 Suficiencia de Datos A–E + 8 desarrollo) recalculados desde cero; suficiencia lógica y contraejemplos validados. |
| 3 | Recálculo matemático independiente en Python (PAES M1/M2: 14 patrones Formas 113/193/DIA + ejemplos de clase) | APROBADO | **APROBADO** | 14/14 patrones originales isomórficos + ejemplos clave (`M1-09` escala, `M1-10` media y dados, `M2-09` Ej. 1 c) área con ejes, `3M-03` secantes) verificados. |
| 4 | Coincidencia 1:1 pregunta / solución / tabla maestra de claves | **RECHAZADO** | **APROBADO** | En Ronda 1, `@{}` en 4 solucionarios de 4°M hacía que `latex_ast.py` descartara `P1` (`len=11`). En Ronda 2: 0 `@{}` en `07_4to_Medio/`, `latex_ast.py` endurecido con `read_braced` + `find_env_end`, y `master_keys` extrae `1..12` completo en las 4 unidades. |
| 5 | Cláusula legal DEMRE (ítems originales isomórficos en todo lo nuevo/modificado) | APROBADO | **APROBADO** | 126/126 ejercicios nuevos/agregados son originales isomórficos; eliminadas las 4 citas literales tipo `PAES M2 2026 P47` en clases M2 editadas (`M2-02`, `M2-04`, `M2-05`, `M2-10`). |
| 6 | Nomenclatura oficial MINEDUC (35 OA FG) | APROBADO | **APROBADO** | **0 ocurrencias** de `MA3M`/`MA4M` en `03_Fuentes_LaTeX/` y en `scripts/curriculum_registry.json`. Todos los OA validados contra `MA1M OA 01..15`, `MA2M OA 01..12`, `FG-MATE-3M-OAC-01..04`, `FG-MATE-4M-OAC-01..04`. OA Complementarios 2026 documentados en 2°M (`OA 04, 06, 07, 09, 10, 12`). |
| 7 | Separación temporal PAES Admisión 2027 vs. Reforma Admisión 2028 | APROBADO | **APROBADO** | Cero contradicciones en `M1-10`, `2m`, `4m`, `PaesReformCard.tsx`, `01_matriz_curricular_1M_4M.md` y `02_reporte_ultima_paes_y_cambios.md`. Incluye nota explícita de verificación final en `demre.cl` para tablas NEM (piso 458), Nuevo Ranking y transformación M2 2027→2028. |
| 8 | Pedagogía Enseñanza Media (14–18 años) y cero jerga de desarrollador | **RECHAZADO** | **APROBADO** | En Ronda 1, los 8 `.tex` de `07_4to_Medio/{Clases,Guias}` exponían slugs `ID 4m-u*` al estudiante. En Ronda 2: **0 coincidencias** en `.tex`, en `4m-u*.json` y en DOM renderizado (`qa_clase_4m_r2_desktop_dark.png`). Tono cercano ("tú"), intuición antes de fórmula, pausas "Pensar primero", `ojoerror`/`demretip`/`puenteMdos`. |
| 9 | Pipeline `npm run content:build` (`build-report.json`, 0 `tier3`, 0 errores KaTeX) | APROBADO | **APROBADO** | `132/132` `.tex` procesados (`0` sin procesar), `912` preguntas, `192` figuras **`tier2a_transpiler` / `0` `tier3`**, `14.763` expresiones KaTeX estrictas (`throwOnError: true`, `trust: false`) con **0 errores**; 58/58 SVGs de módulos nuevos/actualizados libres de `NaN`/`Infinity`/comandos LaTeX crudos. |
| 10 | Compuerta `npm run verify:all` completa | APROBADO | **APROBADO** | Exit 0 tras Ronda 2: `hygiene:check` OK, `content:validate` OK (`14.763`), `typecheck:web` OK, `typecheck:api` OK, `build:web` OK, `test:web` (`2/2` PASS), `test:api` (`5/5` PASS). |
| 11 | Registro curricular, SEO y seguridad (`curriculum_registry.json`, `sitemap.xml`, `_headers`, `MathText.tsx`, `api/`) | APROBADO | **APROBADO** | 46 módulos publicados / 3 `coming_soon` (solo `3m-oa01..03`), IDs `2m-u*` y `4m-u*` preservados y activos; `sitemap.xml` con **96/96 URLs** (0 faltantes, incluye 8 IDs `2m`/`4m`); `_headers` con CSP `script-src 'self'` sin `'unsafe-inline'` (`theme-init.js` externo), `HSTS`, `X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `COOP`; `MathText.tsx` con `trust: false`, `maxExpand: 1000`, `maxSize: 20`, `MAX_TEX_LENGTH = 20_000`; `api/` con prefijos `06_2do_Medio/` y `07_4to_Medio/` + bloqueo traversal probado en test. |
| 12 | QA visual real en navegador Playwright (`1440x900` y `390x844`, claro y oscuro) | APROBADO | **APROBADO** | 46 chequeos automatizados (11 rutas × 4 viewport/tema + 2 flujos interactivos Suficiencia de Datos A–E) + 2 capturas expandidas de `PaesReformCard` + 2 capturas Ronda 2 de 4°M: **0 scroll horizontal**, **0 errores KaTeX**, **0 imágenes/SVGs rotos**, **0 errores de consola de la app**, **0 touch targets `<44px` en móvil**, **0 fallos de contraste WCAG AA+ sobre 6.710 nodos medidos**. |

---

## 2. Conteo Exacto de Ejercicios Verificados Independientemente en Python

Se ejecutó verificación numérica y algebraica desde cero (`fractions.Fraction` y `math`) sobre **126 ejercicios nuevos/modificados** más **4 ejemplos de clase agregados/corregidos** (`568` aserciones unitarias en `/tmp/verifier/recalc_all.py`, confirmando clave única y distractores estrictamente falsos y conceptualmente plausibles):

| Bloque auditado | Unidades / Módulos | Desarrollo | Selección Múltiple (4 opc.) | Suficiencia de Datos (5 opc. A–E) | Total ejercicios | Resultado recálculo |
| :--- | :--- | :---: | :---: | :---: | :---: | :---: |
| **2° Medio (`06_2do_Medio`)** | `2m-u1-reales` (`MA2M OA 01, 02, 07`), `2m-u2-cuadratica` (`OA 03–06`), `2m-u3-trig-vectores` (`OA 08–09`), `2m-u4-probabilidad` (`OA 10–12`) | 16 (4×4) | 40 (10×4) | 0 | **56** | **56/56 OK** |
| **4° Medio FG (`07_4to_Medio`)** | `4m-u1-incerteza` (`OAC-02`), `4m-u2-finanzas` (`OAC-01`), `4m-u3-potencia-trig` (`OAC-03`), `4m-u4-geometria-analitica` (`OAC-04`) | 8 (2×4) | 36 (9×4) | 12 (3×4) | **56** | **56/56 OK** |
| **PAES M1/M2 (14 patrones Formas 113/193/DIA)** | `M1-01` (P21–22), `M1-02` (P21), `M1-03` (P21), `M1-06` (P21), `M1-10` (P21), `M2-01` (P18–19), `M2-02` (P19), `M2-04` (P19), `M2-05` (P18), `M2-09` (P18), `M2-10` (P19–20) | 0 | 13 | 1 (`M2-02` P19) | **14** | **14/14 OK** |
| **Total verificado desde cero** | **19 módulos con ejercicios nuevos** | **24** | **89** | **13** | **126** | **126/126 OK** |

**Validación de tablas maestras 4°M en Ronda 2 (`scripts/latex_ast.py`):**
- `4m-u1-incerteza` (`P1..P12`): `B, C, A, B, C, C, D, C, A, C, D, E` (12/12, incluye `P1` y SD `P10–P12`).
- `4m-u2-finanzas` (`P1..P12`): `C, D, B, A, C, B, D, A, B, A, C, B` (12/12, incluye `P1` y SD `P10–P12` con cancelación de $C_0$ en `P10`).
- `4m-u3-potencia-trig` (`P1..P12`): `A, D, B, C, A, D, B, C, D, C, A, B` (12/12, incluye `P1` y SD `P10–P12`).
- `4m-u4-geometria-analitica` (`P1..P12`): `B, C, A, D, B, C, A, D, C, D, C, B` (12/12, incluye `P1`, verificación de ángulo recto en `P9` y SD `P10–P12`).

---

## 3. Resultados Reproducibles del Pipeline (`build-report.json` y `verify:all`)

### `web/public/content/build-report.json` (ejecución independiente Ronda 2)

```json
{
  "processedTexFiles": 132,
  "totalTexOnDisk": 132,
  "unprocessedTexFiles": [],
  "totalQuestions": 912,
  "questionTypes": {
    "multiple_choice": 755,
    "data_sufficiency": 45,
    "graph_choice": 3,
    "open_ended": 109
  },
  "totalFigures": 192,
  "uniqueFigures": 189,
  "figureTiers": {
    "tier2a_transpiler": 192
  }
}
```

### `npm run verify:all` (ejecución independiente Ronda 2)

| Paso | Comando | Resultado | Métrica |
| :--- | :--- | :---: | :--- |
| Higiene | `npm run hygiene:check` | **PASS** | `.gitignore` completo, 0 secretos, 0 archivos prohibidos/pesados |
| KaTeX estricto | `npm run content:validate` | **PASS** | `14.763` expresiones en `46` módulos, **0 errores** (`trust: false`) |
| Tipos Web | `npm run typecheck:web` | **PASS** | `tsc --noEmit` exit 0 |
| Tipos API | `npm run typecheck:api` | **PASS** | `tsc --noEmit` exit 0 |
| Build Web | `npm run build:web` | **PASS** | Vite `6.4.6` bundle generado limpio (`dist/_headers`, `dist/sitemap.xml`, `dist/theme-init.js`) |
| Tests Web | `npm run test:web` | **PASS** | `2/2` tests Vitest (`storage.test.ts`) |
| Tests API | `npm run test:api` | **PASS** | `5/5` tests Vitest (`api.test.ts`: health+headers, prefijos `06_2do_Medio`/`07_4to_Medio` + anti-traversal, CORS, auth+refresh rotatorio, anti-IDOR) |

---

## 4. Hallazgos No Bloqueantes para Backlog Futuro

Estos puntos **no pertenecen a los cambios introducidos en este ciclo** o son micro-detalles estéticos menores que no impiden el veredicto `APROBADO`, pero se documentan por transparencia e integridad de auditoría:

1. **Solucionarios heredados de 3° Medio OA 04 (`03_Fuentes_LaTeX/05_3ro_Medio/Solucionarios/0{1,2,3}_*.tex`, sin cambios respecto a `origin/main`):** 24 preguntas de selección múltiple usan `\begin{solucion}{N}{Alternativa B}` en lugar de `\begin{solucion}{N}{B}`, por lo que `scripts/latex_ast.py` (que exige `[A-E]` exacto) asigna `correctAnswer: null` en `3m-oa04-0{1,2,3}.json`. Recomendado normalizar a letra única `{A..D}` y añadir tabla maestra en un PR futuro.
2. **Referencias históricas en bancos antiguos M1/M2:** Como documentó `@curriculo-paes-audit` en `02_reporte_ultima_paes_y_cambios.md`, permanecen etiquetas preexistentes tipo `"Oficial DEMRE"` / `"PAES M2 Regular 2026"` en ítems heredados anteriores a este ciclo (`01_PAES_M1/` y `02_PAES_M2/`). Planificar su sustitución progresiva por ítems 100% originales isomórficos.
3. **Micro-ajuste tipográfico en tabla dentro de `CalloutBox` (`M1-10` Clase 20):** El encabezado `Característica` hereda `overflow-wrap: anywhere` del contenedor `CalloutBox` y se corta como `Característ / ica` en la primera columna de `paes-m1-10` (`qa_clase_m1_10_reform_chart_desktop_light.png`). Agregar `overflow-wrap: normal; word-break: normal;` en `th` dentro de `.table-scroll` eliminará ese quiebre.
4. **Entorno offline sandbox y Google Fonts:** En la ejecución Playwright dentro del sandbox sin acceso a internet, el único mensaje de consola corresponde al bloqueo intencional de `fonts.googleapis.com` (`net::ERR_FAILED`), con fallback limpio a fuentes del sistema y **0 errores de la aplicación**.
