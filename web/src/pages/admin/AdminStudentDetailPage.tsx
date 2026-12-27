import { Dialog } from "@base-ui/react/dialog";
import clsx from "clsx";
import { Check, ChevronLeft, Copy, KeyRound, Save, X } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "../../components/ConfirmDialog";
import { DashboardSkeleton } from "../../components/Skeletons";
import {
  getAdminStudentDetail,
  listAdminCohorts,
  resetAdminStudentPassword,
  updateAdminStudent,
} from "../../lib/adminApi";
import {
  ACADEMIC_STAGE_OPTIONS,
  AXIS_OPTIONS,
  COURSE_TRACK_OPTIONS,
  formatAcademicStage,
} from "../../lib/blockText";
import { computeStreak } from "../../lib/storage";
import { useApp } from "../../lib/store";
import { useDocumentMeta } from "../../lib/useDocumentMeta";
import type { AdminCohort, AdminStudentDetail } from "../../types/admin";
import type { ActivityDay } from "../../types/content";

function parseApiDate(iso: string): Date {
  const trimmed = iso.trim();
  if (/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(trimmed)) {
    return new Date(`${trimmed.replace(" ", "T")}Z`);
  }
  return new Date(trimmed);
}

function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  try {
    return new Intl.DateTimeFormat("es-CL", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(parseApiDate(iso));
  } catch {
    return iso;
  }
}

export function AdminStudentDetailPage() {
  const { userId } = useParams<{ userId: string }>();
  const { manifest } = useApp();

  const [detail, setDetail] = useState<AdminStudentDetail | null>(null);
  const [cohorts, setCohorts] = useState<AdminCohort[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Estado editable
  const [courseLevel, setCourseLevel] = useState("paes-m1");
  const [cohortCode, setCohortCode] = useState("");
  const [isActive, setIsActive] = useState(true);
  const [adminNotes, setAdminNotes] = useState("");
  const [saving, setSaving] = useState(false);

  // Reset password
  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  const [tempPassword, setTempPassword] = useState<string | null>(null);
  const [copiedPwd, setCopiedPwd] = useState(false);

  useDocumentMeta({
    title: detail ? `${detail.student.displayName} · Admin` : "Alumno · Admin",
    canonicalPath: userId ? `/admin/alumnos/${userId}` : "/admin/alumnos",
  });

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError(null);
    try {
      const [det, chList] = await Promise.all([
        getAdminStudentDetail(userId),
        listAdminCohorts(),
      ]);
      setDetail(det);
      setCohorts(chList);
      setCourseLevel(det.student.courseLevel || det.student.preferredTrack || "paes-m1");
      setCohortCode(det.student.cohortCode || "");
      setIsActive(det.student.isActive);
      setAdminNotes(det.student.adminNotes || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "No se pudo cargar el perfil.");
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    void load();
  }, [load]);

  const activityMap = useMemo(() => {
    const map: Record<string, ActivityDay> = {};
    for (const d of detail?.state.activityDates || []) {
      map[d.studyDate] = d;
    }
    return map;
  }, [detail]);

  const streak = useMemo(() => computeStreak(activityMap), [activityMap]);

  const axisStats = useMemo(() => {
    if (!detail) return [];
    return AXIS_OPTIONS.map((ax) => {
      const attempts = detail.state.attempts.filter((a) => a.axisId === ax.id);
      const completed = detail.state.progress.filter(
        (p) => p.axisId === ax.id && p.lessonCompleted,
      ).length;
      const openErr = detail.state.errors.filter(
        (e) => e.axisId === ax.id && !e.resolved,
      ).length;
      const avg =
        attempts.length > 0
          ? Math.round(
              attempts.reduce((sum, a) => sum + (Number(a.scorePct) || 0), 0) /
                attempts.length,
            )
          : null;
      return { ...ax, completed, attempts: attempts.length, openErr, avg };
    });
  }, [detail]);

  const trackStats = useMemo(() => {
    if (!detail) return [];
    return COURSE_TRACK_OPTIONS.map((tr) => {
      const prog = detail.state.progress.filter((p) => p.trackId === tr.id);
      const done = prog.filter((p) => p.lessonCompleted).length;
      const totalInManifest =
        manifest?.modules.filter((m) => m.trackId === tr.id && m.status === "published")
          .length || 0;
      const attempts = detail.state.attempts.filter((a) => a.trackId === tr.id);
      return { ...tr, done, totalInManifest, attempts: attempts.length };
    }).filter((t) => t.done > 0 || t.attempts > 0 || t.id === courseLevel);
  }, [detail, manifest, courseLevel]);

  const handleSave = async () => {
    if (!userId || !detail) return;
    setSaving(true);
    try {
      const updated = await updateAdminStudent(userId, {
        courseLevel,
        preferredTrack: courseLevel,
        cohortCode: cohortCode.trim() ? cohortCode.trim() : null,
        isActive,
        adminNotes,
      });
      setDetail((prev) => (prev ? { ...prev, student: updated } : prev));
      toast.success("Cambios guardados");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudieron guardar los cambios");
    } finally {
      setSaving(false);
    }
  };

  const handleResetPassword = async () => {
    if (!userId) return;
    try {
      const res = await resetAdminStudentPassword(userId);
      setTempPassword(res.temporaryPassword);
      setCopiedPwd(false);
      toast.success("Contraseña temporal generada");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo restablecer la clave");
    }
  };

  const handleCopyPwd = async () => {
    if (!tempPassword) return;
    try {
      await navigator.clipboard.writeText(tempPassword);
      setCopiedPwd(true);
      toast.success("Clave temporal copiada");
    } catch {
      toast.error("No se pudo copiar automáticamente");
    }
  };

  if (loading) return <DashboardSkeleton />;

  if (error || !detail) {
    return (
      <div className="space-y-4">
        <Link
          to="/admin/alumnos"
          className="inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] md:min-h-0"
        >
          <ChevronLeft size={16} strokeWidth={1.75} />
          Volver a alumnos
        </Link>
        <div className="card-surface p-6">
          <p className="font-display text-[19px] font-bold text-[var(--text-primary)]">
            Alumno no disponible
          </p>
          <p className="mt-1 text-[14px] text-[var(--text-muted)]">{error}</p>
        </div>
      </div>
    );
  }

  const { student, state } = detail;
  const openErrors = state.errors.filter((e) => !e.resolved);
  const resolvedErrors = state.errors.filter((e) => e.resolved);
  const totalDaysActive = state.activityDates.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          to="/admin/alumnos"
          className="inline-flex min-h-[44px] items-center gap-1 text-[14px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)] md:min-h-0"
        >
          <ChevronLeft size={16} strokeWidth={1.75} />
          Alumnos
        </Link>

        <button
          type="button"
          onClick={() => setConfirmResetOpen(true)}
          className="btn-secondary"
        >
          <KeyRound size={15} strokeWidth={1.75} />
          Restablecer contraseña
        </button>
      </div>

      <header className="space-y-1.5 border-b border-[var(--border-subtle)] pb-5">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="font-display text-[clamp(1.7rem,3.4vw,2.2rem)] font-bold text-[var(--text-primary)]">
            {student.displayName}
          </h1>
          <span
            className={clsx(
              "rounded-[var(--radius-tag)] border px-2 py-0.5 text-[12px] font-medium",
              isActive
                ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                : "border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] text-[var(--sem-alert)]",
            )}
          >
            {isActive ? "Cuenta activa" : "Cuenta desactivada"}
          </span>
        </div>
        <p className="break-all text-[14.5px] text-[var(--text-muted)]">{student.email}</p>
        <p className="font-mono-tabular text-[12.5px] text-[var(--text-muted)]">
          Registro: {formatDateTime(student.createdAt)} · Último acceso:{" "}
          {formatDateTime(student.lastLoginAt)}
        </p>
      </header>

      {/* Franja KPI */}
      <section className="grid grid-cols-2 gap-x-6 gap-y-4 border-b border-[var(--border-subtle)] pb-5 sm:grid-cols-4">
        <div>
          <p className="font-mono-tabular text-[24px] font-semibold text-[var(--text-primary)]">
            {state.progress.filter((p) => p.lessonCompleted).length}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">Clases listas</p>
        </div>
        <div>
          <p className="font-mono-tabular text-[24px] font-semibold text-[var(--text-primary)]">
            {state.attempts.length}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">Entregas</p>
        </div>
        <div>
          <p className="font-mono-tabular text-[24px] font-semibold text-[var(--text-primary)]">
            {streak} {streak === 1 ? "día" : "días"}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">
            Racha ({totalDaysActive} días activos)
          </p>
        </div>
        <div>
          <p
            className={clsx(
              "font-mono-tabular text-[24px] font-semibold",
              openErrors.length > 0 ? "text-[var(--sem-alert)]" : "text-[var(--text-primary)]",
            )}
          >
            {openErrors.length}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">
            Errores abiertos ({resolvedErrors.length} resueltos)
          </p>
        </div>
      </section>

      {/* Controles docentes */}
      <section className="card-surface space-y-4 p-5">
        <h2 className="font-display text-[17.5px] font-bold text-[var(--text-primary)]">
          Perfil y notas privadas del profesor
        </h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div>
            <label
              htmlFor="st-course"
              className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
            >
              Etapa académica
            </label>
            <select
              id="st-course"
              value={courseLevel}
              onChange={(e) => setCourseLevel(e.target.value)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            >
              {ACADEMIC_STAGE_OPTIONS.map((opt) => (
                <option key={opt.id} value={opt.id}>
                  {opt.label}
                </option>
              ))}
              {!ACADEMIC_STAGE_OPTIONS.some((opt) => opt.id === courseLevel) && (
                <option value={courseLevel}>{formatAcademicStage(courseLevel)}</option>
              )}
            </select>
          </div>

          <div>
            <label
              htmlFor="st-cohort"
              className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
            >
              Cohorte
            </label>
            <select
              id="st-cohort"
              value={cohortCode}
              onChange={(e) => setCohortCode(e.target.value)}
              className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] pl-3 pr-9 text-[15px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none"
            >
              <option value="">Sin cohorte</option>
              {cohorts.map((ch) => (
                <option key={ch.id} value={ch.code}>
                  {ch.code} · {ch.name}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-col justify-end">
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2.5 rounded-[12px] border border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-3.5 text-[14px] font-medium text-[var(--text-primary)]">
              <input
                type="checkbox"
                checked={isActive}
                onChange={(e) => setIsActive(e.target.checked)}
                className="h-4 w-4 accent-[var(--accent-cta)]"
              />
              <span>Cuenta habilitada</span>
            </label>
          </div>
        </div>

        <div>
          <label
            htmlFor="st-notes"
            className="mb-1 block text-[13px] font-medium text-[var(--text-muted)]"
          >
            Notas privadas (solo visibles para administración)
          </label>
          <textarea
            id="st-notes"
            rows={3}
            value={adminNotes}
            onChange={(e) => setAdminNotes(e.target.value)}
            placeholder="Observaciones de progreso, dificultades detectadas, metas para el próximo ensayo..."
            className="w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 py-2.5 text-[15px] leading-[1.55] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/30"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="button"
            onClick={handleSave}
            disabled={saving}
            className="btn-primary"
          >
            <Save size={15} strokeWidth={1.75} />
            {saving ? "Guardando..." : "Guardar cambios"}
          </button>
        </div>
      </section>

      {/* Resumen por ruta y eje */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card-surface space-y-3 p-5">
          <h2 className="font-display text-[17.5px] font-bold text-[var(--text-primary)]">
            Avance por ruta
          </h2>
          {trackStats.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)]">Sin actividad en rutas todavía.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {trackStats.map((tr) => (
                <li
                  key={tr.id}
                  className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-[14px]"
                >
                  <span className="font-medium text-[var(--text-primary)]">{tr.label}</span>
                  <span className="font-mono-tabular text-[13px] text-[var(--text-muted)]">
                    {tr.done}
                    {tr.totalInManifest > 0 ? `/${tr.totalInManifest}` : ""} clases ·{" "}
                    {tr.attempts} entregas
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card-surface space-y-3 p-5">
          <h2 className="font-display text-[17.5px] font-bold text-[var(--text-primary)]">
            Desempeño por eje
          </h2>
          <ul className="divide-y divide-[var(--border-subtle)]">
            {axisStats.map((ax) => (
              <li
                key={ax.id}
                className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0 text-[14px]"
              >
                <div className="min-w-0">
                  <p className="truncate font-medium text-[var(--text-primary)]">{ax.label}</p>
                  <p className="text-[12.5px] text-[var(--text-muted)]">
                    {ax.completed} clases · {ax.openErr} errores abiertos
                  </p>
                </div>
                <span className="shrink-0 font-mono-tabular text-[14px] font-semibold text-[var(--text-primary)]">
                  {ax.avg != null ? `${ax.avg}%` : "—"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      </div>

      {/* Historial de entregas y banco de errores */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <section className="card-surface space-y-3 p-5">
          <h2 className="font-display text-[17.5px] font-bold text-[var(--text-primary)]">
            Historial de entregas
          </h2>
          {state.attempts.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)]">Sin entregas registradas.</p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {state.attempts.slice(0, 20).map((att) => (
                <li
                  key={att.id}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono-tabular text-[13.5px] font-medium text-[var(--text-primary)]">
                      {att.moduleId}
                    </p>
                    <p className="text-[12.5px] text-[var(--text-muted)]">
                      {att.correctCount}/{att.totalQuestions} · {att.mode} ·{" "}
                      {formatDateTime(att.completedAt)}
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

        <section className="card-surface space-y-3 p-5">
          <h2 className="font-display text-[17.5px] font-bold text-[var(--text-primary)]">
            Banco de errores
          </h2>
          {state.errors.length === 0 ? (
            <p className="text-[14px] text-[var(--text-muted)]">
              No tiene errores registrados.
            </p>
          ) : (
            <ul className="divide-y divide-[var(--border-subtle)]">
              {state.errors.slice(0, 25).map((err) => (
                <li
                  key={err.questionKey}
                  className="flex items-center justify-between gap-3 py-3 first:pt-0 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="truncate font-mono-tabular text-[13.5px] font-medium text-[var(--text-primary)]">
                      {err.questionKey}
                    </p>
                    <p className="text-[12.5px] text-[var(--text-muted)]">
                      {err.skill} · Fallos: {err.wrongCount}
                      {err.lastWrongAnswer ? ` · Última: ${err.lastWrongAnswer}` : ""}
                    </p>
                  </div>
                  <span
                    className={clsx(
                      "shrink-0 rounded-[var(--radius-tag)] border px-2 py-0.5 text-[12px] font-medium",
                      err.resolved
                        ? "border-[var(--sem-tip-border)] bg-[var(--sem-tip-bg)] text-[var(--sem-tip)]"
                        : "border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] text-[var(--sem-alert)]",
                    )}
                  >
                    {err.resolved ? "Resuelto" : "Abierto"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <ConfirmDialog
        open={confirmResetOpen}
        onOpenChange={setConfirmResetOpen}
        title={`¿Restablecer la contraseña de ${student.displayName}?`}
        description="Se generará una nueva clave temporal y se cerrarán todas sus sesiones activas en otros dispositivos."
        confirmLabel="Generar clave temporal"
        destructive
        onConfirm={() => {
          void handleResetPassword();
        }}
      />

      {/* Modal para mostrar la clave temporal UNA sola vez */}
      <Dialog.Root
        open={Boolean(tempPassword)}
        onOpenChange={(open) => {
          if (!open) setTempPassword(null);
        }}
      >
        <Dialog.Portal>
          <Dialog.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
          <Dialog.Viewport className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <Dialog.Popup className="dialog-popup w-full max-w-md rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-6 shadow-[var(--shadow-elevated)] focus:outline-none">
              <div className="flex items-start justify-between gap-2">
                <Dialog.Title className="font-display text-[19px] font-bold text-[var(--text-primary)]">
                  Contraseña temporal generada
                </Dialog.Title>
                <Dialog.Close
                  aria-label="Cerrar"
                  className="pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] md:h-9 md:w-9"
                >
                  <X size={17} strokeWidth={1.75} />
                </Dialog.Close>
              </div>
              <Dialog.Description className="mt-2 text-[14px] leading-[1.55] text-[var(--text-muted)]">
                Compártela con {student.displayName}. Por seguridad no volverá a mostrarse al cerrar esta ventana.
              </Dialog.Description>
              <div className="mt-4 flex items-center gap-2 rounded-[12px] border border-[var(--border-strong)] bg-[var(--bg-canvas)] p-3">
                <code className="min-w-0 flex-1 break-all font-mono-tabular text-[16px] font-semibold text-[var(--text-primary)]">
                  {tempPassword}
                </code>
                <button
                  type="button"
                  onClick={handleCopyPwd}
                  className="btn-secondary shrink-0 !min-h-[44px] !px-3 md:!min-h-[38px]"
                >
                  {copiedPwd ? (
                    <>
                      <Check size={15} strokeWidth={2} />
                      Copiada
                    </>
                  ) : (
                    <>
                      <Copy size={15} strokeWidth={1.75} />
                      Copiar
                    </>
                  )}
                </button>
              </div>
              <div className="mt-5 flex justify-end">
                <Dialog.Close className="btn-primary">Listo</Dialog.Close>
              </div>
            </Dialog.Popup>
          </Dialog.Viewport>
        </Dialog.Portal>
      </Dialog.Root>
    </div>
  );
}
