export interface Interest {
  /** Written on the card in the shelf's frame. */
  name: string;
}

// One per shelf on the monolith's Interests face, top shelf first.
export const INTERESTS: Interest[] = [
  { name: "Anime" },
  { name: "Football" },
  { name: "Cricket" },
  { name: "Games" },
];
