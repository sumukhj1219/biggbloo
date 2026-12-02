export interface Work {
  title: string;
  description: string;
  video: string;
}

export const WORKS: Work[] = [
  {
    title: "Project One",
    description: "A short line about it",
    video: "/works/project-one.mp4",
  },
  {
    title: "Project Two",
    description: "A short line about it",
    video: "/works/project-two.mp4",
  },
  {
    title: "Project Three",
    description: "A short line about it",
    video: "/works/project-three.mp4",
  },
  {
    title: "Project Four",
    description: "A short line about it",
    video: "/works/project-four.mp4",
  },
];

// Shown on the screens on the monolith's Works face, top to bottom by screen name; repeats if short.
// Empty for now: the screens stay blank glass until images are added here.
export const SCREEN_IMAGES: string[] = [];
