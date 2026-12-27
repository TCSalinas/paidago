import type {
  Manifest,
  ManifestModule,
  ModuleProgress,
  StudyState,
  TrackInfo,
} from "../types/content";

export interface ModuleNeighbors {
  track: TrackInfo | undefined;
  regularIndex: number; // 1-based among published regular modules, 0 if extra/simulacro
  regularTotal: number;
  seqIndex: number; // 1-based among full published track sequence
  seqTotal: number;
  prev: ManifestModule | null;
  next: ManifestModule | null;
}

export interface ModuleStepState {
  lessonDone: boolean;
  practiceDone: boolean;
  fullDone: boolean;
  nextRoute: string;
  nextActionLabel: string;
}

export interface TrackRecommendation {
  mod: ManifestModule;
  allCompleted: boolean;
}

/**
 * Etiqueta limpia orientada al estudiante (sin códigos internos como C01-02 ni códigos OA).
 */
export function formatModuleDisplayLabel(
  mod: Pick<ManifestModule, "kind" | "order" | "code">,
): string {
  if (mod.kind === "module") return `Clase ${mod.order}`;
  if (mod.kind === "simulacro") return "Simulacro";
  if (mod.kind === "extra") return "Repaso";
  return `Clase ${mod.order}`;
}

/**
 * Orden pedagógico natural de una ruta: primero módulos regulares publicados
 * ordenados por `order`, luego extras y simulacros publicados ordenados por `order`.
 */
export function getTrackSequence(manifest: Manifest, trackId: string): ManifestModule[] {
  const published = manifest.modules.filter(
    (m) => m.trackId === trackId && m.status === "published",
  );
  const regular = published
    .filter((m) => m.kind === "module")
    .sort((a, b) => a.order - b.order);
  const specials = published
    .filter((m) => m.kind !== "module")
    .sort((a, b) => a.order - b.order);
  return [...regular, ...specials];
}

export function getModuleNeighbors(
  manifest: Manifest | null,
  moduleId: string,
): ModuleNeighbors {
  if (!manifest) {
    return {
      track: undefined,
      regularIndex: 0,
      regularTotal: 0,
      seqIndex: 0,
      seqTotal: 0,
      prev: null,
      next: null,
    };
  }
  const mod = manifest.modules.find((m) => m.id === moduleId);
  if (!mod) {
    return {
      track: undefined,
      regularIndex: 0,
      regularTotal: 0,
      seqIndex: 0,
      seqTotal: 0,
      prev: null,
      next: null,
    };
  }
  const track = manifest.tracks.find((t) => t.id === mod.trackId);
  const seq = getTrackSequence(manifest, mod.trackId);
  const regular = seq.filter((m) => m.kind === "module");
  const idx = seq.findIndex((m) => m.id === moduleId);
  const regIdx = regular.findIndex((m) => m.id === moduleId);

  return {
    track,
    regularIndex: regIdx >= 0 ? regIdx + 1 : 0,
    regularTotal: regular.length,
    seqIndex: idx >= 0 ? idx + 1 : 0,
    seqTotal: seq.length,
    prev: idx > 0 ? seq[idx - 1] : null,
    next: idx >= 0 && idx < seq.length - 1 ? seq[idx + 1] : null,
  };
}

export function getModuleStepState(
  mod: ManifestModule,
  prog?: ModuleProgress,
): ModuleStepState {
  const lessonDone = mod.hasLesson ? Boolean(prog?.lessonCompleted) : true;
  const practiceDone = mod.hasPractice ? Boolean(prog?.guideCompleted) : true;
  const fullDone = lessonDone && practiceDone;

  let nextRoute = mod.hasLesson ? `/clase/${mod.id}` : `/practica/${mod.id}`;
  let nextActionLabel =
    mod.kind === "simulacro"
      ? "Iniciar simulacro"
      : mod.hasLesson
        ? "Leer teoría"
        : "Practicar";

  if (mod.hasLesson && !lessonDone) {
    nextRoute = `/clase/${mod.id}`;
    nextActionLabel = "Leer teoría";
  } else if (mod.hasPractice && !practiceDone) {
    nextRoute = `/practica/${mod.id}`;
    nextActionLabel =
      mod.kind === "simulacro" ? "Iniciar simulacro" : "Resolver ejercicios";
  } else if (fullDone) {
    nextRoute = mod.hasLesson ? `/clase/${mod.id}` : `/practica/${mod.id}`;
    nextActionLabel = "Repasar";
  }

  return { lessonDone, practiceDone, fullDone, nextRoute, nextActionLabel };
}

export function getNextRecommendedModule(
  manifest: Manifest,
  trackId: string,
  progress: StudyState["progress"],
): TrackRecommendation | null {
  const seq = getTrackSequence(manifest, trackId);
  if (seq.length === 0) return null;
  const pending = seq.find((m) => !getModuleStepState(m, progress[m.id]).fullDone);
  if (pending) return { mod: pending, allCompleted: false };
  return { mod: seq[0], allCompleted: true };
}

const TRACK_DESCRIPTION_FALLBACKS: Partial<Record<TrackInfo["id"], string>> = {
  "2m": "MA2M OA 01 al 12 · Reales, cuadrática, trigonometría y probabilidad.",
  "4m": "FG-MATE-4M-OAC-01 al 04 · Finanzas, incerteza, funciones y rectas.",
};

export function getCleanTrackDescription(track: TrackInfo): string {
  const raw = track.description || "";
  if (/enlazado|pr[oó]ximamente/i.test(raw)) {
    return TRACK_DESCRIPTION_FALLBACKS[track.id] || raw.replace(/\s*·?\s*enlazado[^.]*\.?/i, ".").trim();
  }
  return raw;
}
