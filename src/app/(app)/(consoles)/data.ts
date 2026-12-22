import "server-only";
import { after } from "next/server";
import { SITE_URL } from "@/lib/brand";
import { cloudinaryConfig, destroy } from "@/lib/cloudinary";
import { cleanDisplay, type DisplaySettings } from "@/lib/display/theme";
import { cleanTakeDown, type TakeDown } from "@/lib/live/take-down";
import { findTranslation, type TranslationInfo } from "@/lib/scripture/translations";
import { getStarredTranslations, getTranslations } from "@/lib/scripture/translations-server";
import { supabaseServer, type Membership } from "@/lib/supabase/server";
import { querySlides, querySongs, type SlidesList, type SongsList } from "./lists";

// What each console needs, loaded once when the consoles open (the three of
// them stay mounted after that; see workspace.tsx). Each is its own promise,
// so a console shows as soon as its own data is in.

/** Shared by all three consoles. */
export interface ConsoleBase {
  churchId: string;
  churchName: string;
  userId: string;
  screenToken: string;
  /** Sermon points go on the main screen too, not only the points link. */
  pointsOnMain: boolean;
  silenceEndMinutes: number;
  display: DisplaySettings;
  canEditDisplay: boolean;
  /** When verses come off the screen on their own. */
  takeDown: TakeDown;
  /** The church's sign-up link for members, for the QR code beside the consoles. */
  memberLink: string;
}

export const baseFor = (m: Membership): ConsoleBase => ({
  churchId: m.churchId,
  churchName: m.churchName,
  userId: m.userId,
  screenToken: m.screenToken,
  pointsOnMain: m.pointsOnMain,
  // Set by platform admins (migration 0036); 10 minutes unless they change it.
  silenceEndMinutes: m.settings.silence_end_minutes ?? 10,
  display: cleanDisplay(m.settings.display),
  canEditDisplay: m.role === "admin",
  takeDown: cleanTakeDown(m.settings),
  memberLink: m.memberSlug ? `${SITE_URL}/c/${m.memberSlug}` : "",
});

export interface ScriptureData {
  translationId: string;
  translations: TranslationInfo[];
  starred: string[];
}

export async function loadScripture(m: Membership): Promise<ScriptureData> {
  const [translations, starred] = await Promise.all([getTranslations(), getStarredTranslations(m.userId)]);
  return { translationId: findTranslation(translations, m.settings.translation ?? "kjv").id, translations, starred };
}

export type SongsData = SongsList | { error: string };

export async function loadSongs(m: Membership): Promise<SongsData> {
  try {
    return await querySongs(await supabaseServer(), m.churchId);
  } catch (e) {
    // The console loads them from the browser instead, quietly (workspace.tsx).
    return { error: (e as Error).message };
  }
}

export type SlidesData = SlidesList | { error: string };

export async function loadSlides(m: Membership): Promise<SlidesData> {
  const supabase = await supabaseServer();
  // Expired pictures and videos (Free plan) leave the list first. Their files
  // are deleted from Cloudinary after the response, so nobody waits on it.
  const { data: expired } = await supabase.rpc("take_expired_slides");
  const config = cloudinaryConfig();
  if (config && Array.isArray(expired) && expired.length) {
    // Every picture on an expired picture slide, or the video.
    const files = (expired as { public_id: string | null; kind: string; images?: { public_id: string }[] | null }[]).flatMap((e) =>
      e.kind === "image" && e.images?.length
        ? e.images.map((i) => ({ kind: "image" as const, id: i.public_id }))
        : e.public_id
          ? [{ kind: e.kind === "video" ? ("video" as const) : ("image" as const), id: e.public_id }]
          : [],
    );
    after(() => Promise.allSettled(files.map((x) => destroy(config, x.kind, x.id))));
  }
  try {
    return await querySlides(supabase, m.churchId);
  } catch (e) {
    // The console loads them from the browser instead, quietly (workspace.tsx).
    return { error: (e as Error).message };
  }
}
