"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import dynamic from "next/dynamic";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";
import { amatic } from "@/lib/fonts";
import SelectFrame from "@/components/ui/SelectFrame";

const MotionLink = motion.create(Link);

const FavelaScene = dynamic(() => import("@/components/three/FavelaScene"), { ssr: false });

const links = [
  { label: "Home", href: "/" },
  { label: "Blogs", href: "/writings" },
  { label: "Moods", href: "/#moods" },
];

const Navbar = () => {
  const pathname = usePathname();
  const [magic, setMagic] = useState(false);

  useEffect(() => {
    if (!magic) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setMagic(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [magic]);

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
          onClick={() => setMagic(true)}
          aria-pressed={magic}
          initial="rest"
          animate="rest"
          whileHover="hover"
          className="press relative block cursor-pointer px-2 py-1 text-sm text-muted-foreground/60 hover:text-foreground sm:text-base"
        >
          <SelectFrame />
          Magic
        </motion.button>
      </div>
      {typeof document !== "undefined" &&
        createPortal(
          <AnimatePresence>
            {magic && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
                className="fixed inset-0 z-50 bg-linear-to-b from-[#f7ecdf] via-[#f2e0d6] to-[#e6cdc8]"
              >
                <FavelaScene />
                <div
                  className={cn(
                    amatic.className,
                    "pointer-events-none absolute inset-x-0 top-0 mx-auto flex max-w-5xl flex-col items-end px-4 pt-4 text-2xl sm:px-6 sm:pt-6 sm:text-3xl",
                  )}
                >
                  <button
                    type="button"
                    onClick={() => setMagic(false)}
                    aria-label="Close 3D view"
                    className="press pointer-events-auto cursor-pointer px-2 py-1 text-muted-foreground hover:text-foreground"
                  >
                    Close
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
