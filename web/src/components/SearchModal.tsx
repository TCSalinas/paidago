import { Dialog } from "@base-ui/react/dialog";
import { Command } from "cmdk";
import { BookOpen, ClipboardList, Search, X } from "lucide-react";
import { useMemo } from "react";
import { useNavigate } from "react-router-dom";
import { formatModuleDisplayLabel } from "../lib/learningPath";
import { useApp } from "../lib/store";

function normalizeText(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "");
}

export function SearchModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { manifest } = useApp();
  const navigate = useNavigate();

  const groups = useMemo(() => {
    if (!manifest) return { paes: [], media: [] };
    const trackMap = new Map(manifest.tracks.map((t) => [t.id, t]));
    const paes = manifest.modules.filter((m) => trackMap.get(m.trackId)?.category === "paes");
    const media = manifest.modules.filter((m) => trackMap.get(m.trackId)?.category === "media");
    return { paes, media };
  }, [manifest]);

  const trackLabel = (id: string) => manifest?.tracks.find((t) => t.id === id)?.shortLabel || id;

  const handleSelect = (modId: string, trackId: string, status: string, hasLesson: boolean) => {
    const target =
      status !== "published"
        ? `/ruta/${trackId}`
        : hasLesson
          ? `/clase/${modId}`
          : `/practica/${modId}`;
    navigate(target);
    onClose();
  };

  return (
    <Dialog.Root
      open={open}
      onOpenChange={(next) => {
        if (!next) onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Backdrop className="dialog-backdrop fixed inset-0 z-50 bg-[var(--bg-backdrop)] backdrop-blur-xs" />
        <Dialog.Viewport className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10dvh]">
          <Dialog.Popup className="dialog-popup w-full max-w-xl overflow-hidden rounded-[20px] border border-[var(--border-subtle)] bg-[var(--bg-surface)] shadow-[var(--shadow-elevated)] focus:outline-none">
            <Dialog.Title className="sr-only">Buscar tema, OA o módulo</Dialog.Title>
            <Command
              label="Buscar tema, OA o módulo"
              filter={(value, search) => {
                const nv = normalizeText(value);
                const ns = normalizeText(search);
                if (!ns) return 1;
                return nv.includes(ns) ? 1 : 0;
              }}
              className="flex max-h-[74dvh] flex-col"
            >
              <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 transition-colors focus-within:border-[var(--accent-cta)] focus-within:ring-2 focus-within:ring-inset focus-within:ring-[var(--accent-cta)]/30">
                <Search size={18} strokeWidth={1.75} className="shrink-0 text-[var(--text-muted)]" />
                <Command.Input
                  autoFocus
                  placeholder="¿Qué quieres estudiar? Ej: logaritmos, Pitágoras, OA 4"
                  className="h-13 w-full min-w-0 bg-transparent text-[16px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus-visible:outline-none"
                />
                <Dialog.Close
                  aria-label="Cerrar buscador"
                  className="pressable inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[var(--text-muted)] hover:bg-[var(--bg-surface-subtle)] hover:text-[var(--text-primary)] md:h-9 md:w-9"
                >
                  <X size={18} strokeWidth={1.75} />
                </Dialog.Close>
              </div>

              <Command.List className="sheet-scroll overflow-y-auto p-2">
                <Command.Empty className="px-3 py-8 text-center text-[14.5px] text-[var(--text-muted)]">
                  Sin resultados para esa búsqueda.
                </Command.Empty>

                {groups.paes.length > 0 && (
                  <Command.Group heading="PAES">
                    {groups.paes.map((mod) => (
                      <Command.Item
                        key={mod.id}
                        value={[
                          mod.title,
                          mod.subtitle,
                          mod.code,
                          mod.trackId,
                          trackLabel(mod.trackId),
                          ...mod.oas,
                          ...(mod.sectionTitles || []),
                        ].join(" ")}
                        onSelect={() => handleSelect(mod.id, mod.trackId, mod.status, mod.hasLesson)}
                        className="flex cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5 text-left"
                      >
                        <span className="shrink-0 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)]">
                          {trackLabel(mod.trackId)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-medium text-[var(--text-primary)]">
                            {mod.title}
                          </p>
                          <p className="truncate text-[12.5px] text-[var(--text-muted)]">
                            {formatModuleDisplayLabel(mod)}
                            {mod.status !== "published"
                              ? " · En preparación"
                              : mod.stats.questionCount > 0
                                ? ` · ${mod.stats.questionCount} ej.`
                                : ""}
                          </p>
                        </div>
                        <span className="shrink-0 text-[var(--text-muted)]">
                          {mod.status !== "published" ? null : mod.hasLesson ? (
                            <BookOpen size={15} strokeWidth={1.75} />
                          ) : (
                            <ClipboardList size={15} strokeWidth={1.75} />
                          )}
                        </span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}

                {groups.media.length > 0 && (
                  <Command.Group heading="Enseñanza Media">
                    {groups.media.map((mod) => (
                      <Command.Item
                        key={mod.id}
                        value={[
                          mod.title,
                          mod.subtitle,
                          mod.code,
                          mod.trackId,
                          trackLabel(mod.trackId),
                          ...mod.oas,
                          ...(mod.sectionTitles || []),
                        ].join(" ")}
                        onSelect={() => handleSelect(mod.id, mod.trackId, mod.status, mod.hasLesson)}
                        className="flex cursor-pointer items-center gap-3 rounded-[12px] px-3 py-2.5 text-left"
                      >
                        <span className="shrink-0 rounded-[var(--radius-tag)] border border-[var(--border-subtle)] bg-[var(--bg-surface-subtle)] px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-[var(--text-primary)]">
                          {trackLabel(mod.trackId)}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[14.5px] font-medium text-[var(--text-primary)]">
                            {mod.title}
                          </p>
                          <p className="truncate text-[12.5px] text-[var(--text-muted)]">
                            {formatModuleDisplayLabel(mod)}
                            {mod.status !== "published"
                              ? " · En preparación"
                              : mod.stats.questionCount > 0
                                ? ` · ${mod.stats.questionCount} ej.`
                                : ""}
                          </p>
                        </div>
                        <span className="shrink-0 text-[var(--text-muted)]">
                          {mod.status !== "published" ? null : mod.hasLesson ? (
                            <BookOpen size={15} strokeWidth={1.75} />
                          ) : (
                            <ClipboardList size={15} strokeWidth={1.75} />
                          )}
                        </span>
                      </Command.Item>
                    ))}
                  </Command.Group>
                )}
              </Command.List>
            </Command>
          </Dialog.Popup>
        </Dialog.Viewport>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
