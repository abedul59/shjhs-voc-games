import foundation from './foundation.js';
import images from './images.js';
import compose from './compose.js';
import networkStorage from './network-storage.js';
import securityOps from './security-ops.js';
import production from './production.js';

export const containerGuides = { ...foundation, ...images, ...compose, ...networkStorage, ...securityOps, ...production };
