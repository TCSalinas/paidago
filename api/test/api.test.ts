import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { beforeEach, describe, expect, it } from "vitest";
import worker from "../src/index";
import type { Env } from "../src/types";

/** Adaptador mínimo de node:sqlite -> D1Database para tests de integración SQL reales. */
function createTestD1(sqlMigration: string): D1Database {
  const db = new DatabaseSync(":memory:");
  db.exec(sqlMigration);

  const makeStmt = (sql: string, bound: unknown[] = []): D1PreparedStatement => {
    const stmt = {
      bind: (...args: unknown[]) => makeStmt(sql, args),
      first: async <T = Record<string, unknown>>() => {
        const s = db.prepare(sql);
        const row = s.get(...(bound as never[]));
        return (row ?? null) as T | null;
      },
      all: async <T = Record<string, unknown>>() => {
        const s = db.prepare(sql);
        const rows = s.all(...(bound as never[]));
        return { results: rows as T[], success: true, meta: {} } as D1Result<T>;
      },
      run: async () => {
        const s = db.prepare(sql);
        const info = s.run(...(bound as never[]));
        return { success: true, meta: { changes: Number(info.changes) } } as D1Result;
      },
      raw: async () => [],
    };
    return stmt as unknown as D1PreparedStatement;
  };

  return {
    prepare: (sql: string) => makeStmt(sql),
    batch: async (stmts: D1PreparedStatement[]) => {
      const results = [];
      for (const st of stmts) {
        results.push(await st.run());
      }
      return results;
    },
    exec: async (sql: string) => {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
    dump: async () => new ArrayBuffer(0),
  } as unknown as D1Database;
}

const migrationSql = fs.readFileSync(
  path.resolve(__dirname, "../migrations/0001_init.sql"),
  "utf-8",
);

describe("Paidago API (Worker + SQLite D1)", () => {
  let env: Env;

  beforeEach(() => {
    env = {
      DB: createTestD1(migrationSql),
      ALLOWED_ORIGINS: "http://localhost:5173,https://usuario.github.io",
      APP_URL: "http://localhost:5173",
      JWT_SECRET: `${crypto.randomUUID()}-${crypto.randomUUID()}`,
    };
  });

  async function req(p: string, init?: RequestInit) {
    const r = new Request(`https://api.paidago.local${p}`, init);
    return worker.fetch(r, env);
  }

  it("health check responde 200 con headers de seguridad", async () => {
    const res = await req("/api/health");
    expect(res.status).toBe(200);
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Referrer-Policy")).toBe("strict-origin-when-cross-origin");
    expect(res.headers.get("Cross-Origin-Resource-Policy")).toBe("cross-origin");
    expect(res.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");
    const body = (await res.json()) as { ok: boolean };
    expect(body.ok).toBe(true);
  });

  it("permite prefijos R2 de 2° y 4° Medio y bloquea path traversal", async () => {
    const fetchedKeys: string[] = [];
    env.PDF_BUCKET = {
      get: async (key: string) => {
        fetchedKeys.push(key);
        return null;
      },
    } as unknown as R2Bucket;

    const r2m = await req("/api/pdfs/06_2do_Medio/Clases/01.pdf");
    expect(r2m.status).toBe(404);
    const r4m = await req("/api/pdfs/07_4to_Medio/Clases/01.pdf");
    expect(r4m.status).toBe(404);
    const badRaw = await req("/api/pdfs/06_2do_Medio/../../secret.pdf");
    expect(badRaw.status).toBe(404);
    const badBackslash = await req("/api/pdfs/06_2do_Medio/..%5csecret.pdf");
    expect(badBackslash.status).toBe(400);
    const badExt = await req("/api/pdfs/06_2do_Medio/Clases/01.txt");
    expect(badExt.status).toBe(400);
    expect(fetchedKeys).toEqual(["06_2do_Medio/Clases/01.pdf", "07_4to_Medio/Clases/01.pdf"]);
  });

  it("bloquea origen CORS no autorizado", async () => {
    const res = await req("/api/health", { headers: { Origin: "https://evil.example" } });
    expect(res.status).toBe(403);
  });

  it("registro, login, rechazo de password incorrecta y refresh rotatorio", async () => {
    const reg = await req("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json", Origin: "http://localhost:5173" },
      body: JSON.stringify({
        email: "estudiante@paidago.cl",
        password: "PasswordSegura123",
        displayName: "Camila Soto",
      }),
    });
    expect(reg.status).toBe(201);
    expect(reg.headers.get("Access-Control-Allow-Origin")).toBe("http://localhost:5173");
    const regData = (await reg.json()) as { accessToken: string; refreshToken: string };
    expect(regData.accessToken).toBeTruthy();

    const badLogin = await req("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "estudiante@paidago.cl", password: "incorrecta" }),
    });
    expect(badLogin.status).toBe(401);

    const refresh = await req("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    expect(refresh.status).toBe(200);
    const refreshData = (await refresh.json()) as { refreshToken: string };
    // El token antiguo ya fue revocado
    const replay = await req("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: regData.refreshToken }),
    });
    expect(replay.status).toBe(401);
    expect(refreshData.refreshToken).not.toBe(regData.refreshToken);
  });

  it("aísla datos entre usuarios (anti-IDOR) y migra progreso local de forma idempotente", async () => {
    const regA = (await (await req("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "a@paidago.cl", password: "Password1234", displayName: "Ana" }),
    })).json()) as { accessToken: string };

    const regB = (await (await req("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "b@paidago.cl", password: "Password1234", displayName: "Benja" }),
    })).json()) as { accessToken: string };

    const guestPayload = {
      progress: [
        { moduleId: "paes-m1-01", trackId: "paes-m1", axisId: "numeros", lessonCompleted: true, guideCompleted: true, bestScorePct: 80 },
      ],
      attempts: [
        {
          id: "att-guest-001",
          moduleId: "paes-m1-01",
          trackId: "paes-m1",
          axisId: "numeros",
          mode: "practice",
          totalQuestions: 2,
          correctCount: 1,
          scorePct: 50,
          durationSeconds: 120,
          answers: [
            { questionKey: "paes-m1-01:q1", selected: "A", correct: "A", skill: "Resolver problemas", isCorrect: true },
            { questionKey: "paes-m1-01:q2", selected: "B", correct: "C", skill: "Modelar", isCorrect: false },
          ],
          skillBreakdown: { "Resolver problemas": [1, 1], Modelar: [0, 1] },
        },
      ],
      errors: [
        { questionKey: "paes-m1-01:q2", moduleId: "paes-m1-01", trackId: "paes-m1", axisId: "numeros", skill: "Modelar", lastWrongAnswer: "B", wrongCount: 1, resolved: false },
      ],
      bookmarks: [
        { itemKey: "lesson:paes-m1-01", itemType: "lesson", moduleId: "paes-m1-01", label: "Enteros y Porcentajes" },
      ],
      activityDates: [{ studyDate: "2026-12-19", actionsCount: 2 }],
    };

    // Importar dos veces debe ser idempotente
    const imp1 = await req("/api/sync/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${regA.accessToken}` },
      body: JSON.stringify(guestPayload),
    });
    expect(imp1.status).toBe(200);
    const imp2 = await req("/api/sync/import", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${regA.accessToken}` },
      body: JSON.stringify(guestPayload),
    });
    expect(imp2.status).toBe(200);

    const stateA = (await (await req("/api/progress", {
      headers: { Authorization: `Bearer ${regA.accessToken}` },
    })).json()) as { progress: unknown[]; attempts: unknown[]; errors: unknown[]; bookmarks: unknown[] };
    expect(stateA.progress).toHaveLength(1);
    expect(stateA.attempts).toHaveLength(1);
    expect(stateA.errors).toHaveLength(1);
    expect(stateA.bookmarks).toHaveLength(1);

    // Usuario B NO ve nada de Usuario A
    const stateB = (await (await req("/api/progress", {
      headers: { Authorization: `Bearer ${regB.accessToken}` },
    })).json()) as { progress: unknown[]; attempts: unknown[]; errors: unknown[]; bookmarks: unknown[] };
    expect(stateB.progress).toHaveLength(0);
    expect(stateB.attempts).toHaveLength(0);
    expect(stateB.errors).toHaveLength(0);
    expect(stateB.bookmarks).toHaveLength(0);

    // Usuario B tampoco puede resolver un error de A
    await req("/api/errors/resolve", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${regB.accessToken}` },
      body: JSON.stringify({ questionKey: "paes-m1-01:q2", resolved: true }),
    });
    const errorsAAfter = (await (await req("/api/errors", {
      headers: { Authorization: `Bearer ${regA.accessToken}` },
    })).json()) as { errors: Array<{ resolved: number }> };
    expect(errorsAAfter.errors[0].resolved).toBe(0);
  });
});
