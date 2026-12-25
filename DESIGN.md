# DESIGN.md — Paidago

**Paidago** es una plataforma de estudio de Matemática para Enseñanza Media (1° a 4° Medio) y preparación PAES (M1 y M2) en Chile.

## 1. Dirección de Arte: Sala Silenciosa (Dirección C)

- **Metáfora:** Un espacio de estudio despejado e inmersivo — niebla porcelana en modo claro, obsidiana suave en modo oscuro, cápsula flotante translúcida y una sola tarea al frente para sostener la concentración sin ruido de app técnica.
- **Cero AI-Slop:**
  - Sin degradados decorativos ni brillos, sin violeta/neón, sin emojis como íconos, sin flechas `→` repetidas, sin *eyebrow pills*, sin barras laterales gruesas de color (`border-left: 3px`), sin tarjetas anidadas ni badges técnicos (`⌘K`, `Esc`).
  - Español directo de estudiante ("tú", verbos claros, sin jerga de desarrollador).

## 2. Arquitectura de Tokens de 3 Capas (60 / 30 / 10)

### Modo Claro (Default) y Modo Oscuro

| Rol | Token Semántico | Modo Claro | Modo Oscuro | Regla de Uso |
| :--- | :--- | :--- | :--- | :--- |
| **60% Lienzo** | `--bg-canvas` | `#F4F5F7` | `#090A0D` | Fondo principal |
| **60% Superficie** | `--bg-surface` | `#FFFFFF` | `#12141A` | Tarjetas, lector, pregunta activa |
| **60% Superficie sutil** | `--bg-surface-subtle` | `#E9ECEF` | `#1B1E28` | Estados activos, progreso, skeletons |
| **Cápsula translúcida** | `--bg-capsule` | `rgba(255,255,255,0.88)` | `rgba(18,20,26,0.88)` | Barra flotante y dock móvil (`backdrop-filter: blur(20px)`), contraste AA sobre texto/SVG |
| **30% Tinta principal** | `--text-primary` | `#0B0D12` | `#F5F7FA` | Titulares, enunciados, KaTeX (> 17:1) |
| **30% Tinta secundaria** | `--text-muted` | `#525866` | `#969EAD` | Metadatos, OA, subtítulos (>= 6.0:1) |
| **30% Borde sutil** | `--border-subtle` | `#DFE3EA` | `#252A36` | Hairlines de 1px |
| **30% Borde fuerte** | `--border-strong` | `#C4CBD6` | `#373E50` | Hover y énfasis |
| **30% Borde controles** | `--border-control` | `#6B7280` | `#636E87` | Inputs/textareas (>= 3.6:1 dark WCAG 1.4.11) |
| **10% Acento CTA** | `--accent-cta` | `#0052FF` | `#5B9BFF` | Exclusivo para CTA principal y foco activo |
| **Hover CTA** | `--accent-cta-hover` | `#0040CC` | `#82B3FF` | Solo en `@media (hover: hover) and (pointer: fine)` |
| **Texto sobre CTA** | `--accent-cta-text` | `#FFFFFF` | `#090A0D` | WCAG AA (>= 5.6:1 light / >= 7.1:1 dark) |
| **Texto CTA sobre tintado** | `--accent-soft-text` | `#003CC2` | `#93C5FD` | WCAG AA sobre `--accent-soft` |

### Semántica pedagógica discreta (borde completo `1px`)

- **Definición (`--sem-definition`):** `#0B0D12` (dark `#93C5FD`)
- **Atajo / Procedimiento / Correcto (`--sem-tip`):** `#116932` (dark `#4ADE80`)
- **Alerta DEMRE / Error / Incorrecto (`--sem-alert`):** `#B91C1C` (dark `#F87171`)
- **Puente a PAES M2 (`--sem-bridge`):** `#003CC2` (dark `#7EB2FF`)
- **Estrategia / Panorama (`--sem-neutral`):** `#374151` (dark `#969EAD`)

### Superficie de figuras matemáticas (`--fig-bg`, `--fig-border`)

- Claro: `--fig-bg: #FFFFFF`, `--fig-border: #DFE3EA`
- Oscuro: `--fig-bg: #F4F6FA`, `--fig-border: #252A36` (preserva contraste de diagramas SVG sin invertir curvas).

## 3. Tipografía y Óptica

- **Display / Titulares:** `'Plus Jakarta Sans', system-ui, sans-serif` (`letter-spacing: -0.028em`, `line-height: 1.1`, `text-wrap: balance`, `font-optical-sizing: auto`).
- **UI y Lectura:** `'IBM Plex Sans', system-ui, sans-serif` (`16px`, `line-height: 1.65`).
- **Reloj, Códigos OA y Métricas:** `'IBM Plex Mono', ui-monospace, monospace` con `font-variant-numeric: tabular-nums`.
- **Matemática:** `KaTeX` con `KATEX_MACROS` y `.math-scroll` en móvil.

## 4. Radios, Superficies y Motion Interrumpible

- **Radios:** `--radius-card: 16px`, `--radius-control: 12px`, `--radius-button: 9999px` (píldoras táctiles), `--radius-tag: 8px`.
- **Materiales (`apple-design`):** `.glass-capsule` con degradado de borde superior (`inset 0 1px 0 var(--capsule-highlight)`) y degradado de desvanecimiento bajo el header. Soporta `prefers-reduced-transparency` y `prefers-contrast: more`.
- **Transiciones interrumpibles (`interrupt-ui` / `emil-design-eng`):** Modales, alertas y drawers usan transiciones CSS con `[data-starting-style]` y `[data-ending-style]` (salidas más rápidas que entradas, `pointer-events: none` al cerrar y cross-fade en `prefers-reduced-motion`).
- **Práctica:** transición direccional sutil no bloqueante al avanzar/retroceder (`navDir`).
- **Primitivos:** `@base-ui/react` (`Dialog`, `AlertDialog`, `Drawer`), `cmdk`, `sonner` (offset sobre dock flotante móvil), `motion` (`<MotionConfig reducedMotion="user">`), `lucide-react` (`strokeWidth={1.75}`; excepción óptica `2.0–2.5` para glifos `<Check>` pequeños).

## 5. Experiencia Sala Silenciosa por Vista

- **Shell (`AppShell`):** cápsula flotante translúcida centrada en desktop; cabecera minimalista + dock flotante inferior en móvil.
- **Inicio (`/`):** selector de curso activo en cápsula + escenario centrado **"Tu clase de hoy"** con un único CTA píldora azul cobalto; catálogo completo (`PAES` y `Enseñanza Media`) debajo del pliegue.
- **Rutas (`/ruta/:trackId`):** pestañas y filtros en píldoras, línea vertical de secuencia (`.study-rail-line`) y acceso directo a `1. Teoría` / `2. Ejercicios`.
- **Clase (`/clase/:moduleId`):** barra superior de lectura GPU (`scaleX`), `ClassJourneyBar` con control segmentado + slot de acciones (`Guardar`, `Índice`, `PDF`), columna `max-w-[66ch]` y **ejemplos "Pensar primero"** con resolución desplegable paso a paso.
- **Práctica (`/practica/:moduleId`):** columna centrada `max-w-[760px]`, barra de avance fina, Drawer rápido de **Teoría**, alternativas con letra circular y dock inferior `Anterior · X/N · Siguiente`.
