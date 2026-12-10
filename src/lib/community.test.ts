import { describe, expect, it } from "vitest";
import { summarizeReactions } from "./community";

describe("summarizeReactions", () => {
  it("zählt je Beitrag und markiert eigene Reaktionen", () => {
    const s = summarizeReactions([
      { post_id: "p1", user_id: "a", kind: "like" },
      { post_id: "p1", user_id: "b", kind: "like" },
      { post_id: "p1", user_id: "a", kind: "fire" },
      { post_id: "p2", user_id: "b", kind: "clap" },
      { post_id: "p2", user_id: "b", kind: "unbekannt" },
    ], "a");
    expect(s.get("p1")?.like).toEqual({ count: 2, mine: true });
    expect(s.get("p1")?.fire).toEqual({ count: 1, mine: true });
    expect(s.get("p2")?.clap).toEqual({ count: 1, mine: false });
    expect(s.get("p2")?.like.count).toBe(0);
  });
});
