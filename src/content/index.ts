import experienceFile from './experience.json';
import { parseExperience, parseProfile, parseProjects } from './parse';
import profileFile from './profile.json';
import projectsFile from './projects.json';

export const experience = parseExperience(experienceFile);
export const profile = parseProfile(profileFile);
export const projects = parseProjects(projectsFile);
