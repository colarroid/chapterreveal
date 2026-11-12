import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { FullPost, Post } from "./blog";

// The published posts, for the website. Read without a sign-in (the database
// only gives published posts to the public; migration 0075) and kept for a
// minute, so the blog is quick and a post published on the admin site shows
// within a minute. Before the migration has run there are simply no posts.

const KEEP_SECONDS = 60;
const COLUMNS = "slug, title, excerpt, topic, cover, image_url, published_at, updated_at";

function reader() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) return null;
  return createClient(url, key, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, next: { revalidate: KEEP_SECONDS, tags: ["blog"] } }) },
  });
}

interface Row {
  slug: string;
  title: string;
  excerpt: string;
  topic: string;
  cover: string;
  image_url: string | null;
  published_at: string;
  updated_at: string;
  body?: string;
}

const toPost = (r: Row): Post => ({ slug: r.slug, title: r.title, excerpt: r.excerpt, topic: r.topic, cover: r.cover || r.title, image: r.image_url, date: r.published_at, updated: r.updated_at });

/** Every published post, newest first. */
export async function listPosts(): Promise<Post[]> {
  const supabase = reader();
  if (!supabase) return [];
  const { data, error } = await supabase.from("blog_posts").select(COLUMNS).eq("status", "published").order("published_at", { ascending: false }).limit(200);
  if (error) return [];
  // Newest first; each with its place counted from the oldest, for its cover colour.
  const rows = (data ?? []) as Row[];
  return rows.map((r, i) => ({ ...toPost(r), tone: rows.length - 1 - i }));
}

/** One published post with its words, or null. */
export async function getPost(slug: string): Promise<FullPost | null> {
  const supabase = reader();
  if (!supabase || !/^[a-z0-9-]{3,120}$/.test(slug)) return null;
  const { data, error } = await supabase.from("blog_posts").select(`${COLUMNS}, body`).eq("status", "published").eq("slug", slug).maybeSingle();
  if (error || !data) return null;
  const row = data as Row;
  return { ...toPost(row), body: row.body ?? "" };
}
