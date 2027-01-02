/** 各語言教材只在開啟該語言時才下載。 */
const loaders = {
  spanish: () => import('./spanish/index.js').then(module => module.spanishCourse),
  french: () => import('./french/index.js').then(module => module.frenchCourse),
  german: () => import('./german/index.js').then(module => module.germanCourse),
  russian: () => import('./russian/index.js').then(module => module.russianCourse),
  korean: () => import('./korean/index.js').then(module => module.koreanCourse)
};

export async function loadLanguageCourse(slug) {
  const key = String(slug);
  return Object.hasOwn(loaders, key) ? loaders[key]() : null;
}
