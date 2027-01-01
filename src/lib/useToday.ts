import { useSyncExternalStore } from 'react';

const neverChanges = () => () => undefined;

/** Today as YYYY-MM-DD. The prerendered page uses the day it was built, and the browser corrects it right after. */
export const useToday = (): string =>
  useSyncExternalStore(
    neverChanges,
    () => new Date().toISOString().slice(0, 10),
    () => __BUILD_DATE__,
  );
