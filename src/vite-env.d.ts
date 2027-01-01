/// <reference types="vite/client" />

declare const __BUILD_DATE__: string;

declare module 'virtual:resume-page' {
  /** A picture of the first page of the resume, made by `build/resumePage.ts`. */
  const page: { src: string; width: number; height: number } | null;
  export default page;
}
