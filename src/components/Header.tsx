import { useRef } from 'react';
import { useSceneFrame } from '../scene/SceneContext';
import styles from './Header.module.css';

const SECTIONS = [
  { label: 'About', href: '#about' },
  { label: 'Work', href: '#work' },
  { label: 'Projects', href: '#projects' },
  { label: 'Contact', href: '#contact' },
];

export function Header({ name, isInert }: { name: string; isInert: boolean }) {
  const headerRef = useRef<HTMLElement>(null);

  // The cat on the globe reaches up here, and should not lie in the shade.
  useSceneFrame((scene, { viewport }) => {
    const isOnCat = viewport.width > viewport.height;
    headerRef.current!.style.setProperty('--shade', isOnCat ? (1 - scene.presence('globe')).toFixed(2) : '1');
  });

  return (
    <header ref={headerRef} className={styles.header} data-no-drag inert={isInert}>
      <a href="#top">{name}</a>
      <nav aria-label="Sections">
        {SECTIONS.map(({ label, href }) => (
          <a key={href} href={href}>
            {label}
          </a>
        ))}
      </nav>
    </header>
  );
}
