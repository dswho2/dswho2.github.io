import { useMemo } from 'react';
import { About } from './components/About';
import { Contact } from './components/Contact';
import { Experience } from './components/Experience';
import { Header } from './components/Header';
import { Hero } from './components/Hero';
import { Projects } from './components/Projects';
import { experience, profile, projects } from './content';
import { buildTimeline, decimalYear } from './lib/timeline';
import { useToday } from './lib/useToday';
import { Backdrop } from './scene/Backdrop';

export function App() {
  const today = useToday();
  const content = useMemo(
    () => ({ profile, projects, timeline: buildTimeline(experience, decimalYear(new Date(today))) }),
    [today],
  );
  return (
    <Backdrop content={content}>
      <Header name={profile.name.join(' ')} />
      <main>
        <Hero profile={profile} />
        <About profile={profile} />
        <Experience timeline={content.timeline} />
        <Projects projects={projects} />
        <Contact links={profile.links} />
      </main>
    </Backdrop>
  );
}
