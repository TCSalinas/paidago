import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { useApp } from "../lib/store";
import { DashboardSkeleton } from "./Skeletons";

export function AdminGuard({ children }: { children: ReactNode }) {
  const { authLoading, user, isAdmin } = useApp();

  if (authLoading) {
    return <DashboardSkeleton />;
  }

  if (!user || !isAdmin) {
    return (
      <div className="mx-auto max-w-lg py-10">
        <section className="card-surface space-y-4 p-6 sm:p-8">
          <div className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]">
            <Lock size={18} strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="space-y-1.5">
            <h1 className="font-display text-[22px] font-bold text-[var(--text-primary)]">
              Acceso restringido a administración
            </h1>
            <p className="text-[14.5px] leading-[1.6] text-[var(--text-muted)]">
              {user
                ? `La cuenta ${user.email} tiene perfil de estudiante y no cuenta con permisos para editar clases o ver registros de alumnos.`
                : "Inicia sesión con una cuenta de administrador o docente para gestionar alumnos, clases y banco de ejercicios."}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 pt-2">
            <Link to="/cuenta" className="btn-primary">
              {user ? "Cambiar de cuenta" : "Iniciar sesión en Cuenta"}
            </Link>
            <Link to="/" className="btn-secondary">
              Volver al inicio
            </Link>
          </div>
        </section>
      </div>
    );
  }

  return <>{children}</>;
}
