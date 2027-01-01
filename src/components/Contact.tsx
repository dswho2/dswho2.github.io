import type { Link } from '../content/types';
import { Section } from './Section';
import styles from './Contact.module.css';

export function Contact({ links }: { links: Link[] }) {
  return (
    <Section stage="maps" id="contact" className={styles.contact} contentClassName={styles.content}>
      <h2 className={styles.heading}>Get in touch</h2>
      <ul className={styles.links}>
        {links.map(({ label, href }) => (
          <li key={href}>
            <a href={href}>{label}</a>
          </li>
        ))}
      </ul>
    </Section>
  );
}
