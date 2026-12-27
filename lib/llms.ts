import { SITE, absoluteUrl } from "@/lib/site";
import { getMarkdown, getWritings } from "@/lib/writings";
import { EFFECTS, SKEUO, effectHref, effectName, effectSkillHref } from "@/lib/effects";
import { getSkill, skillSummary } from "@/lib/effects-source";

const header = () => `# ${SITE.name}

> ${SITE.description}

${SITE.name} (${SITE.x.handle} on X) is a creative developer based in ${SITE.location}. This site is a
portfolio with a blog, a set of React text effects and a set of skeuomorphic components. Every blog post is also available as plain Markdown
by adding \`.md\` to its URL, and every effect and component has an agent skill at \`/moods/<name>/SKILL.md\`.

## About

- Name: ${SITE.name}
- Based in: ${SITE.location}
- Builds: pixel-perfect UIs, games and backends
- Home page: ${absoluteUrl("/")}

## Projects

${SITE.projects.map((p) => `- [${p.title}](${p.url}): ${p.description}`).join("\n")}
`;

const links = () => `## Links

- [X / Twitter](${SITE.x.url}): ${SITE.x.handle}
- [GitHub](${SITE.github})
- [Blog index](${absoluteUrl("/writings")})
- [RSS feed](${absoluteUrl("/writings/rss.xml")})
- [Sitemap](${absoluteUrl("/sitemap.xml")})
`;

const demoteHeadings = (md: string) => {
  let inFence = false;
  return md
    .split("\n")
    .map((line) => {
      if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
      return !inFence && /^#{1,5} /.test(line) ? `#${line}` : line;
    })
    .join("\n");
};

const moodsList = async (moods: typeof EFFECTS | typeof SKEUO) =>
  (
    await Promise.all(
      moods.map(
        async ({ slug }) =>
          `- [${effectName(slug)}](${absoluteUrl(effectHref(slug))}): ${skillSummary(await getSkill(slug))} Skill: ${absoluteUrl(effectSkillHref(slug))}`,
      ),
    )
  ).join("\n");

export const llmsTxt = async () => {
  const writings = await getWritings();
  const posts = writings
    .map((w) => `- [${w.title}](${absoluteUrl(`/writings/${w.slug}.md`)}): ${w.description} (${w.date})`)
    .join("\n");
  return `${header()}
## Blog posts

${posts || "- None yet."}

## Text effects

React + Motion text effects, each with a live playground and a SKILL.md an agent can follow to add it to a project.

${await moodsList(EFFECTS)}

## Skeuomorphic components

Realistic controls and gadgets in plain JavaScript and CSS, with computed sounds, each shown live and with a SKILL.md.

${await moodsList(SKEUO)}

${links()}
## Optional

- [Full text](${absoluteUrl("/llms-full.txt")}): every blog post in one file
`;
};

export const llmsFullTxt = async () => {
  const writings = await getWritings();
  const posts = await Promise.all(
    writings.map(async (w) => {
      const md = demoteHeadings(await getMarkdown(w.slug));
      return `${md}\nSource: ${absoluteUrl(`/writings/${w.slug}`)} · Published ${w.date}\n`;
    }),
  );
  return `${header()}
${links()}
## Blog posts

${posts.join("\n---\n\n") || "None yet."}`;
};
