import clsx from "clsx";
import {
  BookOpen,
  ClipboardList,
  RefreshCw,
  Users,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { DashboardSkeleton } from "../../components/Skeletons";
import { getAdminOverview } from "../../lib/adminApi";
import { useDocumentMeta } from "../../lib/useDocumentMeta";
import type { AdminOverview } from "../../types/admin";

function parseApiDate(iso: string): Date {
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
    return new Date(`${trimmed.replace(" ", "T")}Z`);
  }
  return new Date(trimmed);
}

function formatShortDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("es-CL", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parseApiDate(iso));
  } catch {
    return iso;
  }
}

export function AdminOverviewPage() {
  useDocumentMeta({
    title: "Panel Admin",
    description: "Resumen general de alumnos, clases y banco de ejercicios en Paidago.",
    canonicalPath: "/admin",
  });

  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const ov = await getAdminOverview();
      setData(ov);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el resumen.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (loading) return <DashboardSkeleton />;

  if (error || !data) {
    return (
      <div className="card-surface space-y-3 p-6">
        <p className="font-display text-[19px] font-bold text-[var(--text-primary)]">
          No pudimos cargar el resumen
        </p>
        <p className="text-[14.5px] text-[var(--text-muted)]">{error}</p>
        <button type="button" onClick={load} className="btn-secondary">
          <RefreshCw size={15} strokeWidth={1.75} />
          Reintentar
        </button>
      </div>
    );
  }

  const totalLessons = data.baseLessons + data.customLessons;

  return (
    <div className="space-y-8">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-[clamp(1.75rem,3.6vw,2.35rem)] font-bold text-[var(--text-primary)]">
            Administración
          </h1>
          <p className="text-[15px] text-[var(--text-muted)]">
            Estado actual de alumnos, clases editables y banco de ejercicios.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          className="btn-secondary shrink-0 self-start sm:self-end"
        >
          <RefreshCw size={15} strokeWidth={1.75} />
          Actualizar
        </button>
      </header>

      {/* Franja KPI limpia sin tarjetas anidadas */}
      <section className="grid grid-cols-2 gap-x-6 gap-y-5 border-y border-[var(--border-subtle)] py-5 lg:grid-cols-4">
        <div className="space-y-0.5">
          <p className="font-mono-tabular text-[26px] font-semibold leading-tight text-[var(--text-primary)]">
            {data.activeStudents}
            <span className="text-[16px] font-normal text-[var(--text-muted)]">
              {" "}
              / {data.totalStudents}
            </span>
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Alumnos activos · {data.activeCohorts}{" "}
            {data.activeCohorts === 1 ? "cohorte" : "cohortes"}
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="font-mono-tabular text-[26px] font-semibold leading-tight text-[var(--text-primary)]">
            {totalLessons}
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Clases ({data.customLessons} propias · {data.draftLessons} borradores)
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="font-mono-tabular text-[26px] font-semibold leading-tight text-[var(--text-primary)]">
            {data.publishedExercises}
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Ejercicios publicados · {data.draftExercises} borradores
          </p>
        </div>

        <div className="space-y-0.5">
          <p className="font-mono-tabular text-[26px] font-semibold leading-tight text-[var(--text-primary)]">
            {data.attemptsLast7Days}
          </p>
          <p className="text-[13px] text-[var(--text-muted)]">
            Entregas últimos 7 días · {data.verifiedExercises} verificados
          </p>
        </div>
      </section>

      {/* Accesos rápidos sobrios */}
      <section className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
        <Link
          to="/admin/alumnos"
          className="card-surface card-interactive flex flex-col justify-between gap-4 p-5"
        >
          <div className="space-y-1.5">
            <Users size={19} strokeWidth={1.75} className="text-[var(--text-primary)]" />
            <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)]">
              Alumnos y cohortes
            </h2>
            <p className="text-[14px] leading-[1.55] text-[var(--text-muted)]">
              Revisa puntajes, errores abiertos, notas privadas y administra códigos de grupo.
            </p>
          </div>
          <span className="inline-flex items-center text-[13.5px] font-semibold text-[var(--accent-soft-text)]">
            Abrir directorio
          </span>
        </Link>

        <Link
          to="/admin/clases"
          className="card-surface card-interactive flex flex-col justify-between gap-4 p-5"
        >
          <div className="space-y-1.5">
            <BookOpen size={19} strokeWidth={1.75} className="text-[var(--text-primary)]" />
            <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)]">
              Editor de clases
            </h2>
            <p className="text-[14px] leading-[1.55] text-[var(--text-muted)]">
              Crea módulos nuevos, edita con vista previa KaTeX y restaura versiones anteriores.
            </p>
          </div>
          <span className="inline-flex items-center text-[13.5px] font-semibold text-[var(--accent-soft-text)]">
            Gestionar clases
          </span>
        </Link>

        <Link
          to="/admin/ejercicios"
          className="card-surface card-interactive flex flex-col justify-between gap-4 p-5"
        >
          <div className="space-y-1.5">
            <ClipboardList
              size={19}
              strokeWidth={1.75}
              className="text-[var(--text-primary)]"
            />
            <h2 className="font-display text-[18px] font-bold text-[var(--text-primary)]">
              Banco e ingesta
            </h2>
            <p className="text-[14px] leading-[1.55] text-[var(--text-muted)]">
              Filtra preguntas por OA, ingesta archivos o genera variantes isomórficas en borrador.
            </p>
          </div>
          <span className="inline-flex items-center text-[13.5px] font-semibold text-[var(--accent-soft-text)]">
            Abrir banco
          </span>
        </Link>
      </section>

      {/* Actividad reciente e ingestas */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card-surface space-y-4 p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <h2 className="font-display text-[17.5px] font-bold text-[var(--text-primary)]">
              Actividad reciente
            </h2>
            <Link
              to="/admin/alumnos"
              className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-[var(--text-muted)] underline underline-offset-4 hover:text-[var(--text-primary)] md:min-h-0"
            >
              Ver alumnos
            </Link>
          </div>

          {data.recentActivity.length === 0 ? (
            <p className="py-4 text-[14px] text-[var(--text-muted)]">
              Aún no hay entregas registradas.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {data.recentActivity.slice(0, 8).map((att) => (
                <li
                  key={att.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/admin/alumnos/${att.userId}`}
                      className="inline-flex min-h-[44px] max-w-full items-center truncate text-[14.5px] font-medium text-[var(--text-primary)] hover:underline md:block md:min-h-0"
                    >
                      {att.studentName}
                    </Link>
                    <p className="truncate font-mono-tabular text-[12.5px] text-[var(--text-muted)]">
                      {att.moduleId} · {formatShortDate(att.completedAt)}
                    </p>
                  </div>
                  <span
                    className={clsx(
                      "shrink-0 rounded-[var(--radius-tag)] border px-2 py-0.5 font-mono-tabular text-[12.5px] font-semibold",
                      att.scorePct >= 70
                        ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                        : att.scorePct >= 45
                          ? "border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                          : "border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] text-[var(--sem-alert)]",
                    )}
                  >
                    {Math.round(att.scorePct)}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card-surface space-y-4 p-5">
          <div className="flex items-center justify-between gap-2 border-b border-[var(--border-subtle)] pb-3">
            <h2 className="font-display text-[17.5px] font-bold text-[var(--text-primary)]">
              Ingestas recientes
            </h2>
            <Link
              to="/admin/ejercicios?tab=ingest"
              className="inline-flex min-h-[44px] items-center text-[13px] font-medium text-[var(--text-muted)] underline underline-offset-4 hover:text-[var(--text-primary)] md:min-h-0"
            >
              Ingestar
            </Link>
          </div>

          {data.recentIngestions.length === 0 ? (
            <p className="py-4 text-[14px] text-[var(--text-muted)]">
              Sin lotes de ingesta todavía. ({data.ingestionBatches} registrados)
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {data.recentIngestions.slice(0, 8).map((batch) => (
                <li
                  key={batch.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate text-[14.5px] font-medium text-[var(--text-primary)]">
                      {batch.title}
                    </p>
                    <p className="font-mono-tabular text-[12.5px] text-[var(--text-muted)]">
                      {batch.inputFormat.toUpperCase()} · {formatShortDate(batch.createdAt)}
                    </p>
                  </div>
                  <span className="shrink-0 font-mono-tabular text-[13px] font-semibold text-[var(--text-primary)]">
                    +{batch.itemsCreated}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
