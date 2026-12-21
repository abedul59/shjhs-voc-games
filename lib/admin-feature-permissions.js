export const adminFeatureGroups = [
  {
    id: 'reports',
    label: '📊 學習報表與監控',
    features: [
      { id: 'verb-mastery', label: '動詞變化精熟度分析', path: '/admin/verb-mastery' },
      { id: 'records', label: '紀錄報表', path: '/admin/records' },
      { id: 'stats', label: '對錯分析', path: '/admin/stats', aliases: ['/admin/student-vocabulary-mastery'], aliasLabels: { '/admin/student-vocabulary-mastery': '學生診斷簿預覽（單字、文法、動詞）' } },
      { id: 'leaderboard', label: '英雄榜', path: '/admin/leaderboard' },
      { id: 'grammar-stats', label: '學生文法答題分析', path: '/admin/grammar-stats' },
      { id: 'exam-stats', label: '會考單題數據分析', path: '/admin/exam-stats' },
      { id: 'exam-stats2', label: '會考題組數據分析', path: '/admin/exam-stats2' },
      {
        id: 'live-activity',
        label: '學生動態與專注監控',
        path: '/admin/live-activity',
        aliases: ['/admin/focus-monitor']
      },
      { id: 'student-logs', label: '學生足跡', path: '/admin/student-logs' },
      { id: 'logs', label: '登入紀錄', path: '/admin/logs' },
      { id: 'teacher-logs', label: '教師足跡追蹤', path: '/admin/teacher-logs' }
    ]
  },
  {
    id: 'exams',
    label: '📚 出題與題庫',
    hub: { path: '/admin/automation-engineering', label: '自動化工程' },
    features: [
      { id: 'vocab-exam-generator', label: '單字會考出題器', path: '/admin/vocab-exam-generator' },
      { id: 'makeup-exam-generator', label: '補考出題器', path: '/admin/makeup-exam-generator' },
      { id: 'regular-exam-generator', label: '新化國中段考出題器', path: '/admin/regular-exam-generator' },
      { id: 'guiren-exam-generator', label: '歸仁國中段考出題器', path: '/admin/guiren-exam-generator' },
      { id: 'vocabulary-scope-reviewer', label: '單字範圍審題器', path: '/admin/vocabulary-scope-reviewer' },
      { id: 'holiday-homework-generator', label: '寒暑假作業出題器', path: '/admin/holiday-homework-generator' },
      { id: 'manage-grammar', label: '文法題庫管理', path: '/admin/manage-grammar' },
      { id: 'import-exam', label: '會考題庫匯入', path: '/admin/import-exam' },
      { id: 'manage-exam', label: '會考單題題庫管理', path: '/admin/manage-exam' },
      { id: 'manage-exam2', label: '會考題組題庫管理', path: '/admin/manage-exam2' }
    ]
  },
  {
    id: 'vocabulary',
    label: '🔤 單字與教學內容',
    hub: { path: '/admin/speaking-management', label: '口說學霸管理', featureIds: ['speakno1-manager', 'speakno2-manager', 'speakno3-manager'] },
    features: [
      { id: 'vocabularies', label: '編輯單字庫', path: '/admin/vocabularies', aliases: ['/admin/vocabulary-version-reviewer'], aliasLabels: { '/admin/vocabulary-version-reviewer': '單字版本差異比對' } },
      { id: 'manage-verbs', label: '不規則動詞管理', path: '/admin/manage-verbs' },
      { id: 'speakno3-manager', label: '口說學霸3（歌單管理）', path: '/admin/speakno3-manager' },
      { id: 'speakno1-manager', label: '口說學霸（分年級句子）', path: '/admin/speakno1-manager' },
      { id: 'speakno2-manager', label: '口說學霸2（文章管理）', path: '/admin/speakno2-manager' },
      { id: 'manage-announcements', label: '公佈欄管理', path: '/admin/manage-announcements' },
      { id: 'categories', label: '前台排版管理', path: '/admin/categories' }
    ]
  },
  {
    id: 'games',
    label: '🎮 遊戲與學生',
    features: [
      { id: 'students', label: '學生名單管理', path: '/admin/students' },
      { id: 'access', label: '遊戲權限與時間管理', path: '/admin/access' },
      { id: 'class-moles', label: '全班打地鼠（開課與監督）', path: '/admin/class-moles' },
      { id: 'class-spell', label: '全班解咒（開課與監督）', path: '/admin/class-spell' },
      { id: 'game-unlocks', label: '班級遊戲達標解鎖', path: '/admin/game-unlocks' },
      { id: 'tarot-manager', label: '塔羅牌手動發放', path: '/admin/tarot-manager' },
      { id: 'tenchi-manager', label: '吞食天地兵法庫', path: '/admin/tenchi-manager' },
      { id: 'alchemy-characters', label: '鍊金工房角色管理', path: '/admin/alchemy-characters' }
    ]
  }
];

export const adminFeatureCatalog = adminFeatureGroups.flatMap(group => group.features);
export const teacherFeatureSelectionMarker = 'granular-exam-tools-v2';
export const adminHubFeatureIds = group => group.hub?.featureIds || group.features.map(feature => feature.id);
export const adminFeatureLinks = feature => [
  { id: feature.id, path: feature.path, label: feature.label },
  ...(feature.aliases || []).filter(path => feature.aliasLabels?.[path])
    .map(path => ({ id: feature.id, path, label: feature.aliasLabels[path] }))
];

// 保留既有教師後台原本看得到的功能，避免上線後突然失去既有權限。
export const defaultTeacherFeatureIds = [
  'verb-mastery', 'records', 'stats', 'leaderboard', 'logs', 'student-logs',
  'live-activity', 'class-spell', 'vocab-exam-generator', 'makeup-exam-generator', 'regular-exam-generator', 'vocabulary-scope-reviewer',
  'grammar-stats', 'exam-stats', 'exam-stats2'
];

export const normalizeTeacherFeatureIds = (value, fallback = defaultTeacherFeatureIds) => {
  if (!Array.isArray(value)) return [...fallback];
  const validIds = new Set(adminFeatureCatalog.map(feature => feature.id));
  const compatibleIds = value.map(id => id === 'focus-monitor' ? 'live-activity' : id);
  return [...new Set(compatibleIds.filter(id => validIds.has(id)))];
};

// 舊設定將兩組出題器各視為一項；首次讀取時沿用原本可使用的工具。
// 儲存時加入標記，之後即可獨立取消其中任一工具。
export const migrateLegacyTeacherFeatureIds = (value, fallback = defaultTeacherFeatureIds) => {
  const features = normalizeTeacherFeatureIds(value, fallback);
  if (!Array.isArray(value) || value.includes(teacherFeatureSelectionMarker)) return features;
  if (features.includes('vocab-exam-generator')) features.push('makeup-exam-generator');
  if (features.includes('regular-exam-generator')) features.push('vocabulary-scope-reviewer');
  return [...new Set(features)];
};

export const findAdminFeatureByPath = (path = '') => adminFeatureCatalog.find(feature => (
  path === feature.path
  || path.startsWith(`${feature.path}/`)
  || feature.aliases?.some(alias => path === alias || path.startsWith(`${alias}/`))
));

export const canTeacherUseAdminPath = (path, featureIds) => {
  if (path === '/admin' || path === '/admin/') return true;
  const hubGroup = adminFeatureGroups.find(group => group.hub && (path === group.hub.path || path === `${group.hub.path}/`));
  if (hubGroup) return adminHubFeatureIds(hubGroup).some(id => normalizeTeacherFeatureIds(featureIds).includes(id));
  const feature = findAdminFeatureByPath(path);
  if (!feature) return false;
  return normalizeTeacherFeatureIds(featureIds).includes(feature.id);
};
