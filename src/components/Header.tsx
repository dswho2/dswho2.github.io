import styles from './Header.module.css';

const SECTIONS = [
  { label: 'About', href: '#about' },
  { label: 'Work', href: '#work' },
  { label: 'Projects', href: '#projects' },
  { label: 'Contact', href: '#contact' },
];

export function Header({ name, isInert }: { name: string; isInert: boolean }) {
  return (
    <header className={styles.header} data-no-drag inert={isInert}>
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
