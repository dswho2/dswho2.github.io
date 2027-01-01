import { useMemo, useState } from 'react';
import { About } from './components/About';
import { Contact } from './components/Contact';
import { Experience } from './components/Experience';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Projects } from './components/Projects';
import { ResumeDialog } from './components/ResumeDialog';
import { experience, profile, projects } from './content';
import { resume } from './content/resume';
import { buildTimeline, decimalYear } from './lib/timeline';
import { useToday } from './lib/useToday';
import { Backdrop } from './scene/Backdrop';

export function App() {
  const [isReadingResume, setIsReadingResume] = useState(false);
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
      <Header name={profile.name.join(' ')} />
      <main>
        <Hero profile={profile} resume={resume} onOpenResume={openResume} />
        <About profile={profile} />
        <Experience timeline={content.timeline} />
        <Projects projects={projects} />
        <Contact links={profile.links} resume={resume} onOpenResume={openResume} />
      </main>
      {resume && <ResumeDialog resume={resume} isOpen={isReadingResume} onClose={() => setIsReadingResume(false)} />}
    </Backdrop>
  );
}
