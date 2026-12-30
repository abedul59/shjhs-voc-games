import advanced from './advanced.js';
import app from './app.js';
import basics from './basics.js';
import kit from './kit.js';
import projects from './projects.js';
import quality from './quality.js';

/** Svelte／SvelteKit 專區 50 個主題的完整教學，以課程 id 為 key。 */
export const svelteGuides = { ...basics, ...advanced, ...app, ...kit, ...quality, ...projects };
