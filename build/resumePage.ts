import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import sharp from 'sharp';
import type { Plugin } from 'vite';

const ID = 'virtual:resume-page';
const PAGE_HEIGHT = 1650; // pixels: sharp when it fills a large screen, and still a small file

interface PageImage {
  path: string;
  width: number;
  height: number;
}

async function renderFirstPage(pdf: Uint8Array): Promise<{ image: Buffer; width: number; height: number }> {
  const task = getDocument({ data: pdf, verbosity: 0 });
  const document = await task.promise;
  const page = await document.getPage(1);
  const viewport = page.getViewport({ scale: PAGE_HEIGHT / page.getViewport({ scale: 1 }).height });
  const width = Math.round(viewport.width);
  const height = Math.round(viewport.height);
  const canvas = createCanvas(width, height);
  await page.render({ canvas: canvas as unknown as HTMLCanvasElement, viewport, background: 'white' }).promise;
  await task.destroy();
  return { image: await sharp(canvas.toBuffer('image/png')).webp({ quality: 82 }).toBuffer(), width, height };
}

/**
 * Makes a picture of the first page of the resume, so that a new PDF is all it takes to change the paper boat.
 * `virtual:resume-page` exports the picture, or null when the profile has no resume.
 */
export function resumePage(): Plugin {
  let root = '';

  async function create(): Promise<PageImage | null> {
    const { resume } = JSON.parse(await readFile(resolve(root, 'src/content/profile.json'), 'utf8')) as { resume?: string };
    if (!resume) return null;
    const pdf = await readFile(resolve(root, 'public', resume));
    const name = createHash('sha256').update(pdf).update(String(PAGE_HEIGHT)).digest('hex').slice(0, 12);
    const folder = resolve(root, 'node_modules/.cache/resume-page');
    const path = resolve(folder, `resume-${name}.webp`);
    if (!existsSync(path)) {
      const { image } = await renderFirstPage(new Uint8Array(pdf));
      await mkdir(folder, { recursive: true });
      await writeFile(path, image);
    }
    const { width, height } = await sharp(path).metadata();
    return { path, width, height };
  }

  return {
    name: 'resume-page',
    configResolved: (config) => {
      root = config.root;
    },
    resolveId: (id) => (id === ID ? `\0${ID}` : undefined),
    async load(id) {
      if (id !== `\0${ID}`) return undefined;
      const page = await create();
      if (!page) return 'export default null;';
      const { path, width, height } = page;
      return `import src from ${JSON.stringify(`${path}?url`)};\nexport default ${JSON.stringify({ width, height }).replace('{', '{ src, ')};`;
    },
  };
}
