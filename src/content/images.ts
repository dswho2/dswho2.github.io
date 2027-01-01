/** Every image in the folder, resized and compressed by the build. Keys are file names. */
const sources = import.meta.glob<string>('../images/projects/*.{png,jpg,jpeg,webp}', {
  eager: true,
  import: 'default',
  query: { w: '480;960', format: 'webp', quality: '80', as: 'srcset' },
});

const byName = new Map(Object.entries(sources).map(([path, srcSet]) => [path.split('/').at(-1)!, srcSet]));

export function projectImage(name: string): string {
  const srcSet = byName.get(name);
  if (!srcSet) throw new Error(`There is no image called "${name}" in src/images/projects.`);
  return srcSet;
}
