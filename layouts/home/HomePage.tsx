"use client";

import Container from "@/components/common/Container";
import SelfIntro from "./SelfIntro";
import CurrentMusic from "./CurrentMusic";
import Reveal from "@/components/common/Reveal";
import WorkContent from "../works/WorkContent";
import MoodBoard from "../moods/MoodBoard";

const HomePage = () => {
  return (
    <Container className="flex flex-col gap-y-10 sm:gap-y-14">
      {/* SelfIntro runs its own reveals: the avatar goes first. */}
      <SelfIntro />
      <Reveal index={3}>
        <CurrentMusic />
      </Reveal>
      <Reveal index={4}>
        <WorkContent />
      </Reveal>
      <Reveal index={5}>
        <MoodBoard />
      </Reveal>
    </Container>
  );
};

export default HomePage;
