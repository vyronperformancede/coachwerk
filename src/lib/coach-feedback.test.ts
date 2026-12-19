import { describe, expect, it, vi } from "vitest";
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));
const { pulseStats } = await import("@/server/coach-feedback");

describe("Zufriedenheits-Puls", () => {
  it("zählt Antworten, Durchschnitt und Gruppen", () => {
    expect(pulseStats([{ score: 10 }, { score: 9 }, { score: 7 }, { score: 4 }, { score: null }])).toEqual({ avg: 7.5, answers: 4, asked: 5, promoters: 2, passives: 1, detractors: 1 });
    expect(pulseStats([])).toMatchObject({ avg: null, answers: 0 });
  });
});
