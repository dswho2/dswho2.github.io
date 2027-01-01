import type { Profile, Project } from '../../content/types';
import type { Timeline } from '../../lib/timeline';
import { CanyonStage } from './CanyonStage';
import { GalaxyStage } from './GalaxyStage';
import { GlobeStage } from './GlobeStage';
import { MapStage } from './MapStage';
import { SeaStage } from './SeaStage';

export interface SceneContent {
  profile: Profile;
  projects: readonly Project[];
  timeline: Timeline;
  /** The address of a picture of the resume, if there is one. */
  resumePage: string | null;
}

/** One stage for each section of the page, by the name in its `data-stage` attribute. */
export const createStages = ({ profile, projects, timeline, resumePage }: SceneContent) => ({
  sea: new SeaStage(resumePage),
  globe: new GlobeStage(profile),
  canyon: new CanyonStage(timeline),
  galaxy: new GalaxyStage(projects.length),
  maps: new MapStage(),
});

export type Stages = ReturnType<typeof createStages>;
export type StageName = keyof Stages;
