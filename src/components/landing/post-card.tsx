import Link from "next/link";
import type { Post } from "@/lib/blog";
import { COVER_GRAIN, coverGradient } from "@/lib/blog";
import { isBlogImage, sized } from "@/lib/blog-markdown";

// A post in a list, after parloa.com/blog's cards: a square cover with the
// topic as a small pill at its top left, and the title under it. On hover (or
// keyboard focus) the cover and the title both fade back a little, slowly.

/** A post's cover: its featured image, or its cover words in the serif on the post's own colour. */
export function PostCover({
  words,
  slug = "",
  tone,
  image = null,
  className = "",
  children,
}: {
  words: string;
  slug?: string;
  tone?: number;
  image?: string | null;
  className?: string;
  children?: React.ReactNode;
}) {
  if (isBlogImage(image)) {
    return (
      <div className={`relative aspect-square overflow-hidden bg-surface ${className}`}>
        {/* eslint-disable-next-line @next/next/no-img-element -- the post's own picture, sized by its storage */}
        <img src={sized(image, 1000)} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
        {children}
      </div>
    );
  }
  return (
    <div className={`relative flex aspect-square items-center justify-center overflow-hidden p-[10%] text-center [container-type:inline-size] ${className}`} style={{ background: coverGradient(slug, tone) }}>
      <span aria-hidden className="pointer-events-none absolute inset-0 opacity-25 mix-blend-overlay" style={{ backgroundImage: COVER_GRAIN }} />
      <p className="relative max-w-[16ch] font-serif text-[max(20px,7.6cqw)] leading-[1.15] font-[440] tracking-[-0.01em] text-balance text-white">{words}</p>
      {children}
    </div>
  );
}

export function PostCard({ post }: { post: Post }) {
  return (
    <Link
      href={`/blog/${post.slug}`}
      className="flex flex-col gap-6 text-ink [&>*]:transition-opacity [&>*]:duration-[480ms] [&>*]:ease-[cubic-bezier(0.14,0.875,0.33,0.915)] hover:[&>*]:opacity-70 focus-visible:[&>*]:opacity-70 motion-reduce:[&>*]:transition-none"
    >
      <PostCover words={post.cover} slug={post.slug} tone={post.tone} image={post.image} className="rounded-[10px]">
        <span className="absolute top-6 left-6 rounded-md bg-black/10 p-2.5 font-mono text-xs leading-[1.2] font-light tracking-[0.02em] text-white backdrop-blur-[10px]">{post.topic}</span>
      </PostCover>
      <h3 className="text-base leading-[1.4] font-medium">{post.title}</h3>
    </Link>
  );
}
