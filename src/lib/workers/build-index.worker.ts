// Builds the console's indexes (the Bibles' words, the song library's), and
// opens PowerPoint files, beside the page, on another thread: see build-away.ts, which sends the jobs.

import { VerseTextIndex } from "@/lib/scripture/verse-text";
import { WordOverlap } from "@/lib/scripture/word-overlap";
import { plainVerses } from "@/lib/scripture/word-search";
import { plainFont } from "@/lib/slides/font-file";
import { unzipPptx } from "@/lib/slides/pptx-zip";
import { packSongs, packedBuffers } from "@/lib/songs/matcher";
import type { BuildAnswer, BuildJob } from "./build-away";

const now = async () => {};

async function run(job: BuildJob): Promise<[unknown, Transferable[]]> {
  switch (job.kind) {
    case "verses": {
      // Nobody waits behind it here: in one go, no pauses.
      const bytes = (await VerseTextIndex.build({ books: job.books }, Infinity)).toBytes();
      return [bytes, [bytes]];
    }
    case "overlap":
      return [await WordOverlap.count(job.bibles, now), []];
    case "plain":
      // One long text, not 31,000 short ones: far quicker to hand over.
      return [plainVerses(job.books).join("\n"), []];
    case "songs": {
      const packed = packSongs(job.songs);
      return [packed, packedBuffers(packed)];
    }
    case "font":
      return [await plainFont(job.bytes), []];
    case "unzip": {
      const zip = unzipPptx(job.bytes);
      return [zip, [...new Set(Object.values(zip).map((d) => d.buffer as ArrayBuffer))]];
    }
  }
}

addEventListener("message", (e: MessageEvent<{ id: number; job: BuildJob }>) => {
  const answer = (a: BuildAnswer, move: Transferable[] = []) => (postMessage as (m: unknown, t: Transferable[]) => void)(a, move);
  const { id, job } = e.data;
  run(job).then(
    ([result, move]) => answer({ id, result }, move),
    () => answer({ id, failed: true }),
  );
});
