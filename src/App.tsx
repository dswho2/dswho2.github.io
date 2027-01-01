import { useMemo, useRef, useState } from 'react';
import { About } from './components/About';
import { Contact } from './components/Contact';
import { Experience } from './components/Experience';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { PlayGame } from './components/PlayGame';
import { Projects } from './components/Projects';
import { ResumeDialog } from './components/ResumeDialog';
import { experience, profile, projects } from './content';
import { resume } from './content/resume';
import { buildTimeline, decimalYear } from './lib/timeline';
import { useToday } from './lib/useToday';
import { Backdrop } from './scene/Backdrop';

export function App() {
  const [isReadingResume, setIsReadingResume] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const aboutTextRef = useRef<HTMLParagraphElement>(null);
  const today = useToday();
  const content = useMemo(
    () => ({
      profile,
      projects,
      timeline: buildTimeline(experience, decimalYear(new Date(today))),
      resumePage: resume?.page.src ?? null,
    }),
    [today],
  );
  const openResume = () => setIsReadingResume(true);
  return (
    <Backdrop content={content}>
      <Header name={profile.name.join(' ')} isInert={isPlaying} />
      <main inert={isPlaying}>
        <Hero profile={profile} resume={resume} onOpenResume={openResume} />
        <About profile={profile} textRef={aboutTextRef} />
        <Experience timeline={content.timeline} />
        <Projects projects={projects} />
        <Contact links={profile.links} resume={resume} onOpenResume={openResume} />
      </main>
      <PlayGame aboutTextRef={aboutTextRef} isPlaying={isPlaying} onChange={setIsPlaying} />
      {resume && <ResumeDialog resume={resume} isOpen={isReadingResume} onClose={() => setIsReadingResume(false)} />}
    </Backdrop>
  );
}
