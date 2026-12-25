import clsx from "clsx";
import {
  BarChart3,
  BookOpen,
  Compass,
  Moon,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sun,
  User,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useApp } from "../lib/store";
import { SearchModal } from "./SearchModal";

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, toggleTheme, state, isAdmin } = useApp();
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();

  const openErrorsCount = Object.values(state.errors).filter((e) => !e.resolved).length;
  const isAdminRoute = location.pathname.startsWith("/admin");

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  const studentNavItems = [
    { to: "/", label: "Inicio", icon: Compass, end: true },
    { to: "/ruta/paes-m1", label: "Rutas", icon: BookOpen, matchPrefix: "/ruta" },
    { to: "/progreso", label: "Progreso", icon: BarChart3 },
    { to: "/repaso", label: "Repaso", icon: RotateCcw, badge: openErrorsCount },
    { to: "/cuenta", label: "Cuenta", icon: User },
  ];

  const desktopNavItems = isAdmin
    ? [
        ...studentNavItems,
        { to: "/admin", label: "Admin", icon: SlidersHorizontal, matchPrefix: "/admin" },
      ]
    : studentNavItems;

  const isNavActive = (item: (typeof desktopNavItems)[number]) =>
    item.matchPrefix
      ? location.pathname.startsWith(item.matchPrefix)
      : item.end
        ? location.pathname === "/"
        : location.pathname === item.to;

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      {/* Degradado suave bajo el chrome flotante (sin línea dura) */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 z-20 h-20 bg-gradient-to-b from-[var(--bg-canvas)] via-[var(--bg-canvas)]/88 to-transparent"
      />

      {/* Desktop: cápsula flotante translúcida centrada */}
      <header className="pointer-events-none sticky top-3 z-30 hidden justify-center px-4 md:flex">
        <div className="glass-capsule pointer-events-auto inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5">
          <Link
            to="/"
            className="pressable inline-flex h-9 shrink-0 items-center gap-2 rounded-full pl-1 pr-2.5"
          >
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--text-primary)] font-display text-[15px] font-extrabold text-[var(--bg-canvas)]"
              aria-hidden="true"
            >
              P
            </span>
            <span className="font-display text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
              Paidago
            </span>
          </Link>

          <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

          <nav aria-label="Navegación principal" className="flex items-center gap-0.5">
            {desktopNavItems.map((item) => {
              const active = isNavActive(item);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "pressable inline-flex h-9 items-center gap-1.5 rounded-full px-3.5 text-[13.5px] font-medium whitespace-nowrap",
                    active
                      ? "bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                      : "text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)]/80 hover:text-[var(--text-primary)]",
                  )}
                >
                  <span>{item.label}</span>
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span
                      className={clsx(
                        "rounded-[6px] px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold leading-none",
                        active
                          ? "bg-[var(--bg-canvas)] text-[var(--text-primary)]"
                          : "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]",
                      )}
                    >
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <span className="mx-1 h-4 w-px bg-[var(--border-subtle)]" aria-hidden="true" />

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Buscar tema"
              className="pressable inline-flex h-9 items-center gap-1.5 rounded-full px-3 text-[13.5px] font-medium text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)]/80 hover:text-[var(--text-primary)]"
            >
              <Search size={15} strokeWidth={1.75} />
              <span>Buscar</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
              className="pressable inline-flex h-9 w-9 items-center justify-center rounded-full text-[var(--text-primary)] hover:bg-[var(--bg-surface-subtle)]/80"
            >
              {theme === "dark" ? (
                <Sun size={16} strokeWidth={1.75} />
              ) : (
                <Moon size={16} strokeWidth={1.75} />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Móvil: cabecera minimalista con marca y botones circulares translúcidos */}
      <header className="pt-safe sticky top-0 z-30 flex items-center justify-between gap-3 px-4 py-2.5 md:hidden">
        <Link
          to="/"
          className="glass-capsule pressable inline-flex h-11 shrink-0 items-center gap-2 rounded-full pl-2 pr-4"
        >
          <span
            className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[var(--text-primary)] font-display text-[15px] font-extrabold text-[var(--bg-canvas)]"
            aria-hidden="true"
          >
            P
          </span>
          <span className="font-display text-[16px] font-bold tracking-tight text-[var(--text-primary)]">
            Paidago
          </span>
        </Link>

        <div className="flex items-center gap-2">
          {isAdmin && (
            <Link
              to="/admin"
              aria-label="Panel de administración"
              aria-current={isAdminRoute ? "page" : undefined}
              className={clsx(
                "glass-capsule pressable inline-flex h-11 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold",
                isAdminRoute
                  ? "border-[var(--text-primary)] !bg-[var(--text-primary)] text-[var(--bg-canvas)]"
                  : "text-[var(--text-primary)]",
              )}
            >
              <SlidersHorizontal size={16} strokeWidth={1.75} />
              <span>Admin</span>
            </Link>
          )}
          <button
            type="button"
            onClick={() => setSearchOpen(true)}
            aria-label="Buscar tema"
            className="glass-capsule pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)]"
          >
            <Search size={17} strokeWidth={1.75} />
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            className="glass-capsule pressable inline-flex h-11 w-11 items-center justify-center rounded-full text-[var(--text-primary)]"
          >
            {theme === "dark" ? (
              <Sun size={17} strokeWidth={1.75} />
            ) : (
              <Moon size={17} strokeWidth={1.75} />
            )}
          </button>
        </div>
      </header>

      <main
        id="main-content"
        className={clsx(
          "mx-auto w-full flex-1 px-4 pb-[calc(6.75rem+env(safe-area-inset-bottom,0px))] pt-4 sm:px-6 md:pb-16 md:pt-8",
          isAdminRoute ? "max-w-[1160px]" : "max-w-[1040px]",
        )}
      >
        {children}
      </main>

      <footer className="hidden py-8 md:block">
        <div className="mx-auto flex max-w-[1040px] items-center justify-center px-6 text-[13px] text-[var(--text-muted)]">
          <p>Paidago · Matemática Media y PAES Chile</p>
        </div>
      </footer>

      {/* Scrim suave bajo el dock flotante móvil para sostener contraste al hacer scroll */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-20 h-24 bg-gradient-to-t from-[var(--bg-canvas)] via-[var(--bg-canvas)]/85 to-transparent md:hidden"
      />

      {/* Móvil: dock flotante translúcido (5 íconos intactos) */}
      <nav
        aria-label="Navegación móvil"
        className="glass-capsule fixed inset-x-3 bottom-[max(10px,env(safe-area-inset-bottom,0px))] z-30 rounded-[24px] px-1.5 py-1 md:hidden"
      >
        <div className="grid grid-cols-5 gap-0.5">
          {studentNavItems.map((item) => {
            const Icon = item.icon;
            const customActive = item.matchPrefix
              ? location.pathname.startsWith(item.matchPrefix)
              : undefined;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => {
                  const active = customActive ?? isActive;
                  return clsx(
                    "pressable relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[18px] px-1 text-[11px]",
                    active
                      ? "bg-[var(--bg-surface-subtle)]/90 font-semibold text-[var(--text-primary)]"
                      : "font-medium text-[var(--text-muted)]",
                  );
                }}
              >
                <span className="relative">
                  <Icon size={20} strokeWidth={1.75} />
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span className="absolute -right-2.5 -top-1 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 font-mono-tabular text-[10px] font-semibold leading-[15px] text-[var(--text-primary)]">
                      {item.badge > 99 ? "99+" : item.badge}
                    </span>
                  )}
                </span>
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>

      <SearchModal open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}
