import { useCallback, useEffect, useRef } from "react";
import { animate, type AnimationPlaybackControls } from "motion/react";

// Clears the page out of the way: what's above the middle of the screen slides up, what's
// below slides down, all of it blurring as it goes. Works on whatever page is showing.

const SECONDS = 0.75;
const TRAVEL = 0.42; // of the screen's height
const BLUR = 16; // px
// Anything taller than this share of the screen is split into its children, if it has any.
const TALL = 0.45;
const MAX_DEPTH = 7;

type Block = { el: HTMLElement; side: 1 | -1; translate: string; filter: string; opacity: string };

const hasOwnText = (el: Element) => [...el.childNodes].some((node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim());

/** The pieces of the page that are on screen now, and which way each one goes. */
const findBlocks = (root: Element, depth = 0): Block[] =>
  [...root.children].flatMap((el) => {
    if (!(el instanceof HTMLElement)) return [];
    const { top, bottom, height } = el.getBoundingClientRect();
    const screen = window.innerHeight;
    if (!height || bottom < 0 || top > screen || getComputedStyle(el).position === "fixed") return [];
    if (height > screen * TALL && depth < MAX_DEPTH && !hasOwnText(el)) {
      const parts = findBlocks(el, depth + 1);
      if (parts.length) return parts;
    }
    const { translate, filter, opacity } = el.style;
    return [{ el, side: (top + bottom) / 2 < screen / 2 ? -1 : 1, translate, filter, opacity }];
  });

/** `split` resolves once the page is gone, or never if `join` is called first. */
export const usePageSplit = (calm: boolean) => {
  const blocks = useRef<Block[]>([]);
  const amount = useRef(0); // 0: the page as normal, 1: gone
  const playing = useRef<AnimationPlaybackControls | null>(null);

  const restore = useCallback(() => {
    playing.current?.stop();
    blocks.current.forEach(({ el, translate, filter, opacity }) => Object.assign(el.style, { translate, filter, opacity }));
    blocks.current = [];
    amount.current = 0;
  }, []);
  useEffect(() => restore, [restore]);

  const run = useCallback(
    (to: 0 | 1, onDone: () => void) => {
      playing.current?.stop();
      playing.current = animate(amount.current, to, {
        duration: calm ? 0.25 : SECONDS,
        ease: to ? [0.6, 0, 0.3, 1] : [0.22, 1, 0.36, 1],
        onUpdate: (v) => {
          amount.current = v;
          const shift = v * TRAVEL * window.innerHeight;
          blocks.current.forEach(({ el, side }) => {
            el.style.opacity = String(Math.max(0, 1 - v * 1.1));
            if (calm) return;
            // `translate`, not `transform`: the page's own animations use that one.
            el.style.translate = `0 ${side * shift}px`;
            el.style.filter = `blur(${v * BLUR}px)`;
          });
        },
        onComplete: onDone,
      });
    },
    [calm],
  );

  const split = useCallback(
    () =>
      new Promise<void>((resolve) => {
        if (!blocks.current.length) blocks.current = findBlocks(document.body);
        run(1, resolve);
      }),
    [run],
  );
  const join = useCallback(() => run(0, restore), [run, restore]);

  return { split, join };
};
