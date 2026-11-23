import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Translation } from "./bible";
import { builtInBiblePath } from "./translations";

/**
 * A built-in Bible's text on the server, from the private bucket (it's never
 * served plain to browsers: they get it encrypted through /api/bible). Needs
 * a client that may read it: a church member's, or the service role.
 */
export async function readBuiltInBible(db: SupabaseClient, id: string): Promise<Translation | null> {
  const { data, error } = await db.storage.from("bibles").download(builtInBiblePath(id));
  if (error || !data) return null;
  return { ...(JSON.parse(await data.text()) as Translation), id };
}
