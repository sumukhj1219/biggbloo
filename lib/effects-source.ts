import fs from "node:fs/promises";
import path from "node:path";
import { codeToHtml } from "shiki";
import { effectFile, isSkeuo } from "@/lib/effects";

const EFFECTS_DIR = path.join(process.cwd(), "text-effects");
const SKEUO_DIR = path.join(process.cwd(), "skeuomorphic");

export const getSkill = (slug: string) => 
  fs.readFile(path.join(isSkeuo(slug) ? SKEUO_DIR : EFFECTS_DIR, slug, "SKILL.md"), "utf8");

type SourceFile = { name: string; code: string };

// A text effect is one file. A skeuomorphic component is several, read from its
// entry down to the sound kit they all share.
export const getSources = async (slug: string): Promise<SourceFile[]> => {
  const read = async (name: string, file: string) => ({ name, code: await fs.readFile(file, "utf8") });
  if (!isSkeuo(slug)) {
    const name = effectFile(slug);
    return [await read(name, path.join(EFFECTS_DIR, slug, "assets", name))];
  }
  const dir = path.join(SKEUO_DIR, slug, "references");
  const rest = (await fs.readdir(dir)).filter((name) => name !== "index.js").sort();
  return Promise.all([
    ...["index.js", ...rest].map((name) => read(name, path.join(dir, name))),
    read("sfx.js", path.join(SKEUO_DIR, "sfx.js")),
  ]);
};

// First paragraph under the "# Title" heading as plain text. Some lead into a
// list with a colon, which reads as a full stop on its own.
export const skillSummary = (skill: string) => {
  const body = skill.replace(/^---[\s\S]*?\n---\s*/, "").replace(/^#\s.*\n+/, "");
  return (body.split(/\n\s*\n/)[0] ?? "")
    .replace(/\s*\n\s*/g, " ")
    .replace(/[`*_]/g, "")
    .trim()
    .replace(/:$/, ".");
};

// Same theme as the blog's code blocks; only the inner <code> is kept so the
// shared CodeBlock frame supplies the <pre>.
export const highlight = async ({ name, code }: SourceFile) => {
  const html = await codeToHtml(code, { lang: name.split(".").pop() ?? "tsx", theme: "github-light" });
  return html.match(/<code>([\s\S]*)<\/code>/)?.[1] ?? "";
};
