import advanced from './advanced.js';
import foundation from './foundation.js';
import language from './language.js';
import projects from './projects.js';
import quality from './quality.js';
import web from './web.js';

/** C#／.NET 專區 50 個主題的完整教學，以課程 id 為 key。 */
export const csharpGuides = { ...foundation, ...language, ...advanced, ...web, ...quality, ...projects };
