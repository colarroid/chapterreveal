"use client";

import { Search } from "lucide-react";
import { useMemo, useState } from "react";
import { TOPICS, type Post } from "@/lib/blog";
import { PostCard } from "./post-card";

// Every post under the featured one, after parloa.com/blog: a bar with the
// topics as chips and a search box, then the posts three to a row, nine at a
// time with Load more. With "Show all" and nothing searched, the featured
// post isn't repeated; a topic or a search looks through every post.

const PAGE = 9;

export function BlogArchive({ posts, featured }: { posts: Post[]; featured?: string }) {
  const [topic, setTopic] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [shown, setShown] = useState(PAGE);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!topic && !q) return posts.filter((p) => p.slug !== featured);
    return posts.filter((p) => (!topic || p.topic === topic) && (!q || `${p.title} ${p.excerpt} ${p.topic} ${p.cover}`.toLowerCase().includes(q)));
  }, [posts, featured, topic, query]);

  const pick = (t: string | null) => {
    setTopic(t);
    setShown(PAGE);
  };
  const chip = (on: boolean) =>
    `shrink-0 cursor-pointer rounded-[30px] px-3 py-2.5 text-sm leading-[1.4] font-light whitespace-nowrap transition-colors duration-200 ${on ? "bg-ink text-bg" : "text-ink hover:bg-ink/[0.08]"}`;

  return (
    <>
      <div className="flex flex-col gap-6 py-[23px] lg:grid lg:min-h-[111px] lg:grid-cols-12 lg:items-center lg:gap-x-5 lg:py-0">
        <div className="flex items-center gap-[30px] lg:col-span-10">
          <p className="shrink-0 text-base leading-[1.4] font-medium">Filter</p>
          <div role="group" aria-label="Filter" className="-mr-5 flex items-center gap-1 overflow-x-auto pr-5 [scrollbar-width:none] sm:-mr-12 sm:pr-12 lg:mr-0 lg:pr-0 [&::-webkit-scrollbar]:hidden">
            <button type="button" aria-pressed={topic === null} onClick={() => pick(null)} className={chip(topic === null)}>
              Show all
            </button>
            {TOPICS.map((t) => (
              <button key={t} type="button" aria-pressed={topic === t} onClick={() => pick(t)} className={chip(topic === t)}>
                {t}
              </button>
            ))}
          </div>
        </div>
        <label className="flex h-[34px] items-center gap-[7px] overflow-hidden rounded-md bg-surface px-2 lg:col-span-2 lg:col-start-11">
          <Search size={16} className="shrink-0 text-muted" aria-hidden />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setShown(PAGE);
            }}
            placeholder="Search"
            aria-label="Search posts"
            className="w-full min-w-0 bg-transparent text-sm leading-[1.4] font-light text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:hidden"
          />
        </label>
      </div>

      {found.length > 0 ? (
        <>
          <ul className="grid gap-[42px] sm:grid-cols-2 sm:gap-x-5 lg:grid-cols-3 lg:gap-y-[84px]">
            {found.slice(0, shown).map((p) => (
              <li key={p.slug}>
                <PostCard post={p} />
              </li>
            ))}
          </ul>
          {found.length > shown && (
            <div className="mt-[65px] flex justify-center">
              <button type="button" onClick={() => setShown((n) => n + PAGE)} className="type-button inline-flex h-[34px] cursor-pointer items-center rounded-md bg-surface px-3.5 text-ink transition-colors duration-[var(--speed-md)] hover:bg-surface-2">
                Load more
              </button>
            </div>
          )}
        </>
      ) : (
        <div className="flex flex-col gap-2 py-16">
          <p className="text-xl leading-[1.4] font-medium">{posts.length === 0 ? "No posts yet" : topic || query.trim() ? "No posts found" : "More posts are on their way"}</p>
          <p className="type-body text-muted">
            {posts.length === 0 ? "New articles will appear here." : topic || query.trim() ? "Try another topic or a different search." : "The latest one is above. New articles will appear here."}
          </p>
        </div>
      )}
    </>
  );
}
