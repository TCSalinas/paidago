import { describe, expect, it } from "vitest";
import { computeStreak, createEmptyState, mergeRemoteIntoState, todayChile } from "./storage";

describe("Paidago offline storage helpers", () => {
  it("calcula racha diaria consecutiva incluyendo hoy", () => {
    const today = todayChile();
    const d = new Date(`${today}T12:00:00Z`);
    const yest = new Date(d);
    yest.setUTCDate(yest.getUTCDate() - 1);
    const prev = new Date(d);
    prev.setUTCDate(prev.getUTCDate() - 2);
    const activity = {
      [today]: { studyDate: today, actionsCount: 2 },
      [yest.toISOString().slice(0, 10)]: { studyDate: yest.toISOString().slice(0, 10), actionsCount: 1 },
      [prev.toISOString().slice(0, 10)]: { studyDate: prev.toISOString().slice(0, 10), actionsCount: 3 },
    };
    expect(computeStreak(activity)).toBe(3);
  });

  it("fusiona progreso remoto conservando el mayor puntaje y completitud", () => {
    const local = createEmptyState();
    local.progress["paes-m1-01"] = {
      moduleId: "paes-m1-01",
      trackId: "paes-m1",
      axisId: "numeros",
      lessonCompleted: true,
      lessonCompletedAt: "2026-12-18T10:00:00Z",
      guideCompleted: false,
      bestScorePct: 65,
      lastAccessedAt: "2026-12-18T10:00:00Z",
    };

    const merged = mergeRemoteIntoState(local, {
      progress: [
        {
          moduleId: "paes-m1-01",
          trackId: "paes-m1",
          axisId: "numeros",
          lessonCompleted: false,
          lessonCompletedAt: null,
          guideCompleted: true,
          bestScorePct: 90,
          lastAccessedAt: "2026-12-19T10:00:00Z",
        },
      ],
      attempts: [],
      errors: [],
      bookmarks: [],
      activityDates: [],
    });

    expect(merged.progress["paes-m1-01"].lessonCompleted).toBe(true);
    expect(merged.progress["paes-m1-01"].guideCompleted).toBe(true);
    expect(merged.progress["paes-m1-01"].bestScorePct).toBe(90);
  });
});
