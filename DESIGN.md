# DESIGN.md — Paidago

**Paidago** es una plataforma de estudio de Matemática para Enseñanza Media (1° a 4° Medio) y preparación PAES (M1 y M2) en Chile.

## 1. Dirección de Arte: Cuaderno Nítido Moderno

- **Metáfora:** Un cuaderno de matemática limpio y contemporáneo — fondo frío casi blanco, tinta carbón de alto contraste, un solo acento azul cobalto para la acción principal y cero ornamentos.
- **Cero AI-Slop:**
  - Sin crema + serif + terracota, sin degradados ni brillos, sin emojis como íconos, sin flechas `→` repetidas en cada tarjeta o botón.
  - Sin *eyebrow pills* ni etiquetas en mayúsculas sobre titulares, sin barras laterales de color (`border-left: 3px`), sin tarjetas anidadas dentro de tarjetas, sin numeraciones decorativas.
  - Sin textos de folleto ni jerga burocrática: español directo de estudiante ("tú", verbos cortos).

## 2. Sistema de Color 60 / 30 / 10 (Claro por defecto + Oscuro opcional)

| Rol | Token CSS | Modo Claro (Default) | Modo Oscuro | Regla de Uso |
| :--- | :--- | :--- | :--- | :--- |
| **60% Lienzo** | `--bg-canvas` | `#FAFAFA` | `#0B0F17` | Fondo principal |
| **60% Superficie** | `--bg-surface` | `#FFFFFF` | `#111827` | Tarjetas, lector, pregunta activa |
| **60% Superficie sutil** | `--bg-surface-subtle` | `#F1F5F9` | `#1E293B` | Tablas alternas, estados activos, skeletons |
| **30% Tinta principal** | `--text-primary` | `#0F172A` | `#F8FAFC` | Titulares, enunciados, KaTeX (> 15:1) |
| **30% Tinta secundaria** | `--text-muted` | `#475569` | `#94A3B8` | Metadatos, OA, descripciones breves (>= 5.5:1) |
| **30% Borde sutil** | `--border-subtle` | `#E2E8F0` | `#1E293B` | Hairlines de 1px |
| **30% Borde fuerte** | `--border-strong` | `#CBD5E1` | `#334155` | Hover y controles enfocados |
| **10% Acento CTA** | `--accent-cta` | `#1D4ED8` | `#3B82F6` | Exclusivo para CTA principal y foco activo |
| **Hover CTA** | `--accent-cta-hover` | `#1E40AF` | `#60A5FA` | Solo en `@media (hover: hover) and (pointer: fine)` |
| **Texto sobre CTA** | `--accent-cta-text` | `#FFFFFF` | `#0B0F17` | WCAG AA >= 6.7:1 (light) / >= 5.2:1 (dark) |
| **Texto CTA sobre tintado** | `--accent-soft-text` | `#1E40AF` | `#93C5FD` | WCAG AA >= 5.8:1 sobre `--accent-soft` |

### Semántica pedagógica discreta (borde completo `1px`, tintado suave)

- **Definición (`--sem-definition`):** `#0F172A` (dark `#93C5FD`)
- **Atajo / Procedimiento / Correcto (`--sem-tip`):** `#15803D` (dark `#4ADE80`)
- **Alerta DEMRE / Error / Incorrecto (`--sem-alert`):** `#B91C1C` (dark `#F87171`)
- **Puente a PAES M2 (`--sem-bridge`):** `#1D4ED8` (dark `#60A5FA`)
- **Estrategia / Panorama (`--sem-neutral`):** `#334155` (dark `#94A3B8`)

### Superficie de figuras matemáticas (`--fig-bg`, `--fig-border`)

- Claro: `--fig-bg: #FFFFFF`, `--fig-border: #E2E8F0`
- Oscuro: `--fig-bg: #F8FAFC`, `--fig-border: #334155` (mantiene nítidos los colores y ejes de diagramas SVG sin invertir curvas).

## 3. Tipografía

- **Display / Titulares:** `'Plus Jakarta Sans', system-ui, sans-serif` (`tracking: -0.025em`, `line-height: 1.15`, `text-wrap: balance`).
- **UI y Lectura:** `'IBM Plex Sans', system-ui, sans-serif` (`16px`, `line-height: 1.6`, distinción clara `1/l/I` y `0/O`).
- **Reloj, Códigos OA y Métricas:** `'IBM Plex Mono', ui-monospace, monospace` con `font-variant-numeric: tabular-nums`.
- **Matemática:** `KaTeX` con `KATEX_MACROS` compartidos y `.math-scroll` para fórmulas largas en móvil.

## 4. Stack UI y Motion (`pick-ui-library`)

- **Primitivos accesibles:** `@base-ui/react` (`Dialog`, `AlertDialog`, `Drawer` táctil).
- **Buscador global (`⌘K` / `Ctrl+K`):** `cmdk` con filtro sin tildes.
- **Notificaciones sutiles:** `sonner` (una sola instancia `<Toaster />`, tema sincronizado y `mobileOffset` sobre la barra móvil).
- **Motion interrumpible:** `motion` con `<MotionConfig reducedMotion="user">` y barra de lectura GPU-only (`scaleX`).
- **Utilidades de clases:** `clsx`.
- **Íconos:** exclusivamente `lucide-react` (`strokeWidth={1.75}`).

## 5. Espaciado, Radios y Mobile-Native

- Ritmo estricto de `4px`, radios diferenciados (`10px` card, `8px` control, `6px` botón, `4px` badge).
- Columna de lectura `max-w-[70ch]`, shell `max-w-[1160px]`.
- Un solo CTA primario por sección (Ley de Hick).
- Targets `>= 44×44px` en móvil, `inputs` `>= 16px`, `overscroll-behavior: contain` en modales/sheets y `safe-area-inset-bottom` en la barra fija inferior.
- Skeletons geométricos exactos para toda carga asíncrona y `aspect-ratio` reservado en cada figura SVG.

## 6. Hilo Natural de Aprendizaje (Firma de Paidago)

- **En Inicio (`/`):** split editorial con tarjeta viva **"Tu siguiente paso"** mostrando la clase activa y sus 2 pasos conectados (`1. Teoría` → `2. Ejercicios`).
- **En Rutas (`/ruta/:trackId`):** línea vertical continua (`.study-rail-line`) numerando cada clase en orden, marcando completadas en verde, la siguiente recomendada en cobalto y cada paso (`1. Teoría` / `2. Ejercicios`) accesible directo.
- **En Clase (`/clase/:moduleId`) y Práctica (`/practica/:moduleId`):** `ClassJourneyBar` fija el contexto (`Clase X de Y` + stepper `1. Teoría — 2. Ejercicios`), la clase entrega el paso hacia sus ejercicios al terminar (`Pasar a los ejercicios`) y la práctica incluye un panel rápido de **Teoría** (sin perder respuestas) y cierre hacia la **Siguiente clase**.

