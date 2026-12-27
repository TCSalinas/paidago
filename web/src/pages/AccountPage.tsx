import clsx from "clsx";
import {
  Check,
  Cloud,
  Download,
  LogOut,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import { toast } from "sonner";
import { ConfirmDialog } from "../components/ConfirmDialog";
import {
  ACADEMIC_STAGE_OPTIONS,
  defaultTrackForStage,
  formatAcademicStage,
} from "../lib/blockText";
import { useApp } from "../lib/store";
import { useDocumentMeta } from "../lib/useDocumentMeta";

export function AccountPage() {
  useDocumentMeta({
    title: "Cuenta",
    description:
      "Sincroniza tu avance en la nube, elige tu curso o administra copias de seguridad locales en Paidago.",
    canonicalPath: "/cuenta",
  });
  const {
    state,
    user,
    isAdmin,
    apiConfigured,
    syncing,
    lastSyncAt,
    syncMessage,
    register,
    login,
    updateProfile,
    logout,
    syncNow,
    importJsonBackup,
    resetLocalProgress,
  } = useApp();

  const [authMode, setAuthMode] = useState<"register" | "login">("register");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [courseLevel, setCourseLevel] = useState("4m");
  const [cohortCode, setCohortCode] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Campos de edición de perfil autenticado
  const [profileName, setProfileName] = useState("");
  const [profileCourse, setProfileCourse] = useState("4m");
  const [profileCohort, setProfileCohort] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  const [confirmReset, setConfirmReset] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (user) {
      setProfileName(user.displayName || "");
      setProfileCourse(user.courseLevel || user.preferredTrack || "4m");
      setProfileCohort(user.cohortCode || "");
    }
  }, [user]);

  const localSummary = {
    lessons: Object.values(state.progress).filter((p) => p.lessonCompleted).length,
    attempts: state.attempts.length,
    errors: Object.values(state.errors).filter((e) => !e.resolved).length,
    bookmarks: Object.keys(state.bookmarks).length,
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      if (authMode === "register") {
        await register(email.trim(), password, displayName.trim(), {
          courseLevel,
          preferredTrack: defaultTrackForStage(courseLevel),
          cohortCode: cohortCode.trim() || undefined,
        });
        toast.success("Cuenta creada y progreso sincronizado");
      } else {
        await login(email.trim(), password);
        toast.success("Sesión iniciada");
      }
      setPassword("");
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "No se pudo completar.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault();
    if (!profileName.trim()) {
      toast.error("Ingresa tu nombre");
      return;
    }
    setSavingProfile(true);
    try {
      await updateProfile({
        displayName: profileName.trim(),
        courseLevel: profileCourse,
        preferredTrack: defaultTrackForStage(profileCourse),
        cohortCode: profileCohort.trim() ? profileCohort.trim() : null,
      });
      toast.success("Perfil actualizado");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "No se pudo guardar el perfil");
    } finally {
      setSavingProfile(false);
    }
  };

  const handleExport = () => {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `paidago-respaldo-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.success("Copia descargada");
  };

  const handleImportFile = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        importJsonBackup(String(reader.result || ""));
        toast.success("Copia restaurada");
      } catch (err) {
        toast.error(err instanceof Error ? err.message : "Archivo inválido");
      }
    };
    reader.readAsText(file);
  };

  const courseLabel = (id: string | undefined) => formatAcademicStage(id);

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <header className="space-y-1">
        <h1 className="font-display text-[clamp(1.75rem,3.6vw,2.4rem)] font-bold text-[var(--text-primary)]">
          Cuenta
        </h1>
        <p className="text-[15px] text-[var(--text-muted)]">
          {user
            ? "Tu avance se sincroniza automáticamente con tu cuenta."
            : "Tu avance se guarda en este dispositivo hasta que inicies sesión."}
        </p>
      </header>

      {/* Franja compacta sin caja innecesaria */}
      <section className="grid grid-cols-2 gap-y-4 border-y border-[var(--border-subtle)] py-4 sm:grid-cols-4">
        <div>
          <p className="font-mono-tabular text-[22px] font-semibold text-[var(--text-primary)]">
            {localSummary.lessons}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">Clases</p>
        </div>
        <div>
          <p className="font-mono-tabular text-[22px] font-semibold text-[var(--text-primary)]">
            {localSummary.attempts}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">Entregas</p>
        </div>
        <div>
          <p className="font-mono-tabular text-[22px] font-semibold text-[var(--text-primary)]">
            {localSummary.errors}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">Errores</p>
        </div>
        <div>
          <p className="font-mono-tabular text-[22px] font-semibold text-[var(--text-primary)]">
            {localSummary.bookmarks}
          </p>
          <p className="text-[12.5px] text-[var(--text-muted)]">Guardados</p>
        </div>
      </section>

      {/* Acceso directo a Administración cuando la cuenta es admin/teacher */}
      {user && isAdmin && (
        <section className="card-surface flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 space-y-1">
            <h2 className="font-display text-[17.5px] font-bold text-[var(--text-primary)]">
              Panel de Administración
            </h2>
            <p className="text-[14px] leading-[1.55] text-[var(--text-muted)]">
              Gestiona alumnos, cohortes, clases con vista previa KaTeX y el banco de ejercicios.
            </p>
          </div>
          <Link to="/admin" className="btn-primary shrink-0 self-start sm:self-center">
            <SlidersHorizontal size={16} strokeWidth={1.75} />
            Abrir panel
          </Link>
        </section>
      )}

      {user ? (
        <section className="card-surface space-y-5 p-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-4">
            <div className="min-w-0 space-y-0.5">
              <p className="truncate text-[16px] font-semibold text-[var(--text-primary)]">
                {user.displayName}
              </p>
              <p className="break-all text-[14px] text-[var(--text-muted)]">{user.email}</p>
              <p className="font-mono-tabular text-[12.5px] text-[var(--text-muted)]">
                {courseLabel(user.courseLevel || user.preferredTrack)}
                {user.cohortCode ? ` · Cohorte ${user.cohortCode}` : ""}
              </p>
            </div>
            <span className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[var(--sem-tip)]">
              <Cloud size={15} strokeWidth={1.75} />
              Conectada
            </span>
          </div>

          {/* Edición de perfil: nombre, curso y cohorte */}
          <form onSubmit={handleSaveProfile} className="space-y-4">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <label
                  htmlFor="prof-name"
                  className="mb-1 block text-[13.5px] font-medium text-[var(--text-primary)]"
                >
                  Nombre
                </label>
                <input
                  id="prof-name"
                  type="text"
                  required
                  value={profileName}
                  onChange={(e) => setProfileName(e.target.value)}
                  className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[16px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
                />
              </div>

              <div>
                <label
                  htmlFor="prof-course"
                  className="mb-1 block text-[13.5px] font-medium text-[var(--text-primary)]"
                >
                  Etapa académica
                </label>
                <select
                  id="prof-course"
                  value={profileCourse}
                  onChange={(e) => setProfileCourse(e.target.value)}
                  className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[16px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
                >
                  {ACADEMIC_STAGE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label}
                    </option>
                  ))}
                  {!ACADEMIC_STAGE_OPTIONS.some((opt) => opt.id === profileCourse) && (
                    <option value={profileCourse}>{formatAcademicStage(profileCourse)}</option>
                  )}
                </select>
                <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                  Solo dato de perfil: tienes acceso libre a todos los cursos y PAES.
                </p>
              </div>

              <div>
                <label
                  htmlFor="prof-cohort"
                  className="mb-1 block text-[13.5px] font-medium text-[var(--text-primary)]"
                >
                  Código de grupo / cohorte (opcional)
                </label>
                <input
                  id="prof-cohort"
                  type="text"
                  value={profileCohort}
                  onChange={(e) => setProfileCohort(e.target.value)}
                  placeholder="Ej: 4MA-2027"
                  className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 font-mono-tabular text-[16px] text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 pt-1">
              <button
                type="submit"
                disabled={savingProfile}
                className="btn-secondary"
              >
                <Check size={15} strokeWidth={2} />
                {savingProfile ? "Guardando..." : "Guardar perfil"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  const ok = await syncNow();
                  if (ok) toast.success("Progreso sincronizado");
                  else toast.error("No pudimos sincronizar ahora");
                }}
                disabled={syncing}
                className={clsx(isAdmin ? "btn-secondary" : "btn-primary")}
              >
                <RefreshCw
                  size={15}
                  strokeWidth={1.75}
                  className={syncing ? "animate-spin" : ""}
                />
                {syncing ? "Sincronizando..." : "Sincronizar"}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await logout();
                  toast("Sesión cerrada");
                }}
                className="btn-secondary"
              >
                <LogOut size={15} strokeWidth={1.75} />
                Cerrar sesión
              </button>
            </div>
          </form>

          {(syncMessage || lastSyncAt) && (
            <div className="space-y-0.5 border-t border-[var(--border-subtle)] pt-3">
              {syncMessage && (
                <p className="text-[13.5px] text-[var(--text-muted)]">{syncMessage}</p>
              )}
              {lastSyncAt && (
                <p className="text-[12.5px] text-[var(--text-muted)]">
                  Última sincronización: {new Date(lastSyncAt).toLocaleTimeString("es-CL")}
                </p>
              )}
            </div>
          )}
        </section>
      ) : apiConfigured ? (
        <section className="card-surface space-y-4 p-5">
          {syncMessage && (
            <p
              role="alert"
              className="rounded-[12px] border border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] px-3.5 py-2.5 text-[14px] text-[var(--sem-alert)]"
            >
              {syncMessage}
            </p>
          )}

          <div className="flex gap-2 border-b border-[var(--border-subtle)] pb-3">
            <button
              type="button"
              aria-pressed={authMode === "register"}
              onClick={() => {
                setAuthMode("register");
                setFormError(null);
              }}
              className={clsx(
                "pressable h-11 rounded-[var(--radius-control)] px-4 text-[14px] font-semibold md:h-9",
                authMode === "register"
                  ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]",
              )}
            >
              Crear cuenta
            </button>
            <button
              type="button"
              aria-pressed={authMode === "login"}
              onClick={() => {
                setAuthMode("login");
                setFormError(null);
              }}
              className={clsx(
                "pressable h-11 rounded-[var(--radius-control)] px-4 text-[14px] font-semibold md:h-9",
                authMode === "login"
                  ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                  : "text-[var(--text-muted)]",
              )}
            >
              Iniciar sesión
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {authMode === "register" && (
              <>
                <div>
                  <label
                    htmlFor="acc-name"
                    className="mb-1 block text-[14px] font-medium text-[var(--text-primary)]"
                  >
                    Nombre
                  </label>
                  <input
                    id="acc-name"
                    type="text"
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    autoComplete="name"
                    className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[16px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
                  />
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="acc-course"
                      className="mb-1 block text-[14px] font-medium text-[var(--text-primary)]"
                    >
                      ¿En qué etapa estás?
                    </label>
                    <select
                      id="acc-course"
                      value={courseLevel}
                      onChange={(e) => setCourseLevel(e.target.value)}
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3 text-[16px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
                    >
                      {ACADEMIC_STAGE_OPTIONS.map((opt) => (
                        <option key={opt.id} value={opt.id}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                    <p className="mt-1 text-[12px] text-[var(--text-muted)]">
                      Solo para tu perfil: podrás entrar libremente a todos los cursos y PAES.
                    </p>
                  </div>

                  <div>
                    <label
                      htmlFor="acc-cohort"
                      className="mb-1 block text-[14px] font-medium text-[var(--text-primary)]"
                    >
                      Código de grupo / cohorte{" "}
                      <span className="font-normal text-[var(--text-muted)]">(opcional)</span>
                    </label>
                    <input
                      id="acc-cohort"
                      type="text"
                      value={cohortCode}
                      onChange={(e) => setCohortCode(e.target.value)}
                      placeholder="Ej: 4MA-2027"
                      className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 font-mono-tabular text-[16px] text-[var(--text-primary)] placeholder:font-sans placeholder:text-[var(--text-muted)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
                    />
                  </div>
                </div>
              </>
            )}

            <div>
              <label
                htmlFor="acc-email"
                className="mb-1 block text-[14px] font-medium text-[var(--text-primary)]"
              >
                Correo
              </label>
              <input
                id="acc-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[16px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
              />
            </div>

            <div>
              <label
                htmlFor="acc-password"
                className="mb-1 block text-[14px] font-medium text-[var(--text-primary)]"
              >
                Contraseña
              </label>
              <input
                id="acc-password"
                type="password"
                required
                minLength={authMode === "register" ? 8 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete={authMode === "register" ? "new-password" : "current-password"}
                className="h-11 w-full rounded-[12px] border border-[var(--border-control)] bg-[var(--bg-canvas)] px-3.5 text-[16px] text-[var(--text-primary)] focus:border-[var(--accent-cta)] focus:outline-none focus:ring-2 focus:ring-[var(--accent-cta)]/35"
              />
            </div>

            {formError && (
              <p
                role="alert"
                className="rounded-[12px] border border-[var(--sem-alert-border)] bg-[var(--sem-alert-bg)] px-3.5 py-2.5 text-[14px] text-[var(--sem-alert)]"
              >
                {formError}
              </p>
            )}

            <button type="submit" disabled={submitting} className="btn-primary w-full">
              {submitting
                ? "Cargando..."
                : authMode === "register"
                  ? "Crear cuenta"
                  : "Iniciar sesión"}
            </button>
          </form>
        </section>
      ) : null}

      {/* Respaldo local */}
      <section className="card-surface space-y-3 p-5">
        <h2 className="text-[14px] font-semibold text-[var(--text-primary)]">
          Copia de seguridad local
        </h2>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleExport}
            className="btn-secondary !h-11 text-[13.5px] md:!h-9"
          >
            <Download size={15} strokeWidth={1.75} />
            Descargar copia
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="btn-secondary !h-11 text-[13.5px] md:!h-9"
          >
            <Upload size={15} strokeWidth={1.75} />
            Restaurar copia
          </button>
          <input
            ref={fileRef}
            type="file"
            aria-label="Seleccionar copia de seguridad"
            accept="application/json"
            className="hidden"
            onChange={(e) => {
              handleImportFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="btn-secondary !h-11 text-[13.5px] text-[var(--sem-alert)] md:!h-9"
          >
            <Trash2 size={15} strokeWidth={1.75} />
            Reiniciar avance
          </button>
        </div>
      </section>

      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title="¿Reiniciar tu avance local?"
        description="Se borrarán clases marcadas, historial y errores de este dispositivo."
        confirmLabel="Borrar avance"
        destructive
        onConfirm={() => {
          resetLocalProgress();
          toast.success("Avance local reiniciado");
        }}
      />
    </div>
  );
}
