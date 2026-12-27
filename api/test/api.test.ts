import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import type { Env, Manifest, ModuleDetail } from "../src/types";

/** Adaptador de node:sqlite -> D1Database para tests de integración SQL reales. */
function createTestD1(sqlMigrations: string[]): { d1: D1Database; rawDb: DatabaseSync } {
  const db = new DatabaseSync(":memory:");
  for (const sql of sqlMigrations) {
    db.exec(sql);
  }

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

  const d1 = {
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

  return { d1, rawDb: db };
}

function createMockAssets(): Fetcher {
  const baseManifest: Manifest = {
    version: "1.0.0",
    brand: "Paidago",
    axes: [
      { id: "numeros", name: "Números", shortName: "Números", order: 1 },
      { id: "algebra_funciones", name: "Álgebra y Funciones", shortName: "Álgebra y Func.", order: 2 },
    ],
    tracks: [
      {
        id: "paes-m1",
        category: "paes",
        name: "PAES M1",
        fullName: "PAES Matemática 1",
        shortLabel: "M1",
        description: "Prueba obligatoria",
        order: 1,
      },
    ],
    modules: [
      {
        id: "paes-m1-01",
        trackId: "paes-m1",
        axisId: "numeros",
        unitNumber: null,
        order: 1,
        code: "C01–02",
        title: "Enteros y Porcentajes (Base)",
        subtitle: "Subtítulo base",
        oas: ["MA1M OA 01"],
        kind: "module",
        estimatedMinutes: 35,
        status: "published",
        hasLesson: true,
        hasPractice: true,
        relatedModules: [],
        pdfPaths: {},
        sectionTitles: ["Clase 1"],
        stats: {
          lessonSections: 1,
          questionCount: 1,
          hasDataSufficiency: false,
          hasOpenEnded: false,
          figureCount: 0,
        },
      },
    ],
    summary: {
      publishedModules: 1,
      comingSoonModules: 0,
      totalQuestions: 1,
      totalFigures: 0,
      uniqueFigures: 0,
      processedTexFiles: 1,
    },
  };

  const baseModule: ModuleDetail = {
    id: "paes-m1-01",
    trackId: "paes-m1",
    axisId: "numeros",
    unitNumber: null,
    order: 1,
    code: "C01–02",
    title: "Enteros y Porcentajes (Base)",
    subtitle: "Subtítulo base",
    oas: ["MA1M OA 01"],
    kind: "module",
    estimatedMinutes: 35,
    status: "published",
    relatedModules: [],
    pdfPaths: {},
    stats: {
      lessonSections: 1,
      questionCount: 1,
      hasDataSufficiency: false,
      hasOpenEnded: false,
      figureCount: 0,
    },
    lesson: {
      sty: "paes_estilo",
      kicker: "M1 Base",
      title: "Enteros y Porcentajes (Base)",
      subtitle: "Subtítulo base",
      introBlocks: [],
      sections: [
        {
          id: "clase-1",
          title: "Clase 1",
          blocks: [{ type: "paragraph", content: [{ type: "text", value: "Contenido base." }] }],
        },
      ],
    },
    practice: {
      sty: "paes_estilo",
      kicker: "Ejercicios Base",
      title: "Práctica Base",
      subtitle: "1 pregunta base",
      introBlocks: [],
      questions: [
        {
          number: 1,
          section: "Base",
          rawMeta: "Propuesto",
          questionType: "multiple_choice",
          promptBlocks: [{ type: "paragraph", content: [{ type: "text", value: "¿Cuánto es 2+2?" }] }],
          options: [
            { key: "A", content: [{ type: "text", value: "3" }] },
            { key: "B", content: [{ type: "text", value: "4" }] },
          ],
          correctAnswer: "B",
          solutionSummary: [{ type: "text", value: "B" }],
          skill: "Resolver problemas",
          skillDetail: "Resolver problemas",
          source: "Base",
          solutionBlocks: [],
        },
      ],
    },
  };

  return {
    fetch: async (input: RequestInfo | URL) => {
      const urlStr = typeof input === "string" ? input : input instanceof URL ? input.toString() : input.url;
      const pathname = new URL(urlStr).pathname;
      if (pathname === "/content/manifest.json") {
        return new Response(JSON.stringify(baseManifest), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (pathname === "/content/modules/paes-m1-01.json") {
        return new Response(JSON.stringify(baseModule), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      if (pathname === "/admin/alumnos" || pathname === "/") {
        return new Response("<!doctype html><html><body>SPA</body></html>", {
          status: 200,
          headers: { "Content-Type": "text/html" },
        });
      }
      return new Response("Not Found", { status: 404 });
    },
  } as unknown as Fetcher;
}

const migration0001 = fs.readFileSync(
  path.resolve(__dirname, "../migrations/0001_init.sql"),
  "utf-8",
);
const migration0002 = fs.readFileSync(
  path.resolve(__dirname, "../migrations/0002_admin_cms_exercise_bank.sql"),
  "utf-8",
);

describe("Paidago API (Worker unificado + D1 + Admin CMS + Exercise Bank)", () => {
  let env: Env;
  let rawDb: DatabaseSync;

  beforeEach(() => {
    const created = createTestD1([migration0001, migration0002]);
    rawDb = created.rawDb;
    env = {
      DB: created.d1,
      ASSETS: createMockAssets(),
      ALLOWED_ORIGINS: "http://localhost:5173,https://usuario.github.io",
      APP_URL: "http://localhost:8787",
      ADMIN_EMAILS: "tomas9276@gmail.com",
      INGEST_API_KEY: "ingest-secret-key-for-tests-1234567890",
      JWT_SECRET: `${crypto.randomUUID()}-${crypto.randomUUID()}`,
    };
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  async function req(p: string, init?: RequestInit, baseUrl = "https://paidago.example") {
    const r = new Request(`${baseUrl}${p}`, init);
    return worker.fetch(r, env);
  }

  async function registerUser(email: string, displayName: string, extra?: Record<string, unknown>) {
    const res = await req("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        email,
        password: "PasswordSegura123",
        displayName,
        ...extra,
      }),
    });
    const data = (await res.json()) as {
      user: {
        id: string;
        email: string;
        role: string;
        courseLevel: string;
        cohortCode: string | null;
        isActive: boolean;
      };
      accessToken: string;
      refreshToken: string;
      error?: { code: string; message: string };
    };
    return { status: res.status, data, res };
  }

  it("aplica migración 0002 sobre datos preexistentes de 0001 sin romper FKs", () => {
    const legacyDb = new DatabaseSync(":memory:");
    legacyDb.exec(migration0001);
    legacyDb.exec(`
      INSERT INTO users (id, email, display_name, password_hash, role, preferred_track)
      VALUES ('u-legacy', 'legacy@paidago.cl', 'Legacy Student', 'hash', 'student', '2m');
      INSERT INTO progress_modules (user_id, module_id, track_id, axis_id, lesson_completed)
      VALUES ('u-legacy', '2m-u1-reales', '2m', 'numeros', 1);
    `);
    legacyDb.exec(migration0002);

    const fkErrors = legacyDb.prepare("PRAGMA foreign_key_check").all();
    expect(fkErrors).toHaveLength(0);

    const migrated = legacyDb
      .prepare("SELECT id, role, course_level, is_active, admin_notes FROM users WHERE id = 'u-legacy'")
      .get() as Record<string, unknown>;
    expect(migrated.role).toBe("student");
    expect(migrated.course_level).toBe("2m");
    expect(migrated.is_active).toBe(1);
    expect(migrated.admin_notes).toBe("");
  });

  it("health check, headers de seguridad, delegation a ASSETS y same-origin CORS", async () => {
    const res = await req("/api/health", {
      headers: { Origin: "https://paidago.example" },
    });
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://paidago.example");
    expect(res.headers.get("Access-Control-Allow-Methods")).toContain("PATCH");
    expect(res.headers.get("Access-Control-Allow-Headers")).toContain("X-Ingest-Key");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(res.headers.get("X-Frame-Options")).toBe("DENY");
    expect(res.headers.get("Content-Security-Policy")).toContain("frame-ancestors 'none'");

    const evilRes = await req("/api/health", { headers: { Origin: "https://evil.example" } });
    expect(evilRes.status).toBe(403);

    const spaRes = await req("/admin/alumnos");
    expect(spaRes.status).toBe(200);
    expect(await spaRes.text()).toContain("SPA");

    const cfgRes = await req("/api/auth/config");
    const cfg = (await cfgRes.json()) as { googleEnabled: boolean; geminiEnabled: boolean; turnstileSiteKey: string | null };
    expect(cfg.geminiEnabled).toBe(false);
    expect(cfg.googleEnabled).toBe(false);
    expect(cfg.turnstileSiteKey).toBeNull();
  });

  it("permite prefijos R2 de 2° y 4° Medio y bloquea path traversal", async () => {
    const fetchedKeys: string[] = [];
    env.PDF_BUCKET = {
      get: async (key: string) => {
        fetchedKeys.push(key);
        return null;
      },
    } as unknown as R2Bucket;

    expect((await req("/api/pdfs/06_2do_Medio/Clases/01.pdf")).status).toBe(404);
    expect((await req("/api/pdfs/07_4to_Medio/Clases/01.pdf")).status).toBe(404);
    expect((await req("/api/pdfs/06_2do_Medio/..%5csecret.pdf")).status).toBe(400);
    expect((await req("/api/pdfs/06_2do_Medio/Clases/01.txt")).status).toBe(400);
    expect(fetchedKeys).toEqual(["06_2do_Medio/Clases/01.pdf", "07_4to_Medio/Clases/01.pdf"]);
  });

  it("asigna admin solo a ADMIN_EMAILS, bloquea escalación de privilegio, y rechaza cuentas desactivadas", async () => {
    const adminReg = await registerUser("TOMAS9276@GMAIL.COM", "Tomás Admin", { role: "student" });
    expect(adminReg.status).toBe(201);
    expect(adminReg.data.user.role).toBe("admin");

    const stuReg = await registerUser("alumno@paidago.cl", "Camila Soto", {
      role: "admin",
      courseLevel: "3m",
      preferredTrack: "paes-m1",
    });
    expect(stuReg.status).toBe(201);
    expect(stuReg.data.user.role).toBe("student");
    expect(stuReg.data.user.courseLevel).toBe("3m");

    const meBefore = (await (await req("/api/auth/me", {
      headers: { Authorization: `Bearer ${stuReg.data.accessToken}` },
    })).json()) as { user: { courseLevel: string; lastLoginAt: string | null; isActive: boolean } };
    expect(meBefore.user.courseLevel).toBe("3m");
    expect(meBefore.user.isActive).toBe(true);
    expect(meBefore.user.lastLoginAt).toBeTruthy();

    // Update profile
    const patchMe = await req("/api/auth/me", {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${stuReg.data.accessToken}`,
      },
      body: JSON.stringify({ displayName: "Camila S.", courseLevel: "4m" }),
    });
    expect(patchMe.status).toBe(200);
    const patchedBody = (await patchMe.json()) as { user: { displayName: string; courseLevel: string } };
    expect(patchedBody.user.displayName).toBe("Camila S.");
    expect(patchedBody.user.courseLevel).toBe("4m");

    // Disable student directly in DB -> login and refresh must return 403 ACCOUNT_DISABLED
    rawDb.prepare("UPDATE users SET is_active = 0 WHERE id = ?").run(stuReg.data.user.id);
    const disLogin = await req("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "alumno@paidago.cl", password: "PasswordSegura123" }),
    });
    expect(disLogin.status).toBe(403);
    expect(((await disLogin.json()) as { error: { code: string } }).error.code).toBe("ACCOUNT_DISABLED");

    const disRefresh = await req("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: stuReg.data.refreshToken }),
    });
    expect(disRefresh.status).toBe(403);
    expect(((await disRefresh.json()) as { error: { code: string } }).error.code).toBe("ACCOUNT_DISABLED");
  });

  it("bloquea rutas /api/admin/* para alumnos (403) y permite CRUD cohortes, alumnos y reset-password", async () => {
    const admin = await registerUser("tomas9276@gmail.com", "Admin");
    const student = await registerUser("st@paidago.cl", "Matías");

    expect((await req("/api/admin/overview")).status).toBe(401);
    expect((await req("/api/admin/overview", {
      headers: { Authorization: `Bearer ${student.data.accessToken}` },
    })).status).toBe(403);

    const adminHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${admin.data.accessToken}`,
    };

    // Create cohort
    const badCohortReg = await registerUser("fail@paidago.cl", "Fail", { cohortCode: "NO-EXISTE" });
    expect(badCohortReg.status).toBe(400);

    const createCohort = await req("/api/admin/cohorts", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ code: "PAES-2027A", name: "Generación 2027 A", trackId: "paes-m1" }),
    });
    expect(createCohort.status).toBe(201);
    const cohort = ((await createCohort.json()) as { cohort: { id: string; code: string } }).cohort;

    const cohortStudent = await registerUser("c1@paidago.cl", "Sofía", { cohortCode: "paes-2027a" });
    expect(cohortStudent.status).toBe(201);
    expect(cohortStudent.data.user.cohortCode).toBe("PAES-2027A");

    // Record progress & attempt for student
    await req("/api/progress/module/paes-m1-01", {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cohortStudent.data.accessToken}`,
      },
      body: JSON.stringify({ trackId: "paes-m1", axisId: "numeros", lessonCompleted: true, bestScorePct: 90 }),
    });
    await req("/api/attempts", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${cohortStudent.data.accessToken}`,
      },
      body: JSON.stringify({
        moduleId: "paes-m1-01",
        trackId: "paes-m1",
        axisId: "numeros",
        mode: "practice",
        totalQuestions: 2,
        correctCount: 1,
        scorePct: 50,
        durationSeconds: 180,
        answers: [
          { questionKey: "m1:q1", selected: "A", correct: "A", skill: "Resolver problemas", isCorrect: true },
          { questionKey: "m1:q2", selected: "C", correct: "B", skill: "Modelar", isCorrect: false },
        ],
        skillBreakdown: { "Resolver problemas": [1, 1], Modelar: [0, 1] },
      }),
    });

    // Admin overview
    const ov = (await (await req("/api/admin/overview", { headers: adminHeaders })).json()) as {
      students: { total: number; active: number };
      cohorts: { active: number };
      attemptsLast7Days: number;
    };
    expect(ov.students.total).toBe(2);
    expect(ov.cohorts.active).toBe(1);
    expect(ov.attemptsLast7Days).toBe(1);

    // List all students excludes admin accounts
    const allStuList = (await (await req("/api/admin/students", {
      headers: adminHeaders,
    })).json()) as {
      students: Array<{ id: string; email: string; role?: string }>;
    };
    expect(allStuList.students).toHaveLength(2);
    expect(allStuList.students.some((s) => s.email === "tomas9276@gmail.com")).toBe(false);

    // List students filtered by cohort
    const stuList = (await (await req("/api/admin/students?cohort=PAES-2027A", {
      headers: adminHeaders,
    })).json()) as {
      students: Array<{ id: string; metrics: { completedLessons: number; attemptCount: number; openErrors: number } }>;
    };
    expect(stuList.students).toHaveLength(1);
    expect(stuList.students[0].metrics.completedLessons).toBe(1);
    expect(stuList.students[0].metrics.attemptCount).toBe(1);
    expect(stuList.students[0].metrics.openErrors).toBe(1);

    // Student detail & admin notes
    const patchStu = await req(`/api/admin/students/${cohortStudent.data.user.id}`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ adminNotes: "Reforzar fracciones semiperiódicas." }),
    });
    expect(patchStu.status).toBe(200);

    const detail = (await (await req(`/api/admin/students/${cohortStudent.data.user.id}`, {
      headers: adminHeaders,
    })).json()) as { student: { adminNotes: string }; state: { attempts: unknown[] } };
    expect(detail.student.adminNotes).toBe("Reforzar fracciones semiperiódicas.");
    expect(detail.state.attempts).toHaveLength(1);

    // Reset password invalidates prior refresh token
    const reset = await req(`/api/admin/students/${cohortStudent.data.user.id}/reset-password`, {
      method: "POST",
      headers: adminHeaders,
    });
    expect(reset.status).toBe(200);
    const { temporaryPassword } = (await reset.json()) as { ok: boolean; temporaryPassword: string };
    expect(temporaryPassword.length).toBeGreaterThanOrEqual(8);

    const oldRefresh = await req("/api/auth/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ refreshToken: cohortStudent.data.refreshToken }),
    });
    expect(oldRefresh.status).toBe(401);

    const newLogin = await req("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "c1@paidago.cl", password: temporaryPassword }),
    });
    expect(newLogin.status).toBe(200);

    // Update cohort code cascades to user, delete unlinks user
    await req(`/api/admin/cohorts/${cohort.id}`, {
      method: "PATCH",
      headers: adminHeaders,
      body: JSON.stringify({ code: "PAES-2027B" }),
    });
    const afterRename = (await (await req(`/api/admin/students/${cohortStudent.data.user.id}`, {
      headers: adminHeaders,
    })).json()) as { student: { cohortCode: string | null } };
    expect(afterRename.student.cohortCode).toBe("PAES-2027B");

    await req(`/api/admin/cohorts/${cohort.id}`, { method: "DELETE", headers: adminHeaders });
    const afterDelete = (await (await req(`/api/admin/students/${cohortStudent.data.user.id}`, {
      headers: adminHeaders,
    })).json()) as { student: { cohortCode: string | null } };
    expect(afterDelete.student.cohortCode).toBeNull();
  });

  it("CMS de clases: override, custom draft, revisiones, restore y /api/content dinámico", async () => {
    const admin = await registerUser("tomas9276@gmail.com", "Admin");
    const adminHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${admin.data.accessToken}`,
    };

    // Override base module
    const put1 = await req("/api/admin/lessons/paes-m1-01", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        title: "Enteros y Porcentajes (Editado v1)",
        changeNote: "Actualiza título",
      }),
    });
    expect(put1.status).toBe(200);
    const put1Data = (await put1.json()) as { version: number; revisions: Array<{ id: string }> };
    expect(put1Data.version).toBe(1);
    const rev1Id = put1Data.revisions[0].id;

    // Second edit
    const put2 = await req("/api/admin/lessons/paes-m1-01", {
      method: "PUT",
      headers: adminHeaders,
      body: JSON.stringify({
        title: "Enteros y Porcentajes (Editado v2)",
        changeNote: "Segunda edición",
      }),
    });
    expect(((await put2.json()) as { version: number }).version).toBe(2);

    // Public manifest sees v2
    const pubManifest = (await (await req("/api/content/manifest")).json()) as Manifest;
    expect(pubManifest.modules[0].title).toBe("Enteros y Porcentajes (Editado v2)");

    // Restore to rev1
    const restoredRev = await req("/api/admin/lessons/paes-m1-01/restore", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ revisionId: rev1Id }),
    });
    expect(restoredRev.status).toBe(200);
    expect(((await restoredRev.json()) as { module: ModuleDetail }).module.title).toBe(
      "Enteros y Porcentajes (Editado v1)",
    );

    // Create custom draft lesson
    const customRes = await req("/api/admin/lessons", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        id: "paes-m1-custom-01",
        trackId: "paes-m1",
        axisId: "numeros",
        order: 99,
        code: "EXT-01",
        title: "Taller Especial Borrador",
        status: "draft",
        lesson: {
          sty: "paes_estilo",
          kicker: "Taller",
          title: "Taller Especial Borrador",
          subtitle: "En revisión",
          introBlocks: [],
          sections: [
            { id: "s1", title: "Introducción", blocks: [{ type: "paragraph", content: [{ type: "text", value: "Hola" }] }] },
          ],
        },
      }),
    });
    expect(customRes.status).toBe(201);

    // Hidden from public manifest & module endpoint
    const pubAfterCustom = (await (await req("/api/content/manifest")).json()) as Manifest;
    expect(pubAfterCustom.modules.some((m) => m.id === "paes-m1-custom-01")).toBe(false);
    expect((await req("/api/content/modules/paes-m1-custom-01")).status).toBe(404);

    // Visible to Admin with ?includeDrafts=1
    const adminManifest = (await (await req("/api/content/manifest?includeDrafts=1", {
      headers: { Authorization: `Bearer ${admin.data.accessToken}` },
    })).json()) as Manifest;
    expect(adminManifest.modules.some((m) => m.id === "paes-m1-custom-01")).toBe(true);
    expect((await req("/api/content/modules/paes-m1-custom-01?includeDrafts=1", {
      headers: { Authorization: `Bearer ${admin.data.accessToken}` },
    })).status).toBe(200);

    // Restore base module to original .tex
    const restoreBase = await req("/api/admin/lessons/paes-m1-01/restore", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ toBase: true }),
    });
    expect(restoreBase.status).toBe(200);
    const pubRestored = (await (await req("/api/content/modules/paes-m1-01")).json()) as ModuleDetail;
    expect(pubRestored.title).toBe("Enteros y Porcentajes (Base)");

    // Delete custom removes it; delete base marks hidden
    const delCustom = await req("/api/admin/lessons/paes-m1-custom-01", { method: "DELETE", headers: adminHeaders });
    expect(((await delCustom.json()) as { deleted: boolean }).deleted).toBe(true);

    const delBase = await req("/api/admin/lessons/paes-m1-01", { method: "DELETE", headers: adminHeaders });
    expect(((await delBase.json()) as { hidden: boolean }).hidden).toBe(true);
    expect((await req("/api/content/modules/paes-m1-01")).status).toBe(404);
  });

  it("banco de ejercicios: CRUD, X-Ingest-Key timing-safe, ingesta JSON/LaTeX/Markdown, similares locales y Gemini draft", async () => {
    const admin = await registerUser("tomas9276@gmail.com", "Admin");
    const adminHeaders = {
      "Content-Type": "application/json",
      Authorization: `Bearer ${admin.data.accessToken}`,
    };

    // Wrong X-Ingest-Key returns 401
    const badKey = await req("/api/admin/exercises", {
      headers: { "X-Ingest-Key": "wrong-key" },
    });
    expect(badKey.status).toBe(401);

    // X-Ingest-Key is NOT accepted on non-whitelisted admin routes
    expect((await req("/api/admin/students", {
      headers: { "X-Ingest-Key": env.INGEST_API_KEY! },
    })).status).toBe(401);

    // Create published exercise via X-Ingest-Key
    const exCreate = await req("/api/admin/exercises", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Ingest-Key": env.INGEST_API_KEY!,
      },
      body: JSON.stringify({
        id: "ex-m1-pct-01",
        moduleId: "paes-m1-01",
        trackId: "paes-m1",
        axisId: "numeros",
        oaCodes: ["MA1M OA 01"],
        skill: "Resolver problemas",
        difficulty: "media",
        questionNumber: 1,
        promptLatex: "Una polera cuesta $\\$20.000$ y baja un $25\\%$. ¿Cuánto pagas?",
        options: [
          { key: "A", latex: "$\\$15.000$" },
          { key: "B", latex: "$\\$16.000$" },
          { key: "C", latex: "$\\$17.500$" },
          { key: "D", latex: "$\\$5.000$" },
        ],
        correctAnswer: "A",
        solutionSummaryLatex: "Multiplicas $20.000 \\cdot 0{,}75 = 15.000$.",
        status: "published",
        sourceOrigin: "agent_verified",
        verifiedByPython: true,
      }),
    });
    expect(exCreate.status).toBe(201);

    // Published exercise in exercise_bank overrides module practice questions dynamically
    const dynamicMod = (await (await req("/api/content/modules/paes-m1-01")).json()) as ModuleDetail;
    expect(dynamicMod.stats.questionCount).toBe(1);
    expect(dynamicMod.practice?.questions[0].correctAnswer).toBe("A");
    expect(dynamicMod.practice?.questions[0].source).toBe("Banco Paidago");

    // Ingest LaTeX batch (multiple choice + data sufficiency)
    const latexBatch = `
      \\seccion{Parte I: Porcentajes}
      \\pregunta{2}{Propuesto | Porcentajes}
      Si un precio aumenta un $20\\%$ y luego baja un $20\\%$, ¿qué ocurre?
      \\begin{opcionescols}[2]
        \\item Queda igual
        \\item Baja un $4\\%$
        \\item Sube un $4\\%$
        \\item Baja un $2\\%$
      \\end{opcionescols}

      \\pregunta{3}{Suficiencia | Porcentajes}
      Se puede determinar el precio original de un libro si:
      (1) Tiene un $10\\%$ de descuento.
      (2) Se pagó $\\$9.000$ con el descuento.
      \\opcionesSuficiencia

      \\begin{solucion}{2}{B}
      \\metadatosol{Argumentar}{Propuesto}
      $1{,}2 \\cdot 0{,}8 = 0{,}96$, disminuye un $4\\%$.
      \\end{solucion}
      \\begin{solucion}{3}{C}
      \\metadatosol{Resolver problemas}{Propuesto}
      Se necesitan ambas juntas: $0{,}9P = 9.000$.
      \\end{solucion}
    `;

    const ingLatex = await req("/api/admin/exercises/ingest", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Ingest-Key": env.INGEST_API_KEY!,
      },
      body: JSON.stringify({
        title: "Lote LaTeX M1",
        inputFormat: "latex",
        content: latexBatch,
        defaults: { trackId: "paes-m1", axisId: "numeros", oaCodes: ["MA1M OA 01"], status: "draft" },
      }),
    });
    expect(ingLatex.status).toBe(201);
    const ingLatexData = (await ingLatex.json()) as {
      itemsCreated: number;
      created: Array<{ questionType: string; correctAnswer: string; options: unknown[]; status: string }>;
    };
    expect(ingLatexData.itemsCreated).toBe(2);
    expect(ingLatexData.created[0].correctAnswer).toBe("B");
    expect(ingLatexData.created[1].questionType).toBe("data_sufficiency");
    expect(ingLatexData.created[1].options).toHaveLength(5);
    expect(ingLatexData.created[1].correctAnswer).toBe("C");

    // Ingest Markdown/Text batch
    const mdBatch = `
### Pregunta 1
¿Cuál es el $15\\%$ de $200$?
A) 20
B) 30
C) 40
D) 15
Respuesta: B
Solución: $10\\%$ es $20$ y $5\\%$ es $10$, sumando $30$.
Habilidad: Resolver problemas
OA: MA1M OA 01
    `;
    const ingMd = await req("/api/admin/exercises/ingest", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ inputFormat: "markdown", content: mdBatch }),
    });
    expect(ingMd.status).toBe(201);
    expect(((await ingMd.json()) as { itemsCreated: number }).itemsCreated).toBe(1);

    // Ingest JSON batch
    const ingJson = await req("/api/admin/exercises/ingest", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({
        inputFormat: "json",
        content: JSON.stringify({
          exercises: [
            {
              trackId: "paes-m2",
              axisId: "geometria",
              oaCodes: ["FG-MATE-4M-OAC-04"],
              promptLatex: "Halla la ecuación de la recta con pendiente $2$ que pasa por $(0,3)$.",
              options: [
                { key: "A", latex: "$y = 2x + 3$" },
                { key: "B", latex: "$y = 3x + 2$" },
              ],
              correctAnswer: "A",
              solutionLatex: "$y = mx + n = 2x + 3$.",
            },
          ],
        }),
      }),
    });
    expect(ingJson.status).toBe(201);

    // PDF without GEMINI_API_KEY returns 400 GEMINI_REQUIRED
    const pdfRes = await req("/api/admin/exercises/ingest", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ inputFormat: "pdf", content: "", fileBase64: "AAAA" }),
    });
    expect(pdfRes.status).toBe(400);
    expect(((await pdfRes.json()) as { error: { code: string } }).error.code).toBe("GEMINI_REQUIRED");

    // Ingestions log lists 3 batches
    const batchesRes = (await (await req("/api/admin/ingestions", { headers: adminHeaders })).json()) as {
      ingestions: unknown[];
    };
    expect(batchesRes.ingestions).toHaveLength(3);

    // Local similarity ranks MA1M OA 01 percentage exercises above geometry exercise
    const simRes = (await (await req("/api/admin/exercises/ex-m1-pct-01/similar?limit=5", {
      headers: adminHeaders,
    })).json()) as { matches: Array<{ id: string; axisId: string; score: number }> };
    expect(simRes.matches.length).toBeGreaterThanOrEqual(2);
    expect(simRes.matches[0].axisId).toBe("numeros");

    // Local similarity also accepts valid timing-safe X-Ingest-Key and rejects invalid key
    const simBadKey = await req("/api/admin/exercises/ex-m1-pct-01/similar?limit=5", {
      headers: { "X-Ingest-Key": "wrong-key" },
    });
    expect(simBadKey.status).toBe(401);
    const simKeyRes = await req("/api/admin/exercises/ex-m1-pct-01/similar?limit=5", {
      headers: { "X-Ingest-Key": env.INGEST_API_KEY! },
    });
    expect(simKeyRes.status).toBe(200);
    const simKeyData = (await simKeyRes.json()) as { matches: Array<{ id: string; axisId: string }> };
    expect(simKeyData.matches.length).toBe(simRes.matches.length);
    expect(simKeyData.matches[0].id).toBe(simRes.matches[0].id);

    // generate-similar without GEMINI_API_KEY -> local_fallback (200)
    const fallbackRes = await req("/api/admin/exercises/ex-m1-pct-01/generate-similar", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ count: 2 }),
    });
    expect(fallbackRes.status).toBe(200);
    const fbData = (await fallbackRes.json()) as {
      mode: string;
      generated: unknown[];
      localMatches: unknown[];
      agentPrompt: string;
      notice: string;
    };
    expect(fbData.mode).toBe("local_fallback");
    expect(fbData.generated).toHaveLength(0);
    expect(fbData.localMatches.length).toBeGreaterThanOrEqual(2);
    expect(fbData.agentPrompt).toContain("exercise_bank_cli.py");

    // generate-similar WITH GEMINI_API_KEY (mock fetch) -> always saved as draft & ai_isomorphic
    env.GEMINI_API_KEY = "test-gemini-mock-key-not-real";
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [
            {
              content: {
                parts: [
                  {
                    text: JSON.stringify({
                      exercises: [
                        {
                          promptLatex: "Una mochila cuesta $\\$30.000$ y tiene $20\\%$ de descuento. ¿Cuánto pagas?",
                          options: [
                            { key: "A", latex: "$\\$24.000$" },
                            { key: "B", latex: "$\\$25.000$" },
                            { key: "C", latex: "$\\$6.000$" },
                            { key: "D", latex: "$\\$28.000$" },
                          ],
                          correctAnswer: "A",
                          solutionLatex: "$30.000 \\cdot 0{,}8 = 24.000$.",
                          skill: "Resolver problemas",
                          difficulty: "media",
                          oaCodes: ["MA1M OA 01"],
                          distractorErrors: { B: "Resta fija", C: "Calcula solo descuento" },
                          tags: ["porcentajes"],
                        },
                      ],
                    }),
                  },
                ],
              },
            },
          ],
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      ),
    );

    const gemRes = await req("/api/admin/exercises/ex-m1-pct-01/generate-similar", {
      method: "POST",
      headers: adminHeaders,
      body: JSON.stringify({ count: 1, difficulty: "media" }),
    });
    expect(gemRes.status).toBe(200);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const gemData = (await gemRes.json()) as {
      mode: string;
      generated: Array<{ id: string; status: string; sourceOrigin: string; parentExerciseId: string }>;
    };
    expect(gemData.mode).toBe("gemini");
    expect(gemData.generated).toHaveLength(1);
    expect(gemData.generated[0].status).toBe("draft");
    expect(gemData.generated[0].sourceOrigin).toBe("ai_isomorphic");
    expect(gemData.generated[0].parentExerciseId).toBe("ex-m1-pct-01");

    // X-Ingest-Key CANNOT delete
    expect((await req(`/api/admin/exercises/${gemData.generated[0].id}`, {
      method: "DELETE",
      headers: { "X-Ingest-Key": env.INGEST_API_KEY! },
    })).status).toBe(401);

    // Admin CAN update & delete
    const putEx = await req(`/api/admin/exercises/${gemData.generated[0].id}`, {
      method: "PUT",
      headers: {
        "Content-Type": "application/json",
        "X-Ingest-Key": env.INGEST_API_KEY!,
      },
      body: JSON.stringify({ status: "published", verifiedByPython: true }),
    });
    expect(putEx.status).toBe(200);
    const delEx = await req(`/api/admin/exercises/${gemData.generated[0].id}`, {
      method: "DELETE",
      headers: adminHeaders,
    });
    expect(delEx.status).toBe(200);
  });

  it("aísla datos entre usuarios (anti-IDOR) y migra progreso local de forma idempotente", async () => {
    const regA = (await registerUser("a@paidago.cl", "Ana")).data;
    const regB = (await registerUser("b@paidago.cl", "Benja")).data;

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

    const stateB = (await (await req("/api/progress", {
      headers: { Authorization: `Bearer ${regB.accessToken}` },
    })).json()) as { progress: unknown[]; attempts: unknown[]; errors: unknown[]; bookmarks: unknown[] };
    expect(stateB.progress).toHaveLength(0);
    expect(stateB.attempts).toHaveLength(0);
    expect(stateB.errors).toHaveLength(0);
    expect(stateB.bookmarks).toHaveLength(0);
  });
});
