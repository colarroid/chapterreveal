import { describe, expect, it } from "vitest";
import { KJV_SHAPE } from "./kjv-shape";
import { detectWithCarry, formatRef, type ParseContext } from "./parser";
import { chaptersNamed, shakyAfter, shakyFollowup, thatTextAgain, unsureFollowup } from "./unsure-followup";

// The lines as Hope Nation's transcript had them (2026-11-22).
function hear(lines: string[]) {
  let ctx: ParseContext = {};
  let named = null as ReturnType<typeof chaptersNamed>;
  const out: string[] = [];
  lines.forEach((line, i) => {
    const res = detectWithCarry(line, KJV_SHAPE, ctx, null);
    ctx = res.context;
    for (const d of res.detections.map((x) => unsureFollowup(x, named, i * 1000))) out.push(`${formatRef(d.ref)} ${d.confidence >= 0.85 ? "clear" : "card"}`);
    named = chaptersNamed(named, res.detections, i * 1000);
  });
  return out;
}

describe("a verse after chapters named in passing", () => {
  it("is a card when two chapters were named, not put up as the last one", () => {
    const heard = hear(["In Exodus, I think first chapter twenty seven and then", "chapter thirty also, the Bible talked about how", "comes on it. So verse sixteen reminds us that we are made holy"]);
    expect(heard.at(-1)).toBe("Exodus 30:16 card");
  });
  it("still goes up after one chapter named, as before", () => {
    expect(hear(["Turn with me to Romans chapter eight", "verse one says"]).at(-1)).toBe("Romans 8:1 clear");
  });
  it("still goes up once a verse has been named since", () => {
    expect(hear(["Exodus chapter twenty seven and chapter thirty", "Exodus thirty verse one", "verse six"]).at(-1)).toBe("Exodus 30:6 clear");
  });
});

describe("a verse asked for after its chapter", () => {
  const after = (lines: string[]) => {
    let ctx: ParseContext = {};
    let shaky: Parameters<typeof shakyAfter>[0] = null;
    let last = "";
    for (const line of lines) {
      const res = detectWithCarry(line, KJV_SHAPE, ctx, null);
      const dets = res.detections.map((d) => thatTextAgain(shakyFollowup(d, shaky, line), line, ctx.recent));
      shaky = shakyAfter(shaky, ctx, dets);
      ctx = res.context;
      for (const d of dets) last = `${formatRef(d.ref)} ${d.confidence >= 0.85 ? "clear" : "card"}`;
    }
    return last;
  };
  it("goes up: the chapter was named plainly (Hope Nation and New Heritage, 2026-12-31)", () => {
    expect(after(["Give me Isaiah sixty.", "Verses twenty one."])).toBe("Isaiah 60:21 clear");
    expect(after(["Can you give me Matthew chapter twenty eight?", "Verse eighteen?"])).toBe("Matthew 28:18 clear");
  });
  it("'that text again', with another text named since, is a card", () => {
    expect(after(["Exodus thirty three verse thirteen.", "Jeremiah thirty three verse three.", "Look at that text again. Let's see verse fifteen."])).toBe("Jeremiah 33:15 card");
    expect(after(["Exodus thirty three verse thirteen.", "Look at that text again. Let's see verse fifteen."])).toBe("Exodus 33:15 clear");
  });
});
