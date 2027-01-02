/** 各語言教材只在開啟該語言時才下載。 */
const loaders = {
  spanish: () => import('./spanish/index.js').then(module => module.spanishCourse),
  french: () => import('./french/index.js').then(module => module.frenchCourse),
  german: () => import('./german/index.js').then(module => module.germanCourse),
  korean: () => import('./korean/index.js').then(module => module.koreanCourse)
};

export async function loadLanguageCourse(slug) {
  const key = String(slug);
  if (Object.hasOwn(loaders, key)) return loaders[key]();
  return (await import('../private-language-courses.js')).getPrivateLanguageCourse(key);
}
