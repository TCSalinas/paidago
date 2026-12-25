import clsx from "clsx";
import { BookOpen, ClipboardList, LayoutGrid, Users } from "lucide-react";
import { Link, Outlet, useLocation } from "react-router-dom";
import { useApp } from "../lib/store";
import { AdminGuard } from "./AdminGuard";

const ADMIN_TABS = [
  { to: "/admin", label: "Resumen", icon: LayoutGrid, exact: true },
  { to: "/admin/alumnos", label: "Alumnos", icon: Users, matchPrefix: "/admin/alumnos" },
  { to: "/admin/clases", label: "Clases", icon: BookOpen, matchPrefix: "/admin/clases" },
  {
    to: "/admin/ejercicios",
    label: "Ejercicios",
    icon: ClipboardList,
    matchPrefix: "/admin/ejercicios",
  },
];

export function AdminLayout() {
  const location = useLocation();
  const { user } = useApp();

  return (
    <AdminGuard>
      <div className="space-y-6">
        <div className="flex flex-col gap-3 border-b border-[var(--border-subtle)] pb-4 sm:flex-row sm:items-center sm:justify-between">
          <nav
            aria-label="Secciones de administración"
            className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5"
          >
            {ADMIN_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = tab.exact
                ? location.pathname === tab.to
                : Boolean(tab.matchPrefix && location.pathname.startsWith(tab.matchPrefix));
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "pressable inline-flex min-h-[44px] shrink-0 items-center gap-2 rounded-full border px-4 text-[13.5px] font-medium whitespace-nowrap md:min-h-[36px]",
                    active
                      ? "border-[var(--text-primary)] bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                      : "border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
                  )}
                >
                  <Icon size={15} strokeWidth={1.75} />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </nav>

          {user && (
            <p className="font-mono-tabular text-[12.5px] text-[var(--text-muted)]">
              {user.role === "admin" ? "Admin" : "Docente"} · {user.email}
            </p>
          )}
        </div>

        <Outlet />
      </div>
    </AdminGuard>
  );
}
