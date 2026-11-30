import { describe, expect, it } from "vitest";
import { backgroundTasks, showingTasks, startTask } from "./background-tasks";

describe("work carrying on out of sight", () => {
  it("moves on, then says how it ended; the pill leaves it alone while its own progress is in view", () => {
    const t = startTask("slides", "Importing a presentation", "/slides");
    t.progress(0.4, "Importing Sunday.pptx");
    expect(backgroundTasks.get().find((x) => x.id === t.id)).toMatchObject({ state: "running", progress: 0.4, label: "Importing Sunday.pptx", open: "/slides" });
    const unshow = showingTasks("slides", true);
    expect(backgroundTasks.inView("slides")).toBe(true);
    unshow();
    expect(backgroundTasks.inView("slides")).toBe(false);
    t.done("12 slides imported.");
    expect(backgroundTasks.get().find((x) => x.id === t.id)).toMatchObject({ state: "done", note: "12 slides imported." });
    backgroundTasks.dismiss(t.id);
    expect(backgroundTasks.get().some((x) => x.id === t.id)).toBe(false);
  });

  it("a new task clears the finished ones; a failure says why", () => {
    const a = startTask("design", "Uploading a background");
    a.done("Background uploaded.");
    const b = startTask("design", "Uploading a background");
    expect(backgroundTasks.get().some((x) => x.id === a.id)).toBe(false);
    b.failed("Upload failed: That video is over 80 MB.");
    expect(backgroundTasks.get().find((x) => x.id === b.id)?.state).toBe("failed");
  });
});
