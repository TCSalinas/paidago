import { Drawer } from "@base-ui/react/drawer";
import clsx from "clsx";
import { Plus, Search, Trash2, Users, X } from "lucide-react";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { DashboardSkeleton } from "../../components/Skeletons";
import {
  createAdminCohort,
  deleteAdminCohort,
  listAdminCohorts,
  listAdminStudents,
  updateAdminCohort,
} from "../../lib/adminApi";
import {
  ACADEMIC_STAGE_OPTIONS,
  COURSE_TRACK_OPTIONS,
  formatAcademicStage,
} from "../../lib/blockText";
import { useDocumentMeta } from "../../lib/useDocumentMeta";
import type { AdminCohort, AdminStudentSummary } from "../../types/admin";

function parseApiDate(iso: string): Date {
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
    return new Date(`${trimmed.replace(" ", "T")}Z`);
  }
  return new Date(trimmed);
}

function formatRelative(iso: string | null): string {
  if (!iso) return "Sin registro";
  try {
    return new Intl.DateTimeFormat("es-CL", {
      day: "2-digit",
      month: "short",
    }).format(parseApiDate(iso));
  } catch {
    return iso;
  }
}

export function AdminStudentsPage() {
  useDocumentMeta({
    title: "Alumnos · Admin",
    description: "Directorio de alumnos y gestión de cohortes en Paidago.",
    canonicalPath: "/admin/alumnos",
  });

  const [students, setStudents] = useState<AdminStudentSummary[]>([]);
  const [cohorts, setCohorts] = useState<AdminCohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filtros
  const [query, setQuery] = useState("");
  const [trackFilter, setTrackFilter] = useState("");
  const [cohortFilter, setCohortFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");

  // Drawer Cohortes
  const [cohortsOpen, setCohortsOpen] = useState(false);
  const [newCode, setNewCode] = useState("");
  const [newName, setNewName] = useState("");
  const [newTrack, setNewTrack] = useState("paes-m1");
  const [newDesc, setNewDesc] = useState("");
  const [creatingCohort, setCreatingCohort] = useState(false);
  const [cohortToDelete, setCohortToDelete] = useState<AdminCohort | null>(null);

  const fetchAll = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [stList, chList] = await Promise.all([
        listAdminStudents({
          q: query,
          track: trackFilter,
          cohort: cohortFilter,
          status: statusFilter,
        }),
        listAdminCohorts(),
      ]);
      setStudents(stList);
      setCohorts(chList);
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudieron cargar los alumnos.");
    } finally {
      setLoading(false);
    }
  }, [query, trackFilter, cohortFilter, statusFilter]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      void fetchAll();
    }, query ? 220 : 0);
    return () => window.clearTimeout(id);
  }, [fetchAll, query]);

  const handleCreateCohort = async (e: FormEvent) => {
    e.preventDefault();
    if (!newCode.trim() || !newName.trim()) return;
    setCreatingCohort(true);
    try {
      const created = await createAdminCohort({
        code: newCode.trim().toUpperCase(),
        name: newName.trim(),
        trackId: newTrack,
        description: newDesc.trim(),
        isActive: true,
      });
      setCohorts((prev) => [created, ...prev]);
      setNewCode("");
      setNewName("");
      setNewDesc("");
      toast.success(`Cohorte ${created.code} creada`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo crear la cohorte");
    } finally {
      setCreatingCohort(false);
    }
  };

  const handleToggleCohort = async (cohort: AdminCohort) => {
    try {
      const updated = await updateAdminCohort(cohort.id, { isActive: !cohort.isActive });
      setCohorts((prev) => prev.map((c) => (c.id === cohort.id ? updated : c)));
      toast.success(
        updated.isActive ? `Cohorte ${updated.code} activada` : `Cohorte ${updated.code} pausada`,
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error al actualizar cohorte");
    }
  };

  const handleDeleteCohort = async () => {
    if (!cohortToDelete) return;
    try {
      await deleteAdminCohort(cohortToDelete.id);
      setCohorts((prev) => prev.filter((c) => c.id !== cohortToDelete.id));
      if (cohortFilter === cohortToDelete.code) setCohortFilter("");
      toast.success(`Cohorte ${cohortToDelete.code} eliminada`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo eliminar la cohorte");
    } finally {
      setCohortToDelete(null);
    }
  };

  const courseLabel = (id: string) => formatAcademicStage(id);

  return (
    <div className="space-y-6">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="font-display text-[clamp(1.7rem,3.4vw,2.2rem)] font-bold text-[var(--text-primary)]">
            Alumnos
          </h1>
          <p className="text-[14.5px] text-[var(--text-muted)]">
            Seguimiento de avance, puntajes y errores abiertos por estudiante y cohorte.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setCohortsOpen(true)}
          className="btn-secondary shrink-0 self-start sm:self-end"
        >
          <Users size={15} strokeWidth={1.75} />
          Cohortes ({cohorts.length})
        </button>
      </header>

      {/* Barra de búsqueda y filtros */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_205px_220px_205px]">
        <div className="relative">
          <Search
            size={16}
            strokeWidth={1.75}
            aria-hidden="true"
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-[var(--text-muted)]"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar por nombre o correo"
            aria-label="Buscar alumnos"
            className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-surface)] pl-10 pr-3.5 text-[15px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/30"
          />
        </div>

        <select
          aria-label="Filtrar por etapa"
          value={trackFilter}
          onChange={(e) => setTrackFilter(e.target.value)}
          className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-surface)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
        >
          <option value="">Todas las etapas</option>
          {ACADEMIC_STAGE_OPTIONS.map((opt) => (
            <option key={opt.id} value={opt.id}>
              {opt.label}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por cohorte"
          value={cohortFilter}
          onChange={(e) => setCohortFilter(e.target.value)}
          className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-surface)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
        >
          <option value="">Todas las cohortes</option>
          {cohorts.map((ch) => (
            <option key={ch.id} value={ch.code}>
              {ch.code} · {ch.name}
            </option>
          ))}
        </select>

        <select
          aria-label="Filtrar por estado"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-surface)] pl-3 pr-9 text-[14.5px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
        >
          <option value="">Todos los estados</option>
          <option value="active">Activos</option>
          <option value="inactive">Desactivados</option>
        </select>
      </section>

      {error && (
        <p
          role="alert"
          className="rounded-[12px] border border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] px-4 py-3 text-[14px] text-[var(--sem-alert)]"
        >
          {error}
        </p>
      )}

      {loading ? (
        <DashboardSkeleton />
      ) : students.length === 0 ? (
        <div className="card-surface p-8 text-center">
          <p className="font-display text-[18px] font-bold text-[var(--text-primary)]">
            Sin alumnos para mostrar
          </p>
          <p className="mt-1 text-[14px] text-[var(--text-muted)]">
            Ajusta los filtros o comparte un código de cohorte para que se registren.
          </p>
        </div>
      ) : (
        <>
          {/* Tabla desktop */}
          <div className="table-scroll hidden md:block">
            <table className="w-full border-collapse text-left text-[14px]">
              <thead>
                <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[12.5px] font-semibold text-[var(--text-muted)]">
                  <th className="px-4 py-3">Alumno</th>
                  <th className="px-4 py-3">Curso / Cohorte</th>
                  <th className="px-4 py-3 text-right">Clases</th>
                  <th className="px-4 py-3 text-right">Intentos</th>
                  <th className="px-4 py-3 text-right">Promedio</th>
                  <th className="px-4 py-3 text-right">Errores</th>
                  <th className="px-4 py-3">Última actividad</th>
                  <th className="px-4 py-3">Estado</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-subtle)]">
                {students.map((st) => (
                  <tr
                    key={st.id}
                    className="transition-colors hover:bg-[var(--bg-surface-subtle)]/45"
                  >
                    <td className="px-4 py-3.5">
                      <Link
                        to={`/admin/alumnos/${st.id}`}
                        className="font-medium text-[var(--text-primary)] hover:underline"
                      >
                        {st.displayName}
                      </Link>
                      <p className="break-all text-[12.5px] text-[var(--text-muted)]">
                        {st.email}
                      </p>
                    </td>
                    <td className="px-4 py-3.5">
                      <p className="text-[13.5px] text-[var(--text-primary)]">
                        {courseLabel(st.courseLevel)}
                      </p>
                      {st.cohortCode && (
                        <span className="font-mono-tabular text-[12px] text-[var(--text-muted)]">
                          {st.cohortCode}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular text-[var(--text-primary)]">
                      {st.lessonsCompleted}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular text-[var(--text-primary)]">
                      {st.attemptsCount}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular text-[var(--text-primary)]">
                      {st.avgScorePct != null ? `${Math.round(st.avgScorePct)}%` : "—"}
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono-tabular">
                      <span
                        className={
                          st.openErrorsCount > 0
                            ? "font-semibold text-[var(--sem-alert)]"
                            : "text-[var(--text-muted)]"
                        }
                      >
                        {st.openErrorsCount}
                      </span>
                    </td>
                    <td className="px-4 py-3.5 font-mono-tabular text-[13px] text-[var(--text-muted)]">
                      {formatRelative(st.lastActivityAt)}
                    </td>
                    <td className="px-4 py-3.5">
                      <span
                        className={clsx(
                          "inline-flex rounded-[var(--radius-tag)] border px-2 py-0.5 text-[12px] font-medium",
                          st.isActive
                            ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                            : "border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] text-[var(--sem-alert)]",
                        )}
                      >
                        {st.isActive ? "Activo" : "Inactivo"}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Tarjetas responsive móvil */}
          <div className="space-y-3 md:hidden">
            {students.map((st) => (
              <Link
                key={st.id}
                to={`/admin/alumnos/${st.id}`}
                className="card-surface block space-y-3 p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[15.5px] font-semibold text-[var(--text-primary)]">
                      {st.displayName}
                    </p>
                    <p className="break-all text-[13px] text-[var(--text-muted)]">{st.email}</p>
                  </div>
                  <span
                    className={clsx(
                      "shrink-0 rounded-[var(--radius-tag)] border px-2 py-0.5 text-[11.5px] font-medium",
                      st.isActive
                        ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                        : "border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] text-[var(--sem-alert)]",
                    )}
                  >
                    {st.isActive ? "Activo" : "Inactivo"}
                  </span>
                </div>

                <div className="grid grid-cols-4 gap-2 border-t border-[var(--border-subtle)] pt-3 text-center">
                  <div>
                    <p className="font-mono-tabular text-[15px] font-semibold text-[var(--text-primary)]">
                      {st.lessonsCompleted}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">Clases</p>
                  </div>
                  <div>
                    <p className="font-mono-tabular text-[15px] font-semibold text-[var(--text-primary)]">
                      {st.attemptsCount}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">Intentos</p>
                  </div>
                  <div>
                    <p className="font-mono-tabular text-[15px] font-semibold text-[var(--text-primary)]">
                      {st.avgScorePct != null ? `${Math.round(st.avgScorePct)}%` : "—"}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">Prom.</p>
                  </div>
                  <div>
                    <p
                      className={clsx(
                        "font-mono-tabular text-[15px] font-semibold",
                        st.openErrorsCount > 0
                          ? "text-[var(--sem-alert)]"
                          : "text-[var(--text-primary)]",
                      )}
                    >
                      {st.openErrorsCount}
                    </p>
                    <p className="text-[11px] text-[var(--text-muted)]">Errores</p>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        </>
      )}

      {/* Drawer de Cohortes */}
      <Drawer.Root open={cohortsOpen} onOpenChange={setCohortsOpen} swipeDirection="down">
        <Drawer.Portal>
          <Drawer.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
          <Drawer.Viewport className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4">
            <Drawer.Popup className="drawer-popup pb-safe flex max-h-[88dvh] w-full max-w-xl flex-col rounded-t-[24px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] focus:outline-none sm:rounded-[20px]">
              <div
                className="mx-auto mt-2.5 h-1 w-10 rounded-full bg-[var(--border-strong)] sm:hidden"
                aria-hidden="true"
              />
              <div className="flex items-center justify-between gap-3 border-b border-[var(--border-subtle)] px-5 py-4">
                <Drawer.Title className="font-display text-[18px] font-bold text-[var(--text-primary)]">
                  Cohortes y códigos de grupo
                </Drawer.Title>
                <Drawer.Close
                  aria-label="Cerrar cohortes"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] md:h-9 md:w-9"
                >
                  <X size={18} strokeWidth={1.75} />
                </Drawer.Close>
              </div>

              <Drawer.Content className="sheet-scroll min-h-0 flex-1 space-y-6 overflow-y-auto px-5 py-5">
                <form onSubmit={handleCreateCohort} className="space-y-3 border-b border-[var(--border-subtle)] pb-5">
                  <p className="text-[13.5px] font-semibold text-[var(--text-primary)]">
                    Crear nueva cohorte
                  </p>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="ch-code"
                        className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                      >
                        Código
                      </label>
                      <input
                        id="ch-code"
                        required
                        value={newCode}
                        onChange={(e) => setNewCode(e.target.value)}
                        placeholder="4MA-2027"
                        className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 font-mono-tabular text-[15px] text-[var(--text-primary)] uppercase focus:border-[var(--accent-cta)] focus:outline-none"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="ch-track"
                        className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                      >
                        Curso base
                      </label>
                      <select
                        id="ch-track"
                        value={newTrack}
                        onChange={(e) => setNewTrack(e.target.value)}
                        className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                      >
                        {COURSE_TRACK_OPTIONS.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="ch-name"
                      className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                    >
                      Nombre descriptivo
                    </label>
                    <input
                      id="ch-name"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="4° Medio A — Taller PAES M1"
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="ch-desc"
                      className="mb-1 block text-[12.5px] font-medium text-[var(--text-muted)]"
                    >
                      Nota opcional
                    </label>
                    <input
                      id="ch-desc"
                      value={newDesc}
                      onChange={(e) => setNewDesc(e.target.value)}
                      placeholder="Martes y jueves 16:00"
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={creatingCohort}
                    className="btn-primary w-full sm:w-auto"
                  >
                    <Plus size={15} strokeWidth={1.75} />
                    {creatingCohort ? "Creando..." : "Crear cohorte"}
                  </button>
                </form>

                {cohorts.length === 0 ? (
                  <p className="text-[14px] text-[var(--text-muted)]">
                    Aún no has creado códigos de cohorte.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {cohorts.map((ch) => (
                      <li
                        key={ch.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-3 first:pt-0"
                      >
                        <div className="min-w-0 flex-1 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono-tabular text-[13.5px] font-semibold text-[var(--text-primary)]">
                              {ch.code}
                            </span>
                            <span className="text-[12px] text-[var(--text-muted)]">
                              · {courseLabel(ch.trackId)} · {ch.studentCount}{" "}
                              {ch.studentCount === 1 ? "alumno" : "alumnos"}
                            </span>
                          </div>
                          <p className="truncate text-[14px] text-[var(--text-primary)]">
                            {ch.name}
                          </p>
                          {ch.description && (
                            <p className="text-[12.5px] text-[var(--text-muted)]">
                              {ch.description}
                            </p>
                          )}
                        </div>
                        <div className="flex shrink-0 items-center gap-2">
                          <button
                            type="button"
                            onClick={() => handleToggleCohort(ch)}
                            className={clsx(
                              "pressable inline-flex min-h-[44px] items-center rounded-[var(--radius-control)] border px-3 text-[12.5px] font-medium md:min-h-[34px]",
                              ch.isActive
                                ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                                : "border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-muted)]",
                            )}
                          >
                            {ch.isActive ? "Activa" : "Pausada"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setCohortToDelete(ch)}
                            aria-label={`Eliminar cohorte ${ch.code}`}
                            className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-control)] border border-[var(--border-subtle)] text-[var(--sem-alert)] hover:border-[var(--sem-alert-border)] hover:bg-[var(--sem-alert-bg)] md:h-[34px] md:w-[34px]"
                          >
                            <Trash2 size={15} strokeWidth={1.75} />
                          </button>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </Drawer.Content>
            </Drawer.Popup>
          </Drawer.Viewport>
        </Drawer.Portal>
      </Drawer.Root>

      <ConfirmDialog
        open={Boolean(cohortToDelete)}
        onOpenChange={(open) => {
          if (!open) setCohortToDelete(null);
        }}
        title={`¿Eliminar la cohorte ${cohortToDelete?.code || ""}?`}
        description="Los alumnos ya registrados mantendrán su cuenta y progreso; solo se dejará de validar este código en nuevos registros."
        confirmLabel="Eliminar cohorte"
        destructive
        onConfirm={handleDeleteCohort}
      />
    </div>
  );
}
