import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import type {
  AxisId,
  BookmarkItem,
  Manifest,
  ManifestModule,
  QuizAttempt,
  StudyState,
  TrackId,
  UserProfile,
} from "../types/content";
import {
  ApiClientError,
  apiRequest,
  getAuthTokens,
  isAdminUser,
  isApiConfigured,
  loadStoredTokens,
  saveStoredTokens,
  subscribeAuthUpdates,
  type AuthResponse,
  type AuthTokens,
  type RemoteUserState,
} from "./apiClient";
import { clearContentCache, loadManifest } from "./contentLoader";
import {
  THEME_KEY,
  createEmptyState,
  loadLocalState,
  mergeRemoteIntoState,
  saveLocalState,
  serializeStateForSync,
  todayChile,
} from "./storage";

type Theme = "light" | "dark";

export interface RegisterOptions {
  preferredTrack?: string;
  courseLevel?: string;
  cohortCode?: string;
  turnstileToken?: string;
}

export interface UpdateProfileInput {
  displayName?: string;
  preferredTrack?: string;
  courseLevel?: string;
  cohortCode?: string | null;
}

interface AppContextValue {
  manifest: Manifest | null;
  manifestLoading: boolean;
  manifestError: string | null;
  refreshManifest: () => Promise<void>;
  state: StudyState;
  theme: Theme;
  toggleTheme: () => void;
  user: UserProfile | null;
  isAdmin: boolean;
  authLoading: boolean;
  apiConfigured: boolean;
  syncing: boolean;
  lastSyncAt: string | null;
  syncMessage: string | null;
  getModuleMeta: (id: string) => ManifestModule | undefined;
  markLessonCompleted: (mod: ManifestModule, completed: boolean) => void;
  recordAttempt: (attempt: QuizAttempt) => void;
  resolveError: (questionKey: string, resolved: boolean) => void;
  toggleBookmark: (item: BookmarkItem) => void;
  setLastVisited: (moduleId: string, route: string, label: string) => void;
  register: (
    email: string,
    password: string,
    displayName: string,
    optionsOrTurnstile?: RegisterOptions | string,
  ) => Promise<void>;
  login: (email: string, password: string, turnstileToken?: string) => Promise<void>;
  updateProfile: (patch: UpdateProfileInput) => Promise<UserProfile>;
  logout: () => Promise<void>;
  syncNow: () => Promise<boolean>;
  importJsonBackup: (raw: string) => void;
  resetLocalProgress: () => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DISABLED_ACCOUNT_MSG =
  "Tu cuenta fue desactivada. Consulta con tu profesor o administrador.";

export function AppProvider({ children }: { children: ReactNode }) {
  const [manifest, setManifest] = useState<Manifest | null>(null);
  const [manifestLoading, setManifestLoading] = useState(true);
  const [manifestError, setManifestError] = useState<string | null>(null);

  const [state, setState] = useState<StudyState>(() => loadLocalState());
  const [theme, setTheme] = useState<Theme>(() =>
    document.documentElement.dataset.theme === "dark" ? "dark" : "light",
  );

  const [tokens, setTokens] = useState<AuthTokens | null>(() => loadStoredTokens());
  const [user, setUser] = useState<UserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() =>
    Boolean(isApiConfigured() && loadStoredTokens()),
  );
  const [syncing, setSyncing] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(null);
  const [syncMessage, setSyncMessage] = useState<string | null>(null);

  const apiConfigured = isApiConfigured();
  const isAdmin = isAdminUser(user);

  const refreshManifest = useCallback(async () => {
    clearContentCache();
    try {
      const m = await loadManifest({ force: true });
      setManifest(m);
      setManifestError(null);
    } catch (err) {
      setManifestError(err instanceof Error ? err.message : "Error cargando el catálogo.");
    } finally {
      setManifestLoading(false);
    }
  }, []);

  // Cargar manifest inicial
  useEffect(() => {
    let active = true;
    loadManifest()
      .then((m) => {
        if (active) {
          setManifest(m);
          setManifestLoading(false);
        }
      })
      .catch((err) => {
        if (active) {
          setManifestError(err instanceof Error ? err.message : "Error cargando el catálogo.");
          setManifestLoading(false);
        }
      });
    return () => {
      active = false;
    };
  }, []);

  // Suscribirse a rotaciones automáticas de token o revocaciones (ej. 403 ACCOUNT_DISABLED)
  useEffect(() => {
    return subscribeAuthUpdates((nextTokens, nextUser, reasonCode) => {
      setTokens(nextTokens);
      if (!nextTokens) {
        setUser(null);
        if (reasonCode === "ACCOUNT_DISABLED") {
          setSyncMessage(DISABLED_ACCOUNT_MSG);
        }
      } else if (nextUser) {
        setUser(nextUser);
      }
    });
  }, []);

  // Persistir estado local en cada cambio
  useEffect(() => {
    saveLocalState(state);
  }, [state]);

  // Aplicar tema y actualizar theme-color del navegador móvil
  const toggleTheme = useCallback(() => {
    setTheme((prev) => {
      const next: Theme = prev === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      const metaColor = next === "dark" ? "#090A0D" : "#F4F5F7";
      document.querySelectorAll('meta[name="theme-color"]').forEach((m) => {
        m.setAttribute("content", metaColor);
      });
      try {
        localStorage.setItem(THEME_KEY, next);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Verificar sesión guardada al iniciar (apiRequest ya gestiona refresh en 401)
  useEffect(() => {
    if (!apiConfigured || !tokens) {
      setAuthLoading(false);
      return;
    }
    let cancelled = false;
    setAuthLoading(true);
    apiRequest<{ user: UserProfile }>("/api/auth/me", {}, tokens)
      .then((res) => {
        if (!cancelled) {
          setUser(res.user);
          const refreshed = getAuthTokens();
          if (refreshed) setTokens(refreshed);
        }
      })
      .catch((err) => {
        if (cancelled) return;
        const isDisabled =
          err instanceof ApiClientError &&
          (err.code === "ACCOUNT_DISABLED" || err.status === 403);
        const isUnauthorized =
          err instanceof ApiClientError && err.status === 401;
        if (isDisabled || isUnauthorized || !getAuthTokens()) {
          setTokens(null);
          saveStoredTokens(null);
          setUser(null);
          if (isDisabled) {
            setSyncMessage(DISABLED_ACCOUNT_MSG);
          }
        }
      })
      .finally(() => {
        if (!cancelled) setAuthLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [apiConfigured]); // eslint-disable-line react-hooks/exhaustive-deps

  const runSync = useCallback(
    async (activeTokens: AuthTokens, snapshot: StudyState): Promise<boolean> => {
      if (!apiConfigured) return false;
      setSyncing(true);
      setSyncMessage(null);
      try {
        const res = await apiRequest<{ ok: boolean; state: RemoteUserState }>(
          "/api/sync/import",
          {
            method: "POST",
            body: JSON.stringify(serializeStateForSync(snapshot)),
          },
          activeTokens,
        );
        setState((prev) => mergeRemoteIntoState(prev, res.state));
        setLastSyncAt(new Date().toISOString());
        setSyncMessage("Progreso sincronizado con tu cuenta.");
        const latest = getAuthTokens();
        if (latest) setTokens(latest);
        return true;
      } catch (err) {
        if (err instanceof ApiClientError && err.code === "ACCOUNT_DISABLED") {
          setTokens(null);
          saveStoredTokens(null);
          setUser(null);
          setSyncMessage(DISABLED_ACCOUNT_MSG);
          return false;
        }
        setSyncMessage(err instanceof Error ? err.message : "No se pudo sincronizar.");
        return false;
      } finally {
        setSyncing(false);
      }
    },
    [apiConfigured],
  );

  const syncNow = useCallback(async (): Promise<boolean> => {
    const activeTokens = getAuthTokens() ?? tokens;
    if (!activeTokens) return false;
    return runSync(activeTokens, state);
  }, [tokens, state, runSync]);

  const register = useCallback(
    async (
      email: string,
      password: string,
      displayName: string,
      optionsOrTurnstile?: RegisterOptions | string,
    ) => {
      const opts: RegisterOptions =
        typeof optionsOrTurnstile === "string"
          ? { turnstileToken: optionsOrTurnstile }
          : optionsOrTurnstile || {};
      const courseLevel = opts.courseLevel || opts.preferredTrack || "paes-m1";
      const preferredTrack = opts.preferredTrack || courseLevel;
      const cohortCode = opts.cohortCode?.trim() ? opts.cohortCode.trim() : undefined;

      const res = await apiRequest<AuthResponse>(
        "/api/auth/register",
        {
          method: "POST",
          body: JSON.stringify({
            email,
            password,
            displayName,
            preferredTrack,
            courseLevel,
            cohortCode,
            turnstileToken: opts.turnstileToken,
          }),
        },
        null,
      );
      const nextTokens = { accessToken: res.accessToken, refreshToken: res.refreshToken };
      setTokens(nextTokens);
      saveStoredTokens(nextTokens);
      setUser(res.user);
      await runSync(nextTokens, state);
    },
    [runSync, state],
  );

  const login = useCallback(
    async (email: string, password: string, turnstileToken?: string) => {
      try {
        const res = await apiRequest<AuthResponse>(
          "/api/auth/login",
          {
            method: "POST",
            body: JSON.stringify({ email, password, turnstileToken }),
          },
          null,
        );
        const nextTokens = { accessToken: res.accessToken, refreshToken: res.refreshToken };
        setTokens(nextTokens);
        saveStoredTokens(nextTokens);
        setUser(res.user);
        await runSync(nextTokens, state);
      } catch (err) {
        if (err instanceof ApiClientError && err.code === "ACCOUNT_DISABLED") {
          throw new Error(DISABLED_ACCOUNT_MSG);
        }
        throw err;
      }
    },
    [runSync, state],
  );

  const updateProfile = useCallback(
    async (patch: UpdateProfileInput): Promise<UserProfile> => {
      const activeTokens = getAuthTokens() ?? tokens;
      if (!activeTokens) throw new Error("Debes iniciar sesión.");
      const res = await apiRequest<{ user?: UserProfile } & Partial<UserProfile>>(
        "/api/auth/me",
        {
          method: "PATCH",
          body: JSON.stringify(patch),
        },
        activeTokens,
      );
      const updated = (res.user || (res as unknown as UserProfile)) as UserProfile;
      setUser((prev) => ({ ...(prev || updated), ...updated }));
      return updated;
    },
    [tokens],
  );

  const logout = useCallback(async () => {
    const activeTokens = getAuthTokens() ?? tokens;
    if (apiConfigured && activeTokens) {
      try {
        await apiRequest(
          "/api/auth/logout",
          {
            method: "POST",
            body: JSON.stringify({ refreshToken: activeTokens.refreshToken }),
          },
          activeTokens,
        );
      } catch {
        // ignore network error on logout
      }
    }
    setTokens(null);
    saveStoredTokens(null);
    setUser(null);
    setSyncMessage(null);
  }, [apiConfigured, tokens]);

  const touchActivity = (prev: StudyState): StudyState["activity"] => {
    const day = todayChile();
    const cur = prev.activity[day];
    return {
      ...prev.activity,
      [day]: {
        studyDate: day,
        actionsCount: (cur?.actionsCount ?? 0) + 1,
        minutesSpent: cur?.minutesSpent ?? 0,
      },
    };
  };

  const markLessonCompleted = useCallback(
    (mod: ManifestModule, completed: boolean) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const existing = prev.progress[mod.id];
        return {
          ...prev,
          progress: {
            ...prev.progress,
            [mod.id]: {
              moduleId: mod.id,
              trackId: mod.trackId,
              axisId: mod.axisId,
              lessonCompleted: completed,
              lessonCompletedAt: completed ? existing?.lessonCompletedAt || now : null,
              guideCompleted: existing?.guideCompleted ?? false,
              bestScorePct: existing?.bestScorePct ?? null,
              lastAccessedAt: now,
            },
          },
          activity: touchActivity(prev),
        };
      });
      const activeTokens = getAuthTokens() ?? tokens;
      if (apiConfigured && activeTokens && user) {
        apiRequest(
          `/api/progress/module/${encodeURIComponent(mod.id)}`,
          {
            method: "PUT",
            body: JSON.stringify({
              trackId: mod.trackId,
              axisId: mod.axisId,
              lessonCompleted: completed,
            }),
          },
          activeTokens,
        ).catch(() => {});
      }
    },
    [apiConfigured, tokens, user],
  );

  const recordAttempt = useCallback(
    (attempt: QuizAttempt) => {
      setState((prev) => {
        const existingProg = prev.progress[attempt.moduleId];
        const nextErrors = { ...prev.errors };
        for (const ans of attempt.answers) {
          if (!ans.isCorrect || ans.selfEval === "review") {
            const cur = nextErrors[ans.questionKey];
            nextErrors[ans.questionKey] = {
              questionKey: ans.questionKey,
              moduleId: attempt.moduleId,
              trackId: attempt.trackId,
              axisId: attempt.axisId,
              skill: ans.skill,
              lastWrongAnswer: ans.selected,
              wrongCount: (cur?.wrongCount ?? 0) + 1,
              resolved: false,
              lastSeenAt: attempt.completedAt,
            };
          } else if (
            attempt.mode === "error_review" &&
            ans.isCorrect &&
            nextErrors[ans.questionKey]
          ) {
            nextErrors[ans.questionKey] = {
              ...nextErrors[ans.questionKey],
              resolved: true,
              resolvedAt: attempt.completedAt,
            };
          }
        }
        return {
          ...prev,
          attempts: [attempt, ...prev.attempts].slice(0, 200),
          progress: {
            ...prev.progress,
            [attempt.moduleId]: {
              moduleId: attempt.moduleId,
              trackId: attempt.trackId as TrackId,
              axisId: attempt.axisId as AxisId,
              lessonCompleted: existingProg?.lessonCompleted ?? false,
              lessonCompletedAt: existingProg?.lessonCompletedAt ?? null,
              guideCompleted: true,
              bestScorePct:
                existingProg?.bestScorePct == null
                  ? attempt.scorePct
                  : Math.max(existingProg.bestScorePct, attempt.scorePct),
              lastAccessedAt: attempt.completedAt,
            },
          },
          errors: nextErrors,
          activity: touchActivity(prev),
        };
      });
      const activeTokens = getAuthTokens() ?? tokens;
      if (apiConfigured && activeTokens && user) {
        apiRequest(
          "/api/attempts",
          { method: "POST", body: JSON.stringify({ ...attempt, studyDate: todayChile() }) },
          activeTokens,
        ).catch(() => {});
      }
    },
    [apiConfigured, tokens, user],
  );

  const resolveError = useCallback(
    (questionKey: string, resolved: boolean) => {
      const now = new Date().toISOString();
      setState((prev) => {
        const cur = prev.errors[questionKey];
        if (!cur) return prev;
        return {
          ...prev,
          errors: {
            ...prev.errors,
            [questionKey]: {
              ...cur,
              resolved,
              resolvedAt: resolved ? now : null,
            },
          },
        };
      });
      const activeTokens = getAuthTokens() ?? tokens;
      if (apiConfigured && activeTokens && user) {
        apiRequest(
          "/api/errors/resolve",
          { method: "POST", body: JSON.stringify({ questionKey, resolved }) },
          activeTokens,
        ).catch(() => {});
      }
    },
    [apiConfigured, tokens, user],
  );

  const toggleBookmark = useCallback(
    (item: BookmarkItem) => {
      let removed = false;
      setState((prev) => {
        const next = { ...prev.bookmarks };
        if (next[item.itemKey]) {
          delete next[item.itemKey];
          removed = true;
        } else {
          next[item.itemKey] = { ...item, createdAt: new Date().toISOString() };
        }
        return { ...prev, bookmarks: next };
      });
      const activeTokens = getAuthTokens() ?? tokens;
      if (apiConfigured && activeTokens && user) {
        if (removed) {
          apiRequest(
            `/api/bookmarks/${encodeURIComponent(item.itemKey)}`,
            { method: "DELETE" },
            activeTokens,
          ).catch(() => {});
        } else {
          apiRequest(
            "/api/bookmarks",
            { method: "POST", body: JSON.stringify(item) },
            activeTokens,
          ).catch(() => {});
        }
      }
    },
    [apiConfigured, tokens, user],
  );

  const setLastVisited = useCallback((moduleId: string, route: string, label: string) => {
    setState((prev) => ({
      ...prev,
      lastVisited: { moduleId, route, label, at: new Date().toISOString() },
    }));
  }, []);

  const importJsonBackup = useCallback((raw: string) => {
    if (raw.length > 1_000_000) throw new Error("El archivo de copia es demasiado grande.");
    const parsed = JSON.parse(raw) as Partial<StudyState>;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Archivo JSON inválido.");
    }
    const safeLastVisited =
      parsed.lastVisited &&
      typeof parsed.lastVisited.route === "string" &&
      parsed.lastVisited.route.startsWith("/") &&
      !parsed.lastVisited.route.startsWith("//") &&
      !parsed.lastVisited.route.includes("\\") &&
      !/[\u0000-\u001f]/.test(parsed.lastVisited.route)
        ? parsed.lastVisited
        : null;
    setState((prev) => ({
      version: 1,
      progress:
        parsed.progress && typeof parsed.progress === "object" && !Array.isArray(parsed.progress)
          ? { ...prev.progress, ...parsed.progress }
          : prev.progress,
      attempts: Array.isArray(parsed.attempts)
        ? [...parsed.attempts, ...prev.attempts].slice(0, 200)
        : prev.attempts,
      errors:
        parsed.errors && typeof parsed.errors === "object" && !Array.isArray(parsed.errors)
          ? { ...prev.errors, ...parsed.errors }
          : prev.errors,
      bookmarks:
        parsed.bookmarks &&
        typeof parsed.bookmarks === "object" &&
        !Array.isArray(parsed.bookmarks)
          ? { ...prev.bookmarks, ...parsed.bookmarks }
          : prev.bookmarks,
      activity:
        parsed.activity && typeof parsed.activity === "object" && !Array.isArray(parsed.activity)
          ? { ...prev.activity, ...parsed.activity }
          : prev.activity,
      lastVisited: safeLastVisited ?? prev.lastVisited,
    }));
  }, []);

  const resetLocalProgress = useCallback(() => {
    setState(createEmptyState());
  }, []);

  const moduleMap = useMemo(() => {
    const map = new Map<string, ManifestModule>();
    for (const m of manifest?.modules || []) map.set(m.id, m);
    return map;
  }, [manifest]);

  const getModuleMeta = useCallback((id: string) => moduleMap.get(id), [moduleMap]);

  const value = useMemo<AppContextValue>(
    () => ({
      manifest,
      manifestLoading,
      manifestError,
      refreshManifest,
      state,
      theme,
      toggleTheme,
      user,
      isAdmin,
      authLoading,
      apiConfigured,
      syncing,
      lastSyncAt,
      syncMessage,
      getModuleMeta,
      markLessonCompleted,
      recordAttempt,
      resolveError,
      toggleBookmark,
      setLastVisited,
      register,
      login,
      updateProfile,
      logout,
      syncNow,
      importJsonBackup,
      resetLocalProgress,
    }),
    [
      manifest,
      manifestLoading,
      manifestError,
      refreshManifest,
      state,
      theme,
      toggleTheme,
      user,
      isAdmin,
      authLoading,
      apiConfigured,
      syncing,
      lastSyncAt,
      syncMessage,
      getModuleMeta,
      markLessonCompleted,
      recordAttempt,
      resolveError,
      toggleBookmark,
      setLastVisited,
      register,
      login,
      updateProfile,
      logout,
      syncNow,
      importJsonBackup,
      resetLocalProgress,
    ],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error("useApp debe usarse dentro de AppProvider");
  return ctx;
}
