import { describe, expect, it } from "vitest";
import { PRAYER_HOLD_MS, PrayerWatch, prayerScore } from "./prayer";

/** Lines heard every 4 seconds from `start`; whether it's prayer just after the last. */
function after(lines: string[], start = 0, w = new PrayerWatch()) {
  lines.forEach((l, i) => w.hear(l, start + i * 4000));
  return { w, praying: w.praying(start + lines.length * 4000), at: start + lines.length * 4000 };
}

describe("PrayerWatch", () => {
  // City of Christ Arepo, 2026-12-09: a declaration, then the people led into thanksgiving, item by item.
  it("hears the people led into thanksgiving as prayer", () => {
    const { praying } = after([
      "I prophesy over your family this morning.",
      "Lift your hands and give thanks to God for bringing you here.",
      "Glorify him.",
      "First, thank him for your health.",
      "Number two, thank him for his mercy.",
    ]);
    expect(praying).toBe(true);
  });

  it("a sermon that mentions thanks once isn't prayer", () => {
    const { praying } = after([
      "Paul tells the church to give thanks in everything.",
      "That is not easy when the rent is due.",
      "But gratitude changes how we see the problem.",
      "So the first point is this: gratitude is a choice.",
    ]);
    expect(praying).toBe(false);
  });

  // The Habitat Church, 2026-11-27.
  it("hears a prayer", () => {
    const { praying } = after([
      "Help me not to be weary and planting good seeds. In the mighty name of Jesus.",
      "Help me, Lord Jesus. Help me not to be weary and planting good seeds.",
      "In the mighty name of Jesus. Help me not to be weary and planting good",
      "seeds. In the name of Jesus. For in Jesus mighty name we have prayed.",
    ]);
    expect(praying).toBe(true);
  });

  it("is over soon after it's closed (New Heritage, 2026-12-31)", () => {
    const { w, praying, at } = after([
      "Father we thank you. We bless your name, Lord Jesus.",
      "Father, in the name of Jesus, we declare favour over your people.",
      "In Jesus' name, we have prayed.",
    ]);
    expect(praying).toBe(true);
    expect(w.praying(at + 10_000)).toBe(false);
  });

  // New Heritage, 2026-11-29: "Your word tells us that the joy of the Lord is…" put Nehemiah 8:10 up mid-prayer.
  it("is in prayer when a verse is quoted in one", () => {
    const { praying } = after([
      "Father we thank you for this day. We bless your name.",
      "We decree that every spirit of heaviness be destroyed in the name of Jesus.",
      "we are asking oh God the earth what tells us that when the enemy shall come like a",
      "spirit behind depression. Your word tells us that the joy of the Lord is",
    ]);
    expect(praying).toBe(true);
  });

  it("a reading announced ends it: the passage goes on the screen", () => {
    const { w, at } = after([
      "Father Lord, I pray that you present to me opportunities to be a blessing to others.",
      "In the mighty name of Jesus. You present to me opportunities to bless others.",
      "For in Jesus' mighty name, we have prayed.",
    ]);
    expect(w.praying(at)).toBe(true);
    w.hear("I will be reading from the book of Proverbs chapter eleven verse twenty five.", at + 1000);
    expect(w.praying(at + 1000)).toBe(false);
  });

  it("'turn to your neighbour' isn't a reading: prayer goes on", () => {
    const { w, at } = after([
      "Father we thank you for this day. We bless your name.",
      "We decree that every spirit of heaviness be destroyed in the name of Jesus.",
      "In Jesus' name we have prayed. Amen.",
    ]);
    w.hear("Turn to your neighbour and say, it is well.", at + 1000);
    expect(w.praying(at + 1000)).toBe(true);
  });

  it("a verse named ends it too", () => {
    const { w, at } = after([
      "Father we thank you for this day. We bless your name.",
      "We decree that every spirit of heaviness be destroyed in the name of Jesus.",
      "In Jesus' name we have prayed. Amen.",
    ]);
    expect(w.praying(at)).toBe(true);
    w.named();
    expect(w.praying(at)).toBe(false);
  });

  it("a sermon that says 'amen' and 'in Jesus name' now and then isn't a prayer", () => {
    const { praying } = after([
      "Can somebody say amen? Amen.",
      "When we look at Abraham and his dealing with God, we discover he's the father of faith.",
      "So the Bible says God cannot lie. Praise the Lord.",
      "You will receive your miracle in Jesus name.",
      "Now turn to your neighbour and say, it's my time.",
    ]);
    expect(praying).toBe(false);
  });

  it("ends a while after the last line that sounded like it", () => {
    const { w, at } = after(["We thank you Father.", "In Jesus' mighty name we pray.", "Oh Lord, we bless you, in the name of Jesus. Amen."]);
    expect(w.praying(at)).toBe(true);
    expect(w.praying(at + PRAYER_HOLD_MS + 1)).toBe(false);
  });

  it("scores lines by how they sound", () => {
    expect(prayerScore("In the mighty name of Jesus we pray")).toBeGreaterThanOrEqual(4);
    expect(prayerScore("Thank you, Jesus")).toBe(1);
    expect(prayerScore("Turn to your neighbour")).toBe(0);
  });
});
