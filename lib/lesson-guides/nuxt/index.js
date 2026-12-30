import app from './app.js';
import javascript from './javascript.js';
import nuxtCore from './nuxt-core.js';
import nuxtServer from './nuxt-server.js';
import projects from './projects.js';
import quality from './quality.js';
import vue from './vue.js';

/** Nuxt／Vue 專區 50 個主題的完整教學，以課程 id 為 key。 */
export const nuxtGuides = { ...javascript, ...vue, ...app, ...nuxtCore, ...nuxtServer, ...quality, ...projects };
