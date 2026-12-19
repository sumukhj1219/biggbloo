export interface Work {
  title: string;
  description: string;
  video: string;
}

export const WORKS: Work[] = [
  {
    title: "Project One",
    description: "A short line about it",
    video: "/moodboard/liquid-morph.webm",
  },
  {
    title: "Project Two",
    description: "A short line about it",
    video: "/moodboard/metallic-glow.webm",
  },
  {
    title: "Project Three",
    description: "A short line about it",
    video: "/moodboard/acid-blur.webm",
  },
  {
    title: "Project Four",
    description: "A short line about it",
    video: "/moodboard/paint-drip.webm",
  },
];

// Played on the screens on the monolith's Works face, top to bottom by screen name; repeats if short.
export const SCREEN_VIDEOS: string[] = [
  "/moodboard/liquid-morph.webm",
  "/moodboard/metallic-glow.webm",
  "/moodboard/acid-blur.webm",
  "/moodboard/paint-drip.webm",
  "/moodboard/retro-text.webm",
  "/moodboard/text-tear.webm",
  "/moodboard/distort-effect.webm",
  "/moodboard/rumble-flash.webm",
  "/moodboard/stitched-text.webm",
];
