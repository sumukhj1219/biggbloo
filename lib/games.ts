export interface TvClip {
  /** H.264, for browsers that play it (most). */
  mp4: string;
  /** VP9 fallback for browsers without H.264 (e.g. some Linux Chromium builds). */
  webm: string;
}

// Played in turn on the TV on the monolith's Games face, with a burst of static between them.
export const TV_CLIPS: TvClip[] = [
  { mp4: "/games/clip-1.mp4", webm: "/games/clip-1.webm" },
  { mp4: "/games/clip-2.mp4", webm: "/games/clip-2.webm" },
];
