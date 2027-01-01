import experienceFile from './experience.json';
import { parseExperience, parseProfile, parseProjects } from './parse';
import profileFile from './profile.json';
import projectsFile from './projects.json';

const isShown = ({ hidden }: { hidden?: true }) => !hidden;

export const experience = parseExperience(experienceFile).filter(isShown);
export const profile = parseProfile(profileFile);
export const projects = parseProjects(projectsFile).filter(isShown);
