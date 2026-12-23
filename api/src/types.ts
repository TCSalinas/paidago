export interface Env {
  DB: D1Database;
  ALLOWED_ORIGINS: string;
  APP_URL: string;
  JWT_SECRET?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  TURNSTILE_SITE_KEY?: string;
  TURNSTILE_SECRET_KEY?: string;
  PDF_BUCKET?: R2Bucket;
}

export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: "student" | "teacher";
  preferredTrack: string;
}

export interface JwtPayload {
  sub: string;
  email: string;
  name: string;
  role: "student" | "teacher";
  exp: number;
  iat: number;
}
