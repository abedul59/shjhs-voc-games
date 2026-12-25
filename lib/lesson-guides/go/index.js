import advanced from './advanced.js';
import basics from './basics.js';
import concurrency from './concurrency.js';
import engineering from './engineering.js';
import projects from './projects.js';

export const goGuides = { ...basics, ...concurrency, ...engineering, ...advanced, ...projects };
