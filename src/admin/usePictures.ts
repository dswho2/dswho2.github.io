import { useState } from 'react';

interface Picture {
  file: Blob;
  url: string;
}

/** Pictures chosen in this session, by file name. They stay until the page closes, so that every change can be undone. */
export function usePictures() {
  const [pictures, setPictures] = useState<ReadonlyMap<string, Picture>>(new Map());
  return {
    files: new Map([...pictures].map(([name, { file }]) => [name, file])),
    urlOf: (name: string) => pictures.get(name)?.url,
    add: (name: string, file: Blob) => {
      if (pictures.has(name)) return;
      const picture = { file, url: URL.createObjectURL(file) };
      setPictures((current) => new Map(current).set(name, picture));
    },
  };
}
