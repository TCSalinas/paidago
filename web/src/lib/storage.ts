import type {
  ActivityDay,
  BookmarkItem,
  ErrorBankItem,
  ModuleProgress,
  QuizAttempt,
  StudyState,
} from "../types/content";

export const STORAGE_KEY = "paidago_state_v1";
export const AUTH_TOKENS_KEY = "paidago_auth_tokens_v1";
export const THEME_KEY = "paidago_theme";

export function todayChile(): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: "America/Santiago",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function createEmptyState(): StudyState {
  return {
    version: 1,
    progress: {},
    attempts: [],
    errors: {},
    bookmarks: {},
    activity: {},
    lastVisited: null,
  };
}

export function loadLocalState(): StudyState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createEmptyState();
    const parsed = JSON.parse(raw) as Partial<StudyState>;
    return {
      version: 1,
      progress: parsed.progress && typeof parsed.progress === "object" ? parsed.progress : {},
      attempts: Array.isArray(parsed.attempts) ? parsed.attempts : [],
      errors: parsed.errors && typeof parsed.errors === "object" ? parsed.errors : {},
      bookmarks: parsed.bookmarks && typeof parsed.bookmarks === "object" ? parsed.bookmarks : {},
      activity: parsed.activity && typeof parsed.activity === "object" ? parsed.activity : {},
      lastVisited: parsed.lastVisited ?? null,
    };
  } catch {
    return createEmptyState();
  }
}

export function saveLocalState(state: StudyState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Storage lleno o restringido — la app sigue operando en memoria
  }
}

export function computeStreak(activity: Record<string, ActivityDay>): number {
  const days = new Set(Object.keys(activity));
  if (days.size === 0) return 0;
  const cursor = new Date(`${todayChile()}T12:00:00Z`);
  let streak = 0;
  // Permite contar racha si estudió hoy o ayer
  const todayStr = cursor.toISOString().slice(0, 10);
  if (!days.has(todayStr)) {
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  while (days.has(cursor.toISOString().slice(0, 10))) {
    streak += 1;
    cursor.setUTCDate(cursor.getUTCDate() - 1);
  }
  return streak;
}

export function serializeStateForSync(state: StudyState) {
  return {
    progress: Object.values(state.progress).map((p) => ({
      moduleId: p.moduleId,
      trackId: p.trackId,
      axisId: p.axisId,
      lessonCompleted: p.lessonCompleted,
      lessonCompletedAt: p.lessonCompletedAt,
      guideCompleted: p.guideCompleted,
      bestScorePct: p.bestScorePct,
      lastAccessedAt: p.lastAccessedAt,
    })),
    attempts: state.attempts.slice(0, 200),
    errors: Object.values(state.errors).map((e) => ({
      questionKey: e.questionKey,
      moduleId: e.moduleId,
      trackId: e.trackId,
      axisId: e.axisId,
      skill: e.skill,
      lastWrongAnswer: e.lastWrongAnswer,
      wrongCount: e.wrongCount,
      resolved: e.resolved,
      lastSeenAt: e.lastSeenAt,
    })),
    bookmarks: Object.values(state.bookmarks).map((b) => ({
      itemKey: b.itemKey,
      itemType: b.itemType,
      moduleId: b.moduleId,
      label: b.label,
    })),
    activityDates: Object.values(state.activity).map((a) => ({
      studyDate: a.studyDate,
      actionsCount: a.actionsCount,
    })),
  };
}

export function mergeRemoteIntoState(
  local: StudyState,
  remote: {
    progress: ModuleProgress[];
    attempts: QuizAttempt[];
    errors: ErrorBankItem[];
    bookmarks: BookmarkItem[];
    activityDates: ActivityDay[];
  },
): StudyState {
  const progress: Record<string, ModuleProgress> = { ...local.progress };
  for (const p of remote.progress || []) {
    const prev = progress[p.moduleId];
    if (!prev) {
      progress[p.moduleId] = p;
    } else {
      progress[p.moduleId] = {
        ...prev,
        lessonCompleted: prev.lessonCompleted || p.lessonCompleted,
        lessonCompletedAt: prev.lessonCompletedAt || p.lessonCompletedAt,
        guideCompleted: prev.guideCompleted || p.guideCompleted,
        bestScorePct:
          prev.bestScorePct == null
            ? p.bestScorePct
            : p.bestScorePct == null
              ? prev.bestScorePct
              : Math.max(prev.bestScorePct, p.bestScorePct),
        lastAccessedAt: prev.lastAccessedAt > p.lastAccessedAt ? prev.lastAccessedAt : p.lastAccessedAt,
      };
    }
  }

  const attemptMap = new Map<string, QuizAttempt>();
  for (const a of [...(remote.attempts || []), ...local.attempts]) {
    attemptMap.set(a.id, a);
  }
  const attempts = Array.from(attemptMap.values()).sort((a, b) => (a.completedAt < b.completedAt ? 1 : -1));

  const errors: Record<string, ErrorBankItem> = { ...local.errors };
  for (const e of remote.errors || []) {
    const prev = errors[e.questionKey];
    if (!prev || e.lastSeenAt >= prev.lastSeenAt) {
      errors[e.questionKey] = e;
    }
  }

  const bookmarks: Record<string, BookmarkItem> = { ...local.bookmarks };
  for (const b of remote.bookmarks || []) {
    bookmarks[b.itemKey] = b;
  }

  const activity: Record<string, ActivityDay> = { ...local.activity };
  for (const a of remote.activityDates || []) {
    const prev = activity[a.studyDate];
    activity[a.studyDate] = {
      studyDate: a.studyDate,
      actionsCount: Math.max(prev?.actionsCount ?? 0, a.actionsCount),
      minutesSpent: Math.max(prev?.minutesSpent ?? 0, a.minutesSpent ?? 0),
    };
  }

  return {
    ...local,
    progress,
    attempts,
    errors,
    bookmarks,
    activity,
  };
}
