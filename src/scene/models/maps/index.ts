/** In the order the contact section cycles through them. */
export const MAP_IDS = ['summonersRift', 'twistedTreeline', 'howlingAbyss'] as const;
export type MapId = (typeof MAP_IDS)[number];
