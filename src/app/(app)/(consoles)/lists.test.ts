import { describe, expect, it } from "vitest";
import { newestFirst } from "./lists";

describe("newestFirst", () => {
  it("lists the songs added last first, then A to Z", () => {
    const songs = [
      { id: "1", title: "Amazing Grace", author: "", firstLine: "", addedAt: "2026-10-01T10:00:00Z" },
      { id: "2", title: "Way Maker", author: "", firstLine: "", addedAt: "2026-12-14T09:00:00Z" },
      { id: "3", title: "Kaabo", author: "", firstLine: "", addedAt: "2026-11-29T15:26:29Z" },
      { id: "4", title: "Blessed Assurance", author: "", firstLine: "", addedAt: "2026-10-01T10:00:00Z" },
      { id: "5", title: "Zion", author: "", firstLine: "" },
    ];
    expect([...songs].sort(newestFirst).map((s) => s.title)).toEqual(["Way Maker", "Kaabo", "Amazing Grace", "Blessed Assurance", "Zion"]);
  });
});
