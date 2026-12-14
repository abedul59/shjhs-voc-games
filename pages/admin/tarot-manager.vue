<script setup>
definePageMeta({ middleware: 'auth' });
import { ref, onMounted, computed, watch } from 'vue';
import { gradeFromClass, schoolGrades } from '~/lib/grade-access-settings';

const supabase = useSupabaseClient();
const students = ref([]);
const auth = useCookie('teacher_auth');
const admin = useCookie('isAdmin');
const { options: specialClasses, load: loadSpecialClasses, members: specialClassMembers } =
  useSpecialClassOptions(() => auth.value?.classes || [], () => admin.value === 'superadmin' || admin.value === true);
const specialMembers = ref(new Set());
const specialFilterError = ref('');

const selectedStudent = ref(null);
const selectedGrade = ref('7');
const selectionMode = ref('class');
const selectedClass = ref('');
watch(selectedClass, async (key, _, onCleanup) => {
  let active = true;
  onCleanup(() => { active = false; });
  specialMembers.value = new Set();
  specialFilterError.value = '';
  if (!key.startsWith('SPECIAL:')) return;
  try {
    const ids = await specialClassMembers(key);
    if (active) specialMembers.value = new Set(ids);
  } catch (error) {
    if (active) specialFilterError.value = error.message;
  }
});
const studentNumberQuery = ref('');
const classOptions = computed(() => [...new Set(students.value
  .filter(student => (gradeFromClass(student.class_name) || 'other') === selectedGrade.value)
  .map(student => String(student.class_name || '')).filter(Boolean))]
  .sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true })));
const visibleStudents = computed(() => {
  if (selectionMode.value === 'number') {
    const query = studentNumberQuery.value.trim().toLowerCase();
    if (!query) return [];
    return students.value.filter(student => [student.school_student_id, student.student_id]
      .some(number => String(number || '').toLowerCase().includes(query))).slice(0, 30);
  }
  if (!selectedClass.value) return [];
  if (selectedClass.value.startsWith('SPECIAL:')) return students.value.filter(student => specialMembers.value.has(student.id));
  return students.value.filter(student => String(student.class_name || '') === selectedClass.value
    && (gradeFromClass(student.class_name) || 'other') === selectedGrade.value);
});
const chooseGrade = grade => {
  selectedGrade.value = grade;
  selectedClass.value = '';
  selectedStudent.value = null;
};
const chooseMode = mode => {
  selectionMode.value = mode;
  selectedStudent.value = null;
};

// 🌟 版本與卡包切換
const adminActiveVersion = ref('翰林'); // '翰林' 或 '康軒'
const adminActiveSet = ref('1'); // 根據版本，可能是 '1', '2', '3' 或 '1k', '2k', '3k', '4k'

const manualUnlocks1 = ref([]);
const manualUnlocks2 = ref([]);
const manualUnlocks3 = ref([]);
const manualUnlocks1k = ref([]); // 🌟 康軒第一套
const manualUnlocks2k = ref([]); // 🌟 康軒第二套
const manualUnlocks3k = ref([]); // 🌟 康軒第三套
const manualUnlocks4k = ref([]); // 🌟 康軒第四套

const newWordInput = ref('');
const isSaving = ref(false);

// 🌟 塔羅牌全域規則設定
const gradeRules = ref({ '7': { count: 10, score: 60 }, '8': { count: 10, score: 60 }, '9': { count: 10, score: 60 } });
const currentRule = computed(() => gradeRules.value[selectedGrade.value]);
const isSavingRules = ref(false);

onMounted(async () => {
  await loadSpecialClasses();
  const { data: sysData } = await supabase.from('system_settings').select('*').eq('id', 1).single();
  if (sysData) {
    gradeRules.value = Object.fromEntries(schoolGrades.map(grade => [grade, {
      count: sysData.tarot_grade_rules?.[grade]?.count ?? sysData.tarot_unlock_count ?? 10,
      score: sysData.tarot_grade_rules?.[grade]?.score ?? sysData.tarot_unlock_score ?? 60
    }]));
  }
  const roster = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await supabase.from('students').select('*').order('student_id').range(offset, offset + 999);
    if (error || !data?.length) break;
    roster.push(...data);
    if (data.length < 1000) break;
  }
  students.value = roster.sort((a, b) => String(a.class_name).localeCompare(String(b.class_name), 'zh-Hant', { numeric: true }) || Number(a.seat_number) - Number(b.seat_number));
});

const saveRules = async () => {
  if (schoolGrades.some(grade => !Number.isInteger(Number(gradeRules.value[grade].count)) || Number(gradeRules.value[grade].count) < 1 || Number(gradeRules.value[grade].score) < 0)) {
    alert('請填入至少 1 次遊戲及非負的達標分數。');
    return;
  }
  isSavingRules.value = true;
  const { error } = await supabase.from('system_settings').update({ tarot_grade_rules: gradeRules.value }).eq('id', 1);
  isSavingRules.value = false;
  alert(error ? `儲存失敗：${error.message}` : '✅ 三個年級的解鎖規則已更新！');
};

const selectStudent = (student) => {
  selectedStudent.value = student;
  if (selectionMode.value === 'number') selectedClass.value = '';
  selectedGrade.value = gradeFromClass(student.class_name) || 'other';
  manualUnlocks1.value = student.unlocked_tarot || [];
  manualUnlocks2.value = student.unlocked_tarot_2 || [];
  manualUnlocks3.value = student.unlocked_tarot_3 || [];
  manualUnlocks1k.value = student.unlocked_tarot_1k || [];
  manualUnlocks2k.value = student.unlocked_tarot_2k || [];
  manualUnlocks3k.value = student.unlocked_tarot_3k || [];
  manualUnlocks4k.value = student.unlocked_tarot_4k || [];
  newWordInput.value = '';
};

// 🌟 動態切換版本時，自動跳轉到對應的預設套牌
const setVersion = (version) => {
    adminActiveVersion.value = version;
    if (version === '翰林') adminActiveSet.value = '1';
    if (version === '康軒') adminActiveSet.value = '1k';
};

const currentUnlocks = computed(() => {
  if (adminActiveSet.value === '1') return manualUnlocks1.value;
  if (adminActiveSet.value === '2') return manualUnlocks2.value;
  if (adminActiveSet.value === '3') return manualUnlocks3.value;
  if (adminActiveSet.value === '1k') return manualUnlocks1k.value;
  if (adminActiveSet.value === '2k') return manualUnlocks2k.value;
  if (adminActiveSet.value === '3k') return manualUnlocks3k.value;
  if (adminActiveSet.value === '4k') return manualUnlocks4k.value;
  return [];
});

const addWord = async () => {
  const word = newWordInput.value.trim().toLowerCase();
  if (!word || currentUnlocks.value.includes(word)) return;
  
  if (adminActiveSet.value === '1') manualUnlocks1.value.push(word);
  else if (adminActiveSet.value === '2') manualUnlocks2.value.push(word);
  else if (adminActiveSet.value === '3') manualUnlocks3.value.push(word);
  else if (adminActiveSet.value === '1k') manualUnlocks1k.value.push(word);
  else if (adminActiveSet.value === '2k') manualUnlocks2k.value.push(word);
  else if (adminActiveSet.value === '3k') manualUnlocks3k.value.push(word);
  else if (adminActiveSet.value === '4k') manualUnlocks4k.value.push(word);
  
  newWordInput.value = '';
  await saveToSupabase();
};

const removeWord = async (index) => {
  if (adminActiveSet.value === '1') manualUnlocks1.value.splice(index, 1);
  else if (adminActiveSet.value === '2') manualUnlocks2.value.splice(index, 1);
  else if (adminActiveSet.value === '3') manualUnlocks3.value.splice(index, 1);
  else if (adminActiveSet.value === '1k') manualUnlocks1k.value.splice(index, 1);
  else if (adminActiveSet.value === '2k') manualUnlocks2k.value.splice(index, 1);
  else if (adminActiveSet.value === '3k') manualUnlocks3k.value.splice(index, 1);
  else if (adminActiveSet.value === '4k') manualUnlocks4k.value.splice(index, 1);
  await saveToSupabase();
};

const saveToSupabase = async () => {
  isSaving.value = true;
  const payload = { 
    unlocked_tarot: manualUnlocks1.value,
    unlocked_tarot_2: manualUnlocks2.value,
    unlocked_tarot_3: manualUnlocks3.value,
    unlocked_tarot_1k: manualUnlocks1k.value,
    unlocked_tarot_2k: manualUnlocks2k.value,
    unlocked_tarot_3k: manualUnlocks3k.value,
    unlocked_tarot_4k: manualUnlocks4k.value
  };
  
  await supabase.from('students').update(payload).eq('student_id', selectedStudent.value.student_id);
  
  const sIndex = students.value.findIndex(s => s.student_id === selectedStudent.value.student_id);
  if (sIndex !== -1) {
    students.value[sIndex] = { ...students.value[sIndex], ...payload };
  }
  setTimeout(() => isSaving.value = false, 500);
};
</script>

<template>
  <div class="admin-tarot-container">
    <div class="header">
      <h1>🔮 塔羅牌後台管理中心</h1>
      <NuxtLink to="/admin" class="back-btn">返回後台首頁</NuxtLink>
    </div>

    <div class="rules-panel">
      <h3>⚙️ 塔羅牌解鎖規則（分年級）</h3>
      <div class="grade-tabs"><button v-for="grade in [...schoolGrades, 'other']" :key="grade" type="button" :class="{ active: selectedGrade === grade }" @click="chooseGrade(grade)">{{ grade === 'other' ? '其他班級' : `${grade} 年級` }}</button></div>
      <div v-if="selectedGrade !== 'other'" class="rules-inputs">
        <label>需玩滿 <input type="number" v-model.number="currentRule.count" class="rule-input" min="1"/> 次</label>
        <label>且每次分數需 ≥ <input type="number" v-model.number="currentRule.score" class="rule-input" min="0"/> 分</label>
        <button @click="saveRules" class="save-rule-btn">{{ isSavingRules ? '儲存中...' : '儲存規則' }}</button>
      </div>
      <p v-else>其他班級沿用原本的全站解鎖規則；下方仍可編輯個別學生的卡片。</p>
    </div>

    <div class="layout">
      <div class="student-list">
        <h3>選擇學生預覽圖鑑</h3>
        <div class="search-modes"><button type="button" :class="{ active: selectionMode === 'class' }" @click="chooseMode('class')">依年級、班級</button><button type="button" :class="{ active: selectionMode === 'number' }" @click="chooseMode('number')">依學號</button></div>
        <label v-if="selectionMode === 'class'" class="student-filter">{{ selectedGrade === 'other' ? '其他班級' : `${selectedGrade} 年級` }}班級<select v-model="selectedClass" @change="selectedStudent = null"><option value="">請選擇班級</option><option v-for="className in classOptions" :key="className" :value="className">{{ className }} 班</option><option v-for="group in specialClasses.filter(group => group.grade === selectedGrade)" :key="group.value" :value="group.value">{{ group.label }}</option></select></label>
        <label v-else class="student-filter">正式學號或遊戲帳號<input v-model.trim="studentNumberQuery" type="search" inputmode="numeric" autocomplete="off" placeholder="輸入學號或遊戲帳號" @input="selectedStudent = null"></label>
        <p v-if="specialFilterError" role="alert">{{ specialFilterError }}</p>
        <p v-if="selectionMode === 'number' && studentNumberQuery && visibleStudents.length === 30" class="filter-hint">目前顯示前 30 筆，請輸入更完整的學號。</p>
        <div 
          v-for="student in visibleStudents" :key="student.id" class="student-item"
          :class="{ active: selectedStudent?.id === student.id }" @click="selectStudent(student)"
        >
          <strong>{{ student.class_name }} 班 {{ student.seat_number }} 號　{{ student.real_name }}</strong>
          <small>正式學號：{{ student.school_student_id || '未設定' }} · 遊戲帳號：{{ student.student_id }}</small>
        </div>
        <p v-if="!visibleStudents.length" class="filter-hint">{{ selectionMode === 'class' ? '請先選擇班級。' : studentNumberQuery ? '找不到符合的學號。' : '請輸入學號或遊戲帳號。' }}</p>
      </div>

      <div class="editor-panel" v-if="selectedStudent">
        <div class="panel-header">
          <h2>編輯 {{ selectedStudent.real_name }} 的解鎖紀錄</h2>
          <a :href="`/tarot?student_id=${selectedStudent.student_id}`" target="_blank" class="preview-btn">
            👁️ 預覽該學生的圖鑑
          </a>
        </div>

        <div class="version-tabs">
            <button :class="['version-btn', { active: adminActiveVersion === '翰林' }]" @click="setVersion('翰林')">📘 翰林版 / 其他</button>
            <button :class="['version-btn', { active: adminActiveVersion === '康軒' }]" @click="setVersion('康軒')">📗 康軒版專屬</button>
        </div>

        <div class="admin-tabs" v-if="adminActiveVersion === '翰林'">
          <button :class="['admin-tab-btn', { active: adminActiveSet === '1' }]" @click="adminActiveSet = '1'">🌙 經典 (1)</button>
          <button :class="['admin-tab-btn', { active: adminActiveSet === '2' }]" @click="adminActiveSet = '2'">✨ 幻境 (2)</button>
          <button :class="['admin-tab-btn', { active: adminActiveSet === '3' }]" @click="adminActiveSet = '3'">🔥 第三彈 (3)</button> 
        </div>

        <div class="admin-tabs" v-if="adminActiveVersion === '康軒'">
          <button :class="['admin-tab-btn', { active: adminActiveSet === '1k' }]" @click="adminActiveSet = '1k'">🌙 第一彈 (1k)</button>
          <button :class="['admin-tab-btn', { active: adminActiveSet === '2k' }]" @click="adminActiveSet = '2k'">✨ 第二彈 (2k)</button>
          <button :class="['admin-tab-btn', { active: adminActiveSet === '3k' }]" @click="adminActiveSet = '3k'">🔥 第三彈 (3k)</button> 
          <button :class="['admin-tab-btn', { active: adminActiveSet === '4k' }]" @click="adminActiveSet = '4k'">⚡ 第四彈 (4k)</button> 
        </div>

        <div class="add-box">
          <input v-model="newWordInput" @keyup.enter="addWord" :placeholder="`輸入單字贈送至【${adminActiveSet}】`" class="word-input" />
          <button @click="addWord" class="add-btn">➕ 贈送卡片</button>
          <span v-if="isSaving" class="saving-text">儲存中...</span>
        </div>

        <div class="unlocked-list">
          <div v-for="(word, index) in currentUnlocks" :key="index" class="word-tag">
            {{ word }}
            <a 
              :href="`/tarot?student_id=${selectedStudent.student_id}&reveal_word=${word}&set=${adminActiveSet}`" 
              target="_blank" 
              class="mini-preview-btn"
              title="預覽此卡解鎖動畫"
            >
              👁️
            </a>
            <button @click="removeWord(index)" class="del-btn">✖</button>
          </div>
          <div v-if="currentUnlocks.length === 0" class="empty-text">目前此卡包沒有手動贈送的卡片</div>
        </div>
      </div>
      
      <div v-else class="editor-panel empty-state">👈 請先從左側選擇一位學生</div>
    </div>
  </div>
</template>

<style scoped>
.grade-tabs{display:flex;gap:8px;margin:12px 0}.grade-tabs button{padding:8px 20px;border:1px solid #0277bd;border-radius:6px;background:white;cursor:pointer}.grade-tabs button.active{background:#0277bd;color:white}
.rules-panel { background: #e3f2fd; border: 2px solid #90caf9; padding: 15px 20px; border-radius: 8px; margin-bottom: 20px; }
.rules-panel h3 { margin: 0 0 10px 0; color: #0277bd; }
.rules-inputs { display: flex; gap: 20px; align-items: center; flex-wrap: wrap; font-weight: bold; }
.rule-input { width: 60px; padding: 5px; font-size: 1.1rem; text-align: center; border-radius: 4px; border: 1px solid #ccc; font-weight: bold;}
.save-rule-btn { background: #0288d1; color: white; border: none; padding: 8px 15px; border-radius: 6px; font-weight: bold; cursor: pointer; transition: 0.2s; }
.save-rule-btn:hover { background: #01579b; }
.mini-preview-btn { text-decoration: none; font-size: 1rem; margin: 0 5px; cursor: pointer; filter: grayscale(1); }
.mini-preview-btn:hover { filter: grayscale(0); transform: scale(1.2); }

.admin-tarot-container { padding: 20px; max-width: 1200px; margin: 0 auto; color: #333;}
.header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 20px; padding-bottom: 10px; border-bottom: 2px solid #ccc; }
.back-btn { background: #eee; padding: 8px 15px; text-decoration: none; color: #333; border-radius: 6px; font-weight: bold; border: 1px solid #ccc;}
.layout { display: flex; gap: 20px; height: 75vh; }
.student-list { flex: 1; background: #f9f9f9; border: 1px solid #ddd; border-radius: 8px; overflow-y: auto; padding: 10px; }
.search-modes{display:flex;gap:6px;margin-bottom:10px}.search-modes button{flex:1;padding:8px;border:1px solid #0277bd;border-radius:6px;background:#fff;cursor:pointer}.search-modes button.active{background:#0277bd;color:#fff}.student-filter{display:grid;gap:6px;margin-bottom:10px;font-weight:700}.student-filter input,.student-filter select{width:100%;box-sizing:border-box;padding:9px;border:1px solid #aaa;border-radius:6px;font:inherit}.filter-hint{color:#64748b;font-size:.9rem}.student-item strong,.student-item small{display:block}.student-item small{margin-top:4px;font-size:.78rem}
.student-item { padding: 12px; border-bottom: 1px solid #eee; cursor: pointer; border-radius: 4px; transition: background 0.2s; }
.student-item:hover { background: #eef; }
.student-item.active { background: #4a90e2; color: white; font-weight: bold; }
.editor-panel { flex: 2; background: white; border: 1px solid #ddd; border-radius: 8px; padding: 20px; display: flex; flex-direction: column; }
.empty-state { justify-content: center; align-items: center; font-size: 1.5rem; color: #999; }
.panel-header { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; }
.panel-header h2 { margin: 0; }
.preview-btn { background: #28a745; color: white; padding: 8px 15px; text-decoration: none; border-radius: 6px; font-weight: bold; display: flex; align-items: center; gap: 5px;}

/* 🌟 版本切換 Tabs */
.version-tabs { display: flex; gap: 10px; margin-bottom: 10px; }
.version-btn { padding: 8px 20px; border: 2px solid transparent; background: #e0e0e0; color: #333; border-radius: 6px; font-weight: bold; cursor: pointer; transition: 0.2s;}
.version-btn.active { border-color: #333; background: #fff; box-shadow: 0 4px 0 #333; transform: translateY(-4px);}

/* 🌟 卡包切換 Tabs */
.admin-tabs { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 20px; border-bottom: 2px solid #eee; padding-bottom: 15px;}
.admin-tab-btn { padding: 8px 16px; border: none; background: #f0f0f0; color: #555; border-radius: 6px; font-weight: bold; cursor: pointer; transition: 0.2s; }
.admin-tab-btn.active { background: #007bff; color: white; }

.add-box { display: flex; gap: 10px; margin-bottom: 20px; align-items: center; }
.word-input { flex: 1; padding: 10px; font-size: 1.1rem; border: 1px solid #ccc; border-radius: 6px; }
.add-btn { background: #007bff; color: white; border: none; padding: 10px 20px; border-radius: 6px; font-weight: bold; cursor: pointer; }
.saving-text { color: #28a745; font-weight: bold; font-size: 0.9rem; }
.unlocked-list { display: flex; flex-wrap: wrap; gap: 10px; align-items: flex-start; }
.word-tag { background: #e2e3e5; padding: 8px 15px; border-radius: 20px; display: flex; align-items: center; gap: 8px; font-size: 1.1rem; font-weight: bold; border: 1px solid #ccc;}
.del-btn { background: none; border: none; color: #dc3545; font-size: 1.2rem; cursor: pointer; font-weight: bold; padding: 0;}
.empty-text { color: #999; font-style: italic; width: 100%; text-align: center; margin-top: 20px;}
@media(max-width:750px){.layout{display:block;height:auto}.student-list{max-height:340px;margin-bottom:16px}.panel-header{display:block}.preview-btn{display:inline-flex;margin-top:10px}.grade-tabs{flex-wrap:wrap}}
</style>
