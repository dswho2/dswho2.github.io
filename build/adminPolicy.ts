import type { Plugin } from 'vite';

const POLICY = [
  "default-src 'none'",
  "script-src 'self'",
  "style-src 'self'",
  "font-src 'self' data:",
  "img-src 'self' blob: data: https://raw.githubusercontent.com",
  'connect-src https://api.github.com',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ');

/**
 * The admin page holds a key to the repository, so the browser may only run this site's own scripts there and may only
 * talk to GitHub. The development server needs more than that, so this applies to builds.
 */
export function adminPolicy(): Plugin {
  return {
    name: 'admin-policy',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(html, { path }) {
        if (!path.includes('admin/')) return html;
        const tag = `<meta http-equiv="Content-Security-Policy" content="${POLICY}" />`;
        // Before anything that loads a file, because the policy only covers what comes after it.
        return html.replace('<meta charset="utf-8" />', (charset) => `${charset}\n    ${tag}`);
      },
    },
  };
}
