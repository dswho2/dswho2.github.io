import type { AnchorHTMLAttributes } from 'react';

/** A link away from the site. Web pages open in a new tab, mail addresses in the mail program. */
export function OutboundLink({ href, ...rest }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string | undefined }) {
  const tab = /^https?:/.test(href ?? '') ? { target: '_blank', rel: 'noopener noreferrer' } : {};
  return <a {...rest} {...tab} href={href} />;
}
