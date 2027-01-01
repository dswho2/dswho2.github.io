import styles from './Header.module.css';

const SECTIONS = [
  { label: 'Work', href: '#work' },
  { label: 'Projects', href: '#projects' },
  { label: 'Contact', href: '#contact' },
];

export function Header({ name }: { name: string }) {
  return (
    <header className={styles.header} data-no-drag>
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
