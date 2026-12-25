# Full-Site Audit & `/unslop-frontend` Scorecard — Paidago (`@verifier`)

- **Dirección de arte evaluada:** `DESIGN.md` — *Sala Silenciosa* (60 / 30 / 10, niebla porcelana en modo claro `#F4F5F7` y obsidiana suave en modo oscuro `#090A0D`, acento cobalto exclusivo `#0052FF` / `#5B9BFF`).
- **Metodología:** Auditoría independiente de código (`web/`, `api/`), build de producción (`vite build`), headers/SEO y **QA real en Chromium headless (Playwright)** a `1440×900` (desktop) y `390×844` (móvil), en modo claro y modo oscuro sobre 11 rutas clave + flujos interactivos (total **46 chequeos automatizados**, **6.710 nodos de contraste WCAG medidos** y revisión ocular directa de capturas antes/después y Ronda 2).

---

## 1. Scorecard `/unslop-frontend` (`18/24` → **`24/24`**)

> Evaluación independiente de `@verifier` contrastando el estado inicial (`d8addf2`) frente al estado integrado final (`main` tras `2e13b189` y Ronda 2).

| # | Señal anti-slop evaluada | Antes (`d8addf2`) | Después (`main`) | Evidencia verificada por `@verifier` |
| :---: | :--- | :---: | :---: | :--- |
| 01 | Sin degradados decorativos ni brillos artificiales | 1/1 | 1/1 | Lienzo plano `#F4F5F7` / `#090A0D`; único gradiente funcional es el fade bajo la cápsula flotante. |
| 02 | Sin violeta/neón genérico | 1/1 | 1/1 | Paleta neutral + azul cobalto `#0052FF` / `#5B9BFF` y semántica discreta en `tokens.css`. |
| 03 | Sin emojis como íconos de interfaz | 1/1 | 1/1 | Iconografía exclusiva `lucide-react` (`strokeWidth={1.75}`). |
| 04 | Sin flechas decorativas `→` repetidas | 1/1 | 1/1 | Conectores limpios con `<ChevronRight>` solo donde indica progresión. |
| 05 | Sin *eyebrow pills* ni chips de relleno | 1/1 | 1/1 | Metadatos de clase/ruta en línea tipográfica limpia (`font-mono-tabular`). |
| 06 | Sin barras laterales gruesas de color (`border-left: 3px`) | 1/1 | 1/1 | `CalloutBox` usa borde completo `1px` y tinte sutil AA+. |
| 07 | **Acento CTA concentrado (no regado)** | **0/1** | **1/1** | **Corregido:** cobalto retirado de badges de navegación (`AppShell`), `· Siguiente` (`TrackPage`), enlace de errores (`HomePage`) y `"Ver desarrollo"` (`PracticePage`). Queda reservado para CTA principal, foco y progreso activo. |
| 08 | Sin badges técnicos en UI estudiantil (`⌘K`, `Esc`, slugs) | 1/1 | 1/1 | Cero atajos técnicos visibles; además en Ronda 2 se eliminaron los slugs `ID 4m-u*` de las clases y guías de 4°M. |
| 09 | Contraste AA+ en modo claro y modo oscuro | 1/1 | 1/1 | Confirmado en Playwright: **0 fallos sobre 6.710 nodos medidos** (`>= 4.5:1` texto normal, `>= 3.0:1` grande). |
| 10 | **Cero *pill soup* en controles secundarios** | **0/1** | **1/1** | **Corregido:** filtros, controles secundarios (`PracticePage`, `TrackPage`, `LessonPage`, `ErrorBankPage`, `AccountPage`) y etiquetas no clicables (`SearchModal`, `MathText`, reloj) migraron a `--radius-control` (`12px`) y `--radius-tag` (`8px`). |
| 11 | Jerarquía tipográfica Display / Sans / Mono | 1/1 | 1/1 | `Plus Jakarta Sans` (`-0.028em`, `text-wrap: balance`), `IBM Plex Sans` (`16px`, `1.65`), `IBM Plex Mono` (`tabular-nums`). |
| 12 | Un único CTA principal sobre el pliegue en Inicio | 1/1 | 1/1 | Escenario centrado "Tu clase de hoy" con único CTA azul cobalto (`Empezar clase`). |
| 13 | Lectura cómoda (`max-w-[66ch]` / `max-w-[760px]`) | 1/1 | 1/1 | Verificado en `LessonPage` y `PracticePage` en `1440×900` y `390×844`. |
| 14 | **Copy pedagógico cálido + ficha 2027 vs. 2028 sobria** | **0/1** | **1/1** | **Corregido:** `CalloutBox` agrega rol breve (`Idea clave`, `Ojo con esta trampa`, `Clave DEMRE`, `Cómo pensarlo`, `Paso a paso`, `Puente a PAES M2`); `ExampleDisclosure` usa pausa `"Pensar primero"`; `PracticePage` da feedback formativo y recordatorio A–E en Suficiencia de Datos; `PaesReformCard` separa 2027 vs. 2028 sin pills; copy libre de `"enlazado"` / `"Próximamente"` en 2°M y 4°M. |
| 15 | Figuras SVG con fondo papel nítido en modo oscuro | 1/1 | 1/1 | `--fig-bg: #F4F6FA` en dark mode preserva legibilidad de 192 figuras sin invertir curvas. |
| 16 | Skeletons reales en estados de carga | 1/1 | 1/1 | `HomeSkeleton`, `TrackSkeleton`, `LessonSkeleton`, `PracticeSkeleton` con `role="status" aria-busy="true"`. |
| 17 | Sin scroll horizontal en móvil y desktop | 1/1 | 1/1 | `scrollWidth === innerWidth` en **46/46 chequeos** (`390/390` y `1440/1440`) más `PaesReformCard` expandido (`390/390`). |
| 18 | **Sin tarjetas anidadas con doble borde** | **0/1** | **1/1** | **Corregido:** `NestedSurfaceContext` (`SurfaceNesting.tsx`) aplana bordes de `CalloutBox` dentro de ejemplos `"Pensar primero"`, enunciados y soluciones. |
| 19 | **Jerarquía diferenciada de radios de borde** | **0/1** | **1/1** | **Corregido:** `--radius-tag: 8px`, `--radius-control: 12px`, `--radius-card: 16px`, `9999px` reservado a CTAs principales y botones circulares. |
| 20 | Hover restringido a punteros finos | 1/1 | 1/1 | `@media (hover: hover) and (pointer: fine)` en `tokens.css` evita *sticky hover* en teléfonos. |
| 21 | Touch targets táctiles `>= 44×44px` en móvil | 1/1 | 1/1 | Fix de `DashboardPage` + verificación Playwright en `390×844`: **0 botones/controles bajo 44px**. |
| 22 | Modales y drawers interrumpibles con `overscroll-behavior: contain` | 1/1 | 1/1 | Base UI `Dialog`/`AlertDialog`/`Drawer` con `[data-starting-style]`/`[data-ending-style]`, `pointer-events: none` al cerrar y `.sheet-scroll`. |
| 23 | Respeto de `prefers-reduced-motion`, `reduced-transparency` y `contrast: more` | 1/1 | 1/1 | `<MotionConfig reducedMotion="user">` + media queries dedicadas en `tokens.css`. |
| 24 | **Motion GPU-only (`scaleX`) y curvas asimétricas salida < entrada** | **0/1** | **1/1** | **Corregido:** `.progress-bar-fill` usa `transform: scaleX(...)` con `--ease-out`, y desplegables usan `180ms` entrada / `115ms` salida. |
| **Total** | **Score `/unslop-frontend`** | **`18/24`** | **`24/24`** | **+6 puntos verificados independientemente en código y navegador.** |

---

## 2. Scorecard `/full-site-audit` por Pilar (sobre `/10`)

| Pilar | Antes | Después (`@verifier`) | Justificación basada en evidencia medida |
| :--- | :---: | :---: | :--- |
| **1. Funcionalidad e Ingeniería** | 8.0/10 | **9.5/10** | Pipeline determinista `132/132` `.tex`, `912` preguntas, `192/192` figuras `tier2a_transpiler` (`0` `tier3`), `14.763` expresiones KaTeX sin errores; `2m` y `4m` 100% activos con IDs preservados; `latex_ast.py` endurecido con `read_braced`/`find_env_end`; API y Vite dev actualizados para PDFs de `06_2do_Medio/` y `07_4to_Medio/`; `verify:all` 100% PASS (`2/2` web, `5/5` api). *(-0.5 por 24 ítems heredados en `05_3ro_Medio/Solucionarios` con `{Alternativa X}` fuera del alcance de este ciclo).* |
| **2. Diseño / Hero / Jerarquía** | 8.0/10 | **9.5/10** | Dirección *Sala Silenciosa* impecable en light y dark; `PaesReformCard` integrada con sobriedad (tabla `1px` desktop / `<dl>` apilado móvil, 0 pill badges); `CalloutBox` y `ExampleDisclosure` ("Pensar primero") claros para 14–18 años; slugs `4m-u*` eliminados en Ronda 2. *(-0.5 por corte menor de `Característica` en `th` heredando `overflow-wrap: anywhere` dentro de `CalloutBox` en `M1-10`).* |
| **3. Color y Tokens (60/30/10)** | 8.5/10 | **9.8/10** | Arquitectura de 3 capas preservada fielmente; acento cobalto recuperado como señal exclusiva; **6.710/6.710 nodos con contraste WCAG AA+ aprobado** en claro y oscuro; superficie `--fig-bg` clara en dark mode para diagramas matemáticos. |
| **4. Motion y Vida** | 8.5/10 | **9.5/10** | Animaciones compuestas en GPU (`scaleX`, `opacity`, `transform`), salidas más rápidas que entradas (`115ms` vs. `180ms`), transiciones 100% interrumpibles en Base UI, feedback táctil `.pressable`, soporte completo de `prefers-reduced-motion`. |
| **5. Accesibilidad y QA Móvil/Desktop** | 8.5/10 | **9.8/10** | **46/46 chequeos Playwright PASS** en `1440×900` y `390×844` (claro/oscuro): `0` overflow horizontal, `0` touch targets `<44px` en móvil, `0` imágenes sin `alt`, `0` errores KaTeX, `:focus-visible`, `skip-link`, `aria-expanded`/`aria-pressed`/`aria-current`, skeletons con `role="status" aria-busy="true"`, Suficiencia de Datos A–E con micro-guía interactiva verificada. |
| **6. Seguridad** | 7.5/10 | **9.5/10** | `web/public/_headers` con CSP estricta (`script-src 'self'` **sin `'unsafe-inline'`** tras extraer `theme-init.js`), `HSTS`, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `frame-ancestors 'none'`, `Referrer-Policy`, `Permissions-Policy`, `COOP`; `api/src/lib/http.ts` reforzado con `CORP`, `X-DNS-Prefetch-Control: off`, `X-Permitted-Cross-Domain-Policies: none`; `MathText.tsx` con KaTeX `trust: false`, `maxExpand: 1000`, `maxSize: 20`, `MAX_TEX_LENGTH = 20_000`; `store.tsx` valida `lastVisited.route`; bloqueo de path traversal probado en `api.test.ts`. *(-0.5 porque `style-src 'unsafe-inline'` sigue requerido por estilos inline de KaTeX/React).* |
| **7. SEO Técnico** | 6.5/10 | **9.2/10** | `web/public/sitemap.xml` creado con **96/96 URLs válidas** (0 faltantes respecto a `manifest.json`, incluye explícitamente las 8 rutas de clase y 8 de práctica de `2m-u1..4` y `4m-u1..4`), coherente con `web/public/robots.txt`; `index.html` con `lang="es-CL"`, `canonical`, `og:*`, `twitter:*`; `useDocumentMeta.ts` actualiza `<title>`, `description` y `canonical` dinámicamente por ruta. *(-0.8 por naturaleza SPA client-side sin prerender estático de HTML por ruta).* |
| **Promedio Global** | **7.9/10** | **9.5/10** | **Mejora transversal verificada (+1.6 puntos globales; `/unslop-frontend` `18/24 → 24/24`).** |

---

## 3. Evidencia Visual Capturada en Navegador Real (`Playwright Chromium`)

Todas las capturas fueron generadas directamente contra el build de producción (`vite preview --host 127.0.0.1 --port 4173`, servidor detenido al finalizar) y revisadas visualmente:

- `qa_home_desktop_light.png` / `qa_home_mobile_light.png` / `qa_home_desktop_dark.png`: Inicio *Sala Silenciosa* con selector de los 6 cursos (incl. `2° Medio` y `4° Medio` activos).
- `qa_ruta_2m_desktop_light.png` / `qa_ruta_2m_mobile_light.png`: Ruta 2° Medio activa (4 unidades, 14 ejercicios c/u, sin texto "enlazado"/"próximamente").
- `qa_ruta_4m_desktop_light.png` / `qa_ruta_4m_mobile_light.png`: Ruta 4° Medio activa (4 unidades `OAC 01–04`, 14 ejercicios c/u con nota de orden del decreto MINEDUC).
- `qa_ruta_m1_desktop_light.png` / `qa_ruta_m2_desktop_dark.png` / `qa_ruta_m2_mobile_light.png`: Rutas PAES M1/M2 con ficha 2027 vs. 2028 sobria.
- `qa_reform_expanded_desktop_dark.png` / `qa_reform_expanded_mobile_light.png`: Ficha `PaesReformCard` expandida (tabla `1px` en desktop y `<dl>` apilado en móvil, barras de distribución M2 $n=76$, nota `demre.cl`).
- `qa_clase_2m_desktop_light.png` / `qa_clase_2m_figure_desktop_light.png`: Clase 2°M Unidad 1 con nota OA Complementarios 2026 (`MA2M OA 07`) y diagramas SVG `tier2a_transpiler` nítidos.
- `qa_clase_4m_r2_desktop_dark.png` / `qa_clase_4m_u1_r2_mobile_light.png`: Clases 4°M en Ronda 2 confirmando eliminación total de slugs internos `4m-u*`, contraste dark/light y `0` overflow.
- `qa_clase_m1_10_desktop_light.png` / `qa_clase_m1_10_reform_chart_desktop_light.png`: Clase M1-10 actualizada con tabla comparativa Admisión 2027 vs. Reforma 2028.
- `qa_practica_4m_sd_question_desktop_light.png` / `qa_practica_4m_sd_question_mobile_dark.png`: Práctica interactiva de Suficiencia de Datos A–E (`4m-u2-finanzas` P10) con recordatorio A–E, micro-explicación por opción y feedback pedagógico inmediato.
