// Writes the text of the page into dist/index.html, so that it shows before any script has loaded, and for visitors,
// search engines and link previews that never run one.
import { readFile, rm, writeFile } from 'node:fs/promises';
import { render } from '../dist-ssr/entry-prerender.js';

const PLACEHOLDER = '<div id="root"></div>';
const page = new URL('../dist/index.html', import.meta.url);

const html = await readFile(page, 'utf8');
if (!html.includes(PLACEHOLDER)) throw new Error('dist/index.html has no empty root element to fill.');
await writeFile(page, html.replace(PLACEHOLDER, () => `<div id="root">${render()}</div>`));
await rm(new URL('../dist-ssr', import.meta.url), { recursive: true });
console.log('Prerendered dist/index.html');
