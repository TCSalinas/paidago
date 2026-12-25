import { ChevronDown, ExternalLink } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import type { TrackId } from "../types/content";

const M2_DISTRIBUTION = [
  { label: "Álgebra y Funciones", pct: 33, color: "var(--text-primary)" },
  { label: "Números", pct: 22, color: "var(--sem-bridge)" },
  { label: "Geometría", pct: 17, color: "var(--text-muted)" },
  { label: "Probabilidad y Estadística", pct: 16, color: "var(--sem-tip)" },
  { label: "Suficiencia de Datos (al cierre)", pct: 12, color: "var(--sem-neutral)", note: "9/76" },
];

const COMPARISON_ROWS = [
  {
    label: "Calendario",
    y2027: "Rendida 30 nov–2 dic 2026; puntajes 4 ene 2027",
    y2028: "Anunciada 21 dic 2026; aplica desde rendiciones 2027",
    mono: false,
  },
  {
    label: "Extensión M1",
    y2027: "65 preg. (60+5 piloto), 4 opc., 2h20m",
    y2028: "55 preg. (-10; -15,4%), 2h20m",
    mono: true,
  },
  {
    label: "Extensión M2",
    y2027: "55 preg. (50+5 piloto), 4–5 opc. con A–E, 2h20m",
    y2028: "40 preg. (-15; -27,3%), 2h20m",
    mono: true,
  },
  {
    label: "Cálculo M2 y cobro",
    y2027: "Escala independiente por prueba; cobro 2x1",
    y2028: "Aporte obligatorio M1 a M2 si rindes ambas en la misma aplicación; se mantiene 2x1",
    mono: false,
  },
  {
    label: "Novedades Geometría",
    y2027: "M1: Cilindros y Semejanza / escala. M2 suma Esfera y Rectas en el plano",
    y2028: "Según temario oficial vigente que publique DEMRE para 2028",
    mono: false,
  },
];

export function PaesReformCard({ trackId }: { trackId: TrackId }) {
  const [expanded, setExpanded] = useState(false);

  if (trackId !== "paes-m1" && trackId !== "paes-m2") return null;

  const isM2 = trackId === "paes-m2";

  return (
    <section
      aria-labelledby="paes-reform-heading"
      className="border-y border-[var(--border-subtle)] py-4"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0 space-y-1">
          <h2
            id="paes-reform-heading"
            className="font-display text-[16px] font-bold tracking-tight text-[var(--text-primary)]"
          >
            PAES Admisión 2027 vs Reforma Admisión 2028
          </h2>
          <p className="font-mono-tabular text-[13px] text-[var(--text-muted)]">
            {isM2
              ? "M2: 55 preg. (2027) a 40 preg. (2028) · 2h20m · Aporte obligatorio M1 a M2"
              : "M1: 65 preg. (2027) a 55 preg. (2028) · 2h20m · 4 opciones"}
          </p>
        </div>

        <button
          type="button"
          aria-expanded={expanded}
          aria-controls="paes-reform-detail"
          onClick={() => setExpanded((v) => !v)}
          className="pressable inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 self-start rounded-[var(--radius-control)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 text-[13.5px] font-medium text-[var(--text-primary)] hover:border-[var(--border-strong)] sm:self-center md:min-h-[36px]"
        >
          <span>{expanded ? "Ocultar ficha" : "Ver ficha completa"}</span>
          <ChevronDown
            size={15}
            strokeWidth={1.75}
            className={`shrink-0 text-[var(--text-muted)] transition-transform duration-150 ${expanded ? "rotate-180" : ""}`}
          />
        </button>
      </div>

      <AnimatePresence initial={false}>
        {expanded && (
          <motion.div
            id="paes-reform-detail"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4, transition: { duration: 0.11 } }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            className="mt-5 space-y-6 border-t border-[var(--border-subtle)] pt-5"
          >
            {/* Móvil (< sm): filas apiladas legibles sin scroll horizontal */}
            <dl className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)] sm:hidden">
              {COMPARISON_ROWS.map((row) => (
                <div key={row.label} className="space-y-2 py-3.5">
                  <dt className="text-[13px] font-semibold text-[var(--text-primary)]">
                    {row.label}
                  </dt>
                  <dd className="grid grid-cols-1 gap-1.5 text-[13.5px]">
                    <p className="text-[var(--text-muted)]">
                      <span className="font-medium text-[var(--text-primary)]">2027: </span>
                      <span className={row.mono ? "font-mono-tabular" : undefined}>{row.y2027}</span>
                    </p>
                    <p className="text-[var(--text-muted)]">
                      <span className="font-medium text-[var(--text-primary)]">2028: </span>
                      <span className={row.mono ? "font-mono-tabular" : undefined}>{row.y2028}</span>
                    </p>
                  </dd>
                </div>
              ))}
            </dl>

            {/* Escritorio / tablet (sm+): tabla comparativa 1px hairline — cero pill badges */}
            <div className="table-scroll hidden sm:block">
              <table className="w-full min-w-[520px] border-collapse text-left text-[13.5px]">
                <thead>
                  <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)]/70">
                    <th className="px-4 py-2.5 font-semibold text-[var(--text-primary)]">
                      Característica
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-[var(--text-primary)]">
                      Admisión 2027
                    </th>
                    <th className="px-4 py-2.5 font-semibold text-[var(--text-primary)]">
                      Reforma Admisión 2028
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-subtle)]">
                  {COMPARISON_ROWS.map((row) => (
                    <tr key={row.label}>
                      <th scope="row" className="px-4 py-3 font-medium text-[var(--text-muted)]">
                        {row.label}
                      </th>
                      <td
                        className={`px-4 py-3 text-[var(--text-primary)]${row.mono ? " font-mono-tabular" : ""}`}
                      >
                        {row.y2027}
                      </td>
                      <td
                        className={`px-4 py-3 text-[var(--text-primary)]${row.mono ? " font-mono-tabular" : ""}`}
                      >
                        {row.y2028}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Dato clave de impacto M1 -> M2 + Distribución empírica M2 */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              <div className="space-y-2 border-t border-[var(--border-subtle)] pt-4 md:border-t-0 md:pt-0">
                <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                  Qué significa para tu preparación
                </h3>
                <p className="text-[14px] leading-[1.6] text-[var(--text-muted)]">
                  Con la reforma 2028, una base sólida en M1 impacta directamente tu puntaje en M2.
                  En el ejemplo oficial DEMRE, obtener{" "}
                  <strong className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    500 pts en M1 + 1 buena en M2
                  </strong>{" "}
                  sube el puntaje M2 de{" "}
                  <strong className="font-mono-tabular font-semibold text-[var(--text-primary)]">
                    200 a 430 pts
                  </strong>
                  . Además, cerca de{" "}
                  <strong className="font-semibold text-[var(--text-primary)]">
                    8 de cada 10 preguntas publicadas de M2
                  </strong>{" "}
                  se resuelven con contenidos de M1.
                </p>
                <p className="pt-1 text-[12.5px] leading-[1.55] text-[var(--text-muted)]">
                  Nota: tablas finales de NEM (piso 458), Nuevo Ranking y tabla de transformación
                  M2 2027→2028 sujetas a verificación final en{" "}
                  <a
                    href="https://demre.cl/paes/factores-seleccion/cambios-m2-m1-admision-2028"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-medium text-[var(--text-primary)] underline decoration-[var(--border-strong)] underline-offset-4 hover:decoration-[var(--text-primary)]"
                  >
                    demre.cl
                    <ExternalLink size={12} strokeWidth={1.75} aria-hidden="true" />
                  </a>
                  .
                </p>
              </div>

              <div className="space-y-2.5 border-t border-[var(--border-subtle)] pt-4 md:border-l md:border-t-0 md:pl-6 md:pt-0">
                <div className="flex items-baseline justify-between gap-2">
                  <h3 className="text-[14px] font-semibold text-[var(--text-primary)]">
                    Distribución empírica M2 (2025–2026)
                  </h3>
                  <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                    n = 76
                  </span>
                </div>
                <ul className="space-y-2.5" aria-label="Distribución de ejes en PAES M2">
                  {M2_DISTRIBUTION.map((item) => (
                    <li key={item.label} className="space-y-1">
                      <div className="flex items-baseline justify-between gap-2 text-[13px]">
                        <span className="min-w-0 text-[var(--text-primary)]">{item.label}</span>
                        <span className="shrink-0 font-mono-tabular font-medium text-[var(--text-muted)]">
                          {item.pct}%{item.note ? ` (${item.note})` : ""}
                        </span>
                      </div>
                      <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-surface-subtle)]">
                        <div
                          className="h-full origin-left rounded-full"
                          style={{
                            width: `${item.pct}%`,
                            backgroundColor: item.color,
                          }}
                        />
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
