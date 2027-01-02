import { projectImage } from '../content/images';
import type { Project } from '../content/types';
import { OutboundLink } from './OutboundLink';
import styles from './ProjectDetails.module.css';

export function ProjectDetails({ project }: { project: Project }) {
  const { title, kind, summary, stack, href, image, imageFocus = '50% 50%' } = project;
  return (
    <article className={styles.project}>
      {image && (
        // The link below says the same thing, so this one is left out for keyboards and screen readers.
        <OutboundLink className={styles.thumbnail} href={href} tabIndex={-1} aria-hidden="true">
          <img
            srcSet={projectImage(image)}
            sizes="(orientation: portrait) 40vw, 32vw"
            style={{ objectPosition: imageFocus }}
            alt=""
            loading="lazy"
            decoding="async"
          />
        </OutboundLink>
      )}
      <h3>{title}</h3>
      <p className={styles.kind}>{kind}</p>
      <p>{summary}</p>
      {stack && <p className={styles.stack}>{stack}</p>}
      <p className={styles.link}>
        <OutboundLink href={href} aria-label={`View project: ${title}`}>
          View project
        </OutboundLink>
      </p>
    </article>
  );
}
