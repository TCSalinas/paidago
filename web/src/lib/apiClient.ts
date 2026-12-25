import type {
  ActivityDay,
  BookmarkItem,
  ErrorBankItem,
  ModuleProgress,
  QuizAttempt,
  UserProfile,
} from "../types/content";
import { AUTH_TOKENS_KEY } from "./storage";

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
}

export const API_BASE = (import.meta.env.VITE_API_URL || "").trim().replace(/\/+$/, "");

export function isStaticOnly(): boolean {
  return String(import.meta.env.VITE_STATIC_ONLY || "").trim().toLowerCase() === "true";
}

/**
 * Paidago soporta tanto API externa (`VITE_API_URL`) como Worker unificado same-origin (`/api/*`).
 * Solo se desactiva si `VITE_STATIC_ONLY === "true"`.
 */
export function isApiConfigured(): boolean {
  return !isStaticOnly();
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith("/") ? path : `/${path}`;
  return `${API_BASE}${normalizedPath}`;
}

export function isAdminUser(user: Pick<UserProfile, "role"> | null | undefined): boolean {
  return user?.role === "admin" || user?.role === "teacher";
}

export function loadStoredTokens(): AuthTokens | null {
  try {
    const raw = localStorage.getItem(AUTH_TOKENS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthTokens>;
    if (
      typeof parsed.accessToken === "string" &&
      parsed.accessToken.length > 0 &&
      typeof parsed.refreshToken === "string" &&
      parsed.refreshToken.length > 0
    ) {
      return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function getAuthTokens(): AuthTokens | null {
  return loadStoredTokens();
}

type AuthSyncListener = (
  tokens: AuthTokens | null,
  user?: UserProfile | null,
  reasonCode?: string,
) => void;

const authListeners = new Set<AuthSyncListener>();

export function subscribeAuthUpdates(listener: AuthSyncListener): () => void {
  authListeners.add(listener);
  return () => {
    authListeners.delete(listener);
  };
}

function notifyAuthListeners(
  tokens: AuthTokens | null,
  user?: UserProfile | null,
  reasonCode?: string,
): void {
  for (const fn of authListeners) {
    try {
      fn(tokens, user, reasonCode);
    } catch {
      // ignore listener errors
    }
  }
}

export function saveStoredTokens(tokens: AuthTokens | null): void {
  try {
    if (!tokens) localStorage.removeItem(AUTH_TOKENS_KEY);
    else localStorage.setItem(AUTH_TOKENS_KEY, JSON.stringify(tokens));
  } catch {
    // ignore storage failures
  }
}

export interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

export class ApiClientError extends Error {
  readonly status: number;
  readonly code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
  }
}

const NO_REFRESH_PATHS = new Set([
  "/api/auth/login",
  "/api/auth/register",
  "/api/auth/refresh",
  "/api/auth/logout",
]);

let sharedRefreshPromise: Promise<AuthResponse | null> | null = null;

async function performSingleFetch<T>(
  path: string,
  options: RequestInit,
  accessToken?: string | null,
): Promise<{ ok: boolean; status: number; data: T & ApiErrorBody }> {
  const headers = new Headers(options.headers);
  if (options.body && typeof options.body === "string" && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (accessToken) {
    headers.set("Authorization", `Bearer ${accessToken}`);
  }

  const res = await fetch(resolveApiUrl(path), {
    ...options,
    headers,
    signal: options.signal ?? AbortSignal.timeout(20000),
  });

  const text = await res.text();
  let data = {} as T & ApiErrorBody;
  if (text) {
    try {
      data = JSON.parse(text) as T & ApiErrorBody;
    } catch {
      throw new ApiClientError(
        `Respuesta inválida del servidor (HTTP ${res.status}).`,
        res.status,
        "INVALID_SERVER_RESPONSE",
      );
    }
  }
  return { ok: res.ok, status: res.status, data };
}

async function refreshTokensShared(refreshToken: string): Promise<AuthResponse | null> {
  if (sharedRefreshPromise) return sharedRefreshPromise;

  sharedRefreshPromise = (async () => {
    try {
      const { ok, status, data } = await performSingleFetch<AuthResponse>(
        "/api/auth/refresh",
        {
          method: "POST",
          body: JSON.stringify({ refreshToken }),
        },
        null,
      );
      if (!ok || !data.accessToken || !data.refreshToken) {
        if (status === 401 || status === 403) {
          saveStoredTokens(null);
          notifyAuthListeners(null, null, data?.error?.code);
        }
        return null;
      }
      const nextTokens: AuthTokens = {
        accessToken: data.accessToken,
        refreshToken: data.refreshToken,
      };
      saveStoredTokens(nextTokens);
      notifyAuthListeners(nextTokens, data.user);
      return data;
    } catch {
      return null;
    } finally {
      sharedRefreshPromise = null;
    }
  })();

  return sharedRefreshPromise;
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  tokens?: AuthTokens | null,
): Promise<T> {
  if (!isApiConfigured()) {
    throw new ApiClientError(
      "Servidor de cuentas deshabilitado en modo estático.",
      503,
      "STATIC_ONLY",
    );
  }

  const cleanPath = path.split("?")[0];
  const effectiveTokens = tokens !== undefined ? tokens : getAuthTokens();

  let result = await performSingleFetch<T>(path, options, effectiveTokens?.accessToken);

  // Refresh automático una sola vez en 401 con promesa compartida para evitar carreras
  if (
    result.status === 401 &&
    !NO_REFRESH_PATHS.has(cleanPath) &&
    effectiveTokens?.refreshToken
  ) {
    // Si otro request ya rotó los tokens en paralelo, usar el accessToken más reciente o refrescar
    const latestStored = getAuthTokens();
    let retryAccessToken: string | null = null;

    if (
      latestStored &&
      latestStored.accessToken &&
      latestStored.accessToken !== effectiveTokens.accessToken
    ) {
      retryAccessToken = latestStored.accessToken;
    } else {
      const refreshed = await refreshTokensShared(
        latestStored?.refreshToken || effectiveTokens.refreshToken,
      );
      retryAccessToken = refreshed?.accessToken ?? null;
    }

    if (retryAccessToken) {
      result = await performSingleFetch<T>(path, options, retryAccessToken);
    }
  }

  if (!result.ok) {
    const code = result.data?.error?.code;
    const message = result.data?.error?.message || `Error HTTP ${result.status}`;
    if (result.status === 403 && code === "ACCOUNT_DISABLED") {
      saveStoredTokens(null);
      notifyAuthListeners(null, null, "ACCOUNT_DISABLED");
    }
    throw new ApiClientError(message, result.status, code);
  }

  return result.data;
}

/**
 * Helper para pruebas: reinicia la promesa compartida si fuera necesario.
 */
export function resetApiClientStateForTests(): void {
  sharedRefreshPromise = null;
}

export interface RemoteUserState {
  progress: ModuleProgress[];
  attempts: QuizAttempt[];
  errors: ErrorBankItem[];
  bookmarks: BookmarkItem[];
  activityDates: ActivityDay[];
}

export interface AuthResponse {
  user: UserProfile;
  accessToken: string;
  refreshToken: string;
  expiresIn?: number;
}

export interface AuthConfigResponse {
  googleEnabled: boolean;
  turnstileSiteKey: string | null;
  geminiEnabled?: boolean;
}
