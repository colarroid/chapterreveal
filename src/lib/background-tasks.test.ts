import { describe, expect, it } from "vitest";
import { backgroundTasks, Cancelled, showingTasks, startTask, stopIfCancelled } from "./background-tasks";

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

  it("Cancel stops the work (its signal) and takes it off the pill; it can't come back as done", () => {
    const task = startTask("slides", "Importing a presentation", "/slides", true);
    expect(backgroundTasks.get().find((t) => t.id === task.id)?.stoppable).toBe(true);
    backgroundTasks.cancel(task.id);
    expect(task.signal.aborted).toBe(true);
    expect(() => stopIfCancelled(task.signal)).toThrow(Cancelled);
    task.done("12 slides imported.");
    expect(backgroundTasks.get().some((t) => t.id === task.id)).toBe(false);
  });

  it("one that can't be stopped offers no Cancel; finishing it doesn't stop it", () => {
    const task = startTask("design", "Uploading a background");
    expect(backgroundTasks.get().find((t) => t.id === task.id)?.stoppable).toBe(false);
    task.done("Background uploaded.");
    expect(task.signal.aborted).toBe(false);
  });
});
