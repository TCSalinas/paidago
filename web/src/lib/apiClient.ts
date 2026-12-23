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

export function isApiConfigured(): boolean {
  return API_BASE.length > 0;
}

export function loadStoredTokens(): AuthTokens | null {
  try {
    const raw = localStorage.getItem(AUTH_TOKENS_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AuthTokens>;
    if (typeof parsed.accessToken === "string" && typeof parsed.refreshToken === "string") {
      return { accessToken: parsed.accessToken, refreshToken: parsed.refreshToken };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveStoredTokens(tokens: AuthTokens | null): void {
  try {
    if (!tokens) localStorage.removeItem(AUTH_TOKENS_KEY);
    else localStorage.setItem(AUTH_TOKENS_KEY, JSON.stringify(tokens));
  } catch {
    // ignore
  }
}

export interface ApiErrorBody {
  error?: { code?: string; message?: string };
}

export async function apiRequest<T>(
  path: string,
  options: RequestInit = {},
  tokens?: AuthTokens | null,
): Promise<T> {
  if (!API_BASE) {
    throw new Error("Servidor de cuentas no configurado en este entorno.");
  }
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }
  if (tokens?.accessToken) {
    headers.set("Authorization", `Bearer ${tokens.accessToken}`);
  }
  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
    signal: options.signal ?? AbortSignal.timeout(10000),
  });
  const text = await res.text();
  let data = {} as T & ApiErrorBody;
  if (text) {
    try {
      data = JSON.parse(text) as T & ApiErrorBody;
    } catch {
      throw new Error(`Respuesta inválida del servidor (HTTP ${res.status}).`);
    }
  }
  if (!res.ok) {
    throw new Error(data?.error?.message || `Error HTTP ${res.status}`);
  }
  return data;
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
}

export interface AuthConfigResponse {
  googleEnabled: boolean;
  turnstileSiteKey: string | null;
}
