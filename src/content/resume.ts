import page from 'virtual:resume-page';
import { profile } from '.';

export interface Resume {
  /** The PDF to download. */
  href: string;
  page: { src: string; width: number; height: number };
}

export const resume: Resume | null = profile.resume && page ? { href: profile.resume, page } : null;
