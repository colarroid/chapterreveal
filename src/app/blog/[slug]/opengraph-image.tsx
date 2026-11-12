import { ImageResponse } from "next/og";
import { isBlogImage, sized } from "@/lib/blog-markdown";
import { getPost } from "@/lib/blog-posts";
import { OG_SIZE, shareImage } from "@/lib/og-image";

// The picture shared with a link to this post: its featured image when it has
// one, otherwise the share card (src/lib/og-image.tsx) with the post's own
// title and summary.
export const alt = "A post on the ReedArk blog";
export const size = OG_SIZE;
export const contentType = "image/png";

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const post = await getPost(slug);
  if (post && isBlogImage(post.image)) {
    return new ImageResponse(
      (
        <div style={{ width: "100%", height: "100%", display: "flex", backgroundColor: "#030d07" }}>
          {/* eslint-disable-next-line @next/next/no-img-element, jsx-a11y/alt-text -- drawn into a picture, not a page */}
          <img src={sized(post.image, 1200)} width={OG_SIZE.width} height={OG_SIZE.height} style={{ objectFit: "cover" }} />
        </div>
      ),
      OG_SIZE,
    );
  }
  const line = post?.excerpt ?? "";
  return shareImage({
    eyebrow: post ? `Blog · ${post.topic}` : "Blog and articles",
    title: post?.title ?? "Guides and news for church media teams.",
    line: line.length > 120 ? `${line.slice(0, line.lastIndexOf(" ", 118))}…` : line,
  });
}
