import clsx from "clsx";
import {
  BarChart3,
  BookOpen,
  Compass,
  Moon,
  RotateCcw,
  Search,
  Sun,
  User,
} from "lucide-react";
import { useEffect, useState, type ReactNode } from "react";
import { Link, NavLink, useLocation } from "react-router-dom";
import { useApp } from "../lib/store";
import { SearchModal } from "./SearchModal";

export function AppShell({ children }: { children: ReactNode }) {
  const { theme, toggleTheme, state } = useApp();
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();

  const openErrorsCount = Object.values(state.errors).filter((e) => !e.resolved).length;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen(true);
      } else if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes((document.activeElement?.tagName || "").toUpperCase())
      ) {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" as ScrollBehavior });
  }, [location.pathname]);

  const navItems = [
    { to: "/", label: "Inicio", icon: Compass, end: true },
    { to: "/ruta/paes-m1", label: "Rutas", icon: BookOpen, matchPrefix: "/ruta" },
    { to: "/progreso", label: "Progreso", icon: BarChart3 },
    { to: "/repaso", label: "Repaso", icon: RotateCcw, badge: openErrorsCount },
    { to: "/cuenta", label: "Cuenta", icon: User },
  ];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <header className="chrome-bar pt-safe sticky top-0 z-30 border-b border-[var(--border-subtle)]">
        <div className="mx-auto flex h-[56px] max-w-[1160px] items-center justify-between gap-3 px-4 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2">
            <span
              className="inline-flex h-7 w-7 items-center justify-center rounded-[6px] bg-[var(--text-primary)] font-display text-[16px] font-extrabold text-[var(--bg-canvas)]"
              aria-hidden="true"
            >
              P
            </span>
            <span className="font-display text-[18px] font-bold tracking-tight text-[var(--text-primary)]">
              Paidago
            </span>
          </Link>

          <nav aria-label="Navegación principal" className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const isActive = item.matchPrefix
                ? location.pathname.startsWith(item.matchPrefix)
                : item.end
                  ? location.pathname === "/"
                  : location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  aria-current={isActive ? "page" : undefined}
                  className={clsx(
                    "pressable relative inline-flex h-9 items-center gap-2 rounded-[6px] px-3 text-[14px] font-medium",
                    isActive
                      ? "bg-[var(--bg-surface-subtle)] text-[var(--text-primary)]"
                      : "text-[var(--text-muted)]",
                  )}
                >
                  <item.icon size={15} strokeWidth={1.75} />
                  <span>{item.label}</span>
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span className="ml-0.5 rounded-[4px] bg-[var(--accent-cta)] px-1.5 py-0.5 font-mono-tabular text-[11px] font-semibold text-[var(--accent-cta-text)]">
                      {item.badge}
                    </span>
                  )}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Buscar tema u OA"
              className="pressable inline-flex h-11 items-center gap-2 rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 text-[13.5px] text-[var(--text-muted)] md:h-9"
            >
              <Search size={15} strokeWidth={1.75} />
              <span className="hidden lg:inline">Buscar...</span>
              <kbd className="hidden rounded-[4px] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-1.5 py-0.5 font-mono-tabular text-[10.5px] text-[var(--text-muted)] lg:inline">
                ⌘K
              </kbd>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
              className="pressable inline-flex h-11 w-11 items-center justify-center rounded-[6px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] text-[var(--text-primary)] md:h-9 md:w-9"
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

      <main
        id="main-content"
        className="mx-auto w-full max-w-[1160px] flex-1 px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom,0px))] pt-5 sm:px-6 md:pb-12 md:pt-7"
      >
        {children}
      </main>

      <footer className="hidden border-t border-[var(--border-subtle)] py-5 md:block">
        <div className="mx-auto flex max-w-[1160px] items-center justify-between px-6 text-[13px] text-[var(--text-muted)]">
          <p>Paidago · Matemática Media y PAES Chile</p>
          <p>Guardado en este dispositivo</p>
        </div>
      </footer>

      <nav
        aria-label="Navegación móvil"
        className="chrome-bar pb-safe fixed bottom-0 left-0 right-0 z-30 border-t border-[var(--border-subtle)] md:hidden"
      >
        <div className="grid grid-cols-5 px-1 pt-1.5">
          {navItems.map((item) => {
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
                    "pressable relative flex min-h-[48px] flex-col items-center justify-center gap-0.5 rounded-[8px] px-1 text-[11px] font-medium",
                    active ? "text-[var(--accent-soft-text)]" : "text-[var(--text-muted)]",
                  );
                }}
              >
                <span className="relative">
                  <Icon size={20} strokeWidth={1.75} />
                  {typeof item.badge === "number" && item.badge > 0 && (
                    <span className="absolute -right-2 -top-1 rounded-[4px] bg-[var(--accent-cta)] px-1 font-mono-tabular text-[9px] font-semibold leading-[14px] text-[var(--accent-cta-text)]">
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
