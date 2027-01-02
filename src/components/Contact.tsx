import type { Link } from '../content/types';
import type { Resume } from '../content/resume';
import { OutboundLink } from './OutboundLink';
import { ResumeLink } from './ResumeLink';
import { Section } from './Section';
import styles from './Contact.module.css';

interface ContactProps {
  links: Link[];
  resume: Resume | null;
  onOpenResume(): void;
}

export function Contact({ links, resume, onOpenResume }: ContactProps) {
  return (
    <Section stage="maps" id="contact" className={styles.contact} contentClassName={styles.content}>
      <h2 className={styles.heading}>Get in touch</h2>
      <ul className={styles.links}>
        {links.map(({ label, href }) => (
          <li key={href}>
            <OutboundLink href={href}>{label}</OutboundLink>
          </li>
        ))}
        {resume && (
          <li>
            <ResumeLink resume={resume} onOpen={onOpenResume} />
          </li>
        )}
      </ul>
    </Section>
  );
}
