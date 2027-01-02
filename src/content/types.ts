/** A month, written as year-month: '2026-02'. */
export type Month = `${number}-${number}`;

export interface Profile {
  /** One string per line of the big name on the first screen. */
  name: string[];
  role: string;
  location: string;
  /** Lit on the globe in the About section. */
  coordinates: { latitude: number; longitude: number };
  about: string;
  links: Link[];
  /** The name of a PDF in `public/`. Without one the boat on the first screen does not open. */
  resume?: string;
}

export interface Link {
  label: string;
  /** A full https:// or mailto: address. */
  href: string;
}

/** A layer of rock on the canyon wall. Order does not matter: the page sorts jobs by date. */
export interface Job {
  company: string;
  role: string;
  start: Month;
  /** Leave out for a current job. */
  end?: Month;
  summary: string;
  /** The main tools, separated by commas. Shown below the summary. */
  stack?: string;
  /** Leaves it off the site. It can still be read in the public repository. */
  hidden?: true;
}

/** A star in the galaxy, in the order of the file. */
export interface Project {
  title: string;
  /** What sort of thing it is, in two or three words. */
  kind: string;
  summary: string;
  /** The main tools, separated by commas. Shown below the summary. */
  stack?: string;
  href?: string;
  /** A file name in `src/images/projects/`. Any size or shape: the build crops, resizes and compresses it. */
  image?: string;
  /** The part of the image to keep in view when it is cropped to 16:9. Left to right, then top to bottom. */
  imageFocus?: `${number}% ${number}%`;
  /** Leaves it off the site. It can still be read in the public repository. */
  hidden?: true;
}
