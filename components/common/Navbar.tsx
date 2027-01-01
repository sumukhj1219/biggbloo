"use client";

import { useCallback, useEffect, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { cn } from "@/lib/utils";
import { amatic } from "@/lib/fonts";
import { isMuted, setMuted } from "@/lib/sounds";
import { usePageSplit } from "@/lib/usePageSplit";
import SelectFrame from "@/components/ui/SelectFrame";
import SceneLoader from "@/components/ui/SceneLoader";

const MotionLink = motion.create(Link);

// Black-dominant black and white for the 3D view: a filter darkens and doubles contrast and the scene drops
// color (all but the TV's picture, see Noir.tsx, which must match the filter's numbers),
// so mid-tones crush toward black and only highlights stay light, under a black night sky.
// Set false to go back.
const NOIR = true;
const SKY = NOIR
  ? "bg-linear-to-b from-black via-neutral-900 to-neutral-800 brightness-[0.7] contrast-[2]"
  : "bg-linear-to-b from-sky-300 via-sky-100 to-white";

const loadRockScene = () => import("@/components/three/RockScene");
const RockScene = dynamic(loadRockScene, { ssr: false });

// splitting: the page is sliding apart. open: the 3D view is up, loading or loaded.
type Stage = "off" | "splitting" | "open";

const links = [
  { label: "Home", href: "/" },
  { label: "Blogs", href: "/writings" },
  { label: "Moods", href: "/#moods" },
];

const Navbar = () => {
  const pathname = usePathname();
  const [stage, setStage] = useState<Stage>("off");
  const { split, join } = usePageSplit(useReducedMotion() ?? false);
  const [closing, setClosing] = useState(false);
  // The loader stays up until the scene has downloaded and compiled; only then does the build animation play.
  const [loaded, setLoaded] = useState(false);
  const [progress, setProgress] = useState(0);
  const onLoaded = useCallback(() => setLoaded(true), []);
  const [muted, setMutedState] = useState(isMuted);
  const toggleSound = () => {
    setMuted(!muted);
    setMutedState(!muted);
  };

  const enter = () => {
    if (stage !== "off") return;
    setLoaded(false);
    setProgress(0);
    setClosing(false);
    setStage("splitting");
    // Starts downloading while the page slides apart. A failure here comes up again when the scene mounts.
    loadRockScene().catch(() => {});
    split().then(() => setStage("open"));
  };
  const leave = useCallback(() => {
    setStage("off");
    join();
  }, [join]);
  // An open scene takes itself down first; before that there is nothing to take down.
  const close = useCallback(() => {
    if (stage === "open" && loaded) setClosing(true);
    else leave();
  }, [stage, loaded, leave]);

  useEffect(() => {
    if (stage === "off") return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [stage, close]);

  return (
    <nav aria-label="Main" className="mb-24 sm:mb-30">
      <div className="flex items-center justify-between">
        <ul className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm sm:text-base">
          {links.map(({ label, href }) => {
            const isActive =
              href === "/" ? pathname === "/" : !href.includes("#") && pathname.startsWith(href);
            return (
              <li key={href}>
                <MotionLink
                  href={href}
                  aria-current={isActive ? "page" : undefined}
                  initial="rest"
                  animate="rest"
                  whileHover="hover"
                  className={cn(
                    "press relative block px-2 py-1 hover:text-foreground",
                    isActive ? "text-foreground" : "text-muted-foreground/60",
                  )}
                >
                  {/* The current page's frame glides to the new link on navigation. */}
                  <SelectFrame layoutId={isActive ? "nav-selection" : undefined} />
                  {label}
                </MotionLink>
              </li>
            );
          })}
        </ul>
        <motion.button
          type="button"
          onClick={enter}
          aria-haspopup="dialog"
          aria-expanded={stage !== "off"}
          initial="rest"
          animate="rest"
          whileHover="hover"
          className="press relative block cursor-pointer px-2 py-1 text-sm text-muted-foreground/60 hover:text-foreground sm:text-base"
        >
          <SelectFrame />
          Enter 3D
        </motion.button>
      </div>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {stage === "open" && (
              <motion.div
                role="dialog"
                aria-label="3D view"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className={cn("fixed inset-0 z-50", SKY)}
              >
                <RockScene
                  closing={closing}
                  onClosed={leave}
                  ready={loaded}
                  onLoaded={onLoaded}
                  onProgress={setProgress}
                  noir={NOIR}
                />
                <AnimatePresence custom={loaded}>
                  {!loaded && !closing && (
                    <SceneLoader
                      key="loader"
                      progress={progress}
                      className={NOIR ? "text-white" : "text-neutral-700"}
                    />
                  )}
                </AnimatePresence>
                <div
                  className={cn(
                    amatic.className,
                    "pointer-events-none absolute inset-x-0 top-0 mx-auto flex max-w-5xl flex-col items-end px-4 pt-4 text-2xl sm:px-6 sm:pt-6 sm:text-3xl",
                    // The noir filter crushes dark and mid greys to black, so these have to start near white.
                    NOIR
                      ? "text-white/85 [&>button:hover]:text-white"
                      : "text-muted-foreground [&>button:hover]:text-foreground",
                  )}
                >
                  <button
                    type="button"
                    onClick={close}
                    disabled={closing}
                    aria-label="Close 3D view"
                    className="press pointer-events-auto cursor-pointer px-2 py-1"
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={toggleSound}
                    aria-pressed={!muted}
                    aria-label={muted ? "Turn sound on" : "Turn sound off"}
                    className={cn(
                      "press pointer-events-auto cursor-pointer px-2 py-1",
                      muted && "line-through decoration-2",
                    )}
                  >
                    Sound
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>,
          document.body,
        )}
    </nav>
  );
};

export default Navbar;
