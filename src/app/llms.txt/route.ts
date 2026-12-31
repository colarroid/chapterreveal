import { listPosts } from "@/lib/blog-posts";
import { APP_NAME, SITE_DESCRIPTION, SITE_URL } from "@/lib/brand";

// /llms.txt: the site in plain words for AI assistants and answer engines
// (llmstxt.org): what ReedArk is, its main pages, and every blog post with
// its summary, so they can find and quote the right page.
export const revalidate = 300;

const PAGES: [string, string, string][] = [
  ["Features", "/features", "Everything the console does: scripture, song lyrics, slides, livestream outputs and sermon summaries."],
  ["Sermon summaries for members", "/your-companion", "After each service a summary is drafted, the pastor approves it, and members read it on their phones."],
  ["Pricing", "/pricing", "The Free plan (every feature, 8 hours of service time) and the Pro plan (unlimited)."],
  ["Demo videos", "/videos", "Short videos of each task, from creating a church account to projecting scripture and lyrics."],
  ["Questions and answers", "/faq", "Common questions about setup, sound, translations, livestreaming and plans."],
  ["About", "/about", `Who makes ${APP_NAME} and why.`],
  ["Contact", "/contact", "How to reach the team."],
  ["Church presentation software", "/church-presentation-software", `What church presentation software does, and how ${APP_NAME} differs: it listens and follows the service.`],
  ["Church projection software", "/church-projection-software", "What a church needs to project verses, lyrics and slides on a projector or TV, and how to set it up."],
  ["Bible presentation software", "/bible-verse-projection", "Bible verses projected automatically as they're preached, including follow-ups and verses quoted from memory."],
  ["Lyrics projection software", "/worship-lyrics-software", "Worship lyrics that follow the singing, with a shared song library, playlists and livestream lower thirds."],
  ["Church projection software in Nigeria", "/church-projection-software-nigeria", "For Nigerian churches: priced in naira, nothing to install, Bibles that work offline."],
  ["EasyWorship alternative", "/easyworship-alternative", `How ${APP_NAME} compares with EasyWorship.`],
  ["ProPresenter alternative", "/propresenter-alternative", `How ${APP_NAME} compares with ProPresenter.`],
];

export async function GET() {
  const posts = await listPosts();
  const lines = [
    `# ${APP_NAME}`,
    "",
    `> ${SITE_DESCRIPTION}`,
    "",
    `${APP_NAME} is church presentation software that runs in the browser. It listens to the service, shows each Bible verse as the pastor says it and follows song lyrics as the worship team sings, with slides, countdowns, livestream lower thirds and sermon summaries for members.`,
    "",
    "## Main pages",
    "",
    ...PAGES.map(([name, path, about]) => `- [${name}](${SITE_URL}${path}): ${about}`),
    "",
    ...(posts.length
      ? ["## Blog", "", ...posts.slice(0, 100).map((p) => `- [${p.title}](${SITE_URL}/blog/${p.slug}): ${p.excerpt.replace(/\s+/g, " ").trim()}`), ""]
      : []),
    "## Optional",
    "",
    `- [Blog feed (RSS)](${SITE_URL}/blog/feed.xml)`,
    `- [Sitemap](${SITE_URL}/sitemap.xml)`,
    `- [Terms](${SITE_URL}/terms)`,
    `- [Privacy](${SITE_URL}/privacy)`,
    "",
  ];
  return new Response(lines.join("\n"), { headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=300, s-maxage=300" } });
}
