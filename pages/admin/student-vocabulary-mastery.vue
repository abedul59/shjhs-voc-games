<script setup>
import { computed, onMounted, ref, watch } from 'vue';

definePageMeta({ middleware: 'auth' });

const supabase = useSupabaseClient();
const admin = useCookie('isAdmin');
const teacher = useCookie('teacher_auth');
const students = ref([]);
const loading = ref(true);
const errorMessage = ref('');
const selectedClass = ref('');
const selectedStudentId = ref('');
const selectedReport = ref('vocabulary');

const isSuperAdmin = computed(() => admin.value === true || admin.value === 'superadmin' || teacher.value?.classes?.includes('ALL'));
const allowedClasses = computed(() => Array.isArray(teacher.value?.classes) ? teacher.value.classes.map(String) : []);
const classes = computed(() => [...new Set(students.value.map(student => String(student.class_name || '')).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'zh-Hant', { numeric: true })));
const classStudents = computed(() => students.value.filter(student => String(student.class_name || '') === selectedClass.value));
const selectedStudent = computed(() => classStudents.value.find(student => String(student.student_id) === selectedStudentId.value));

watch(selectedClass, () => { selectedStudentId.value = ''; });

onMounted(async () => {
  try {
    const roster = [];
    for (let offset = 0; ; offset += 1000) {
      let query = supabase.from('students').select('student_id,class_name,seat_number,real_name').order('student_id').range(offset, offset + 999);
      if (!isSuperAdmin.value) {
        if (!allowedClasses.value.length) break;
        query = query.in('class_name', allowedClasses.value);
      }
      const { data, error } = await query;
      if (error) throw error;
      roster.push(...(data || []));
      if (!data || data.length < 1000) break;
    }
    students.value = roster.filter(student => student.student_id && (isSuperAdmin.value || allowedClasses.value.includes(String(student.class_name))));
    selectedClass.value = classes.value[0] || '';
  } catch (error) {
    errorMessage.value = `讀取學生名單失敗：${error.message}`;
  } finally {
    loading.value = false;
  }
});
</script>

<template>
  <main class="preview-page">
    <header class="preview-header">
      <div><h1>📊 學生診斷簿預覽</h1><p>選擇班級和學生，查看與學生端相同的統計及畫面。</p></div>
      <NuxtLink to="/admin">← 返回後台</NuxtLink>
    </header>
    <section class="student-picker" aria-label="選擇預覽學生">
      <label>班級<select v-model="selectedClass" :disabled="loading"><option value="" disabled>請選擇班級</option><option v-for="name in classes" :key="name" :value="name">{{ name }} 班</option></select></label>
      <label>學生<select v-model="selectedStudentId" :disabled="!selectedClass || loading"><option value="">請選擇學生</option><option v-for="student in classStudents" :key="student.student_id" :value="String(student.student_id)">{{ student.seat_number || '—' }} 號　{{ student.real_name || student.student_id }}</option></select></label>
      <p v-if="selectedStudent">目前預覽：{{ selectedStudent.class_name }} 班 {{ selectedStudent.seat_number || '—' }} 號 {{ selectedStudent.real_name || selectedStudent.student_id }}</p>
    </section>
    <p v-if="loading" class="notice">正在載入學生名單……</p>
    <p v-else-if="errorMessage" class="notice error" role="alert">{{ errorMessage }}</p>
    <p v-else-if="!classes.length" class="notice">沒有可預覽的學生。</p>
    <p v-else-if="!selectedStudent" class="notice">選擇一位學生後，即可預覽他的診斷報表。</p>
    <template v-else>
      <nav class="report-tabs" aria-label="選擇診斷報表">
        <button v-for="report in [{ id: 'vocabulary', label: '🌳 我的單字武功祕笈' }, { id: 'grammar', label: '📊 我的文法診斷簿' }, { id: 'verb', label: '📊 我的動詞變化診斷簿' }]" :key="report.id" type="button" :class="{ active: selectedReport === report.id }" @click="selectedReport = report.id">{{ report.label }}</button>
      </nav>
      <StudentVocabularyMasteryReport v-if="selectedReport === 'vocabulary'" :key="selectedStudentId" :student-id="selectedStudentId" back-path="/admin" />
      <StudentGrammarStatsReport v-else-if="selectedReport === 'grammar'" :key="selectedStudentId" :student-id="selectedStudentId" :student-class="selectedClass" back-path="/admin" />
      <StudentVerbStatsReport v-else :key="selectedStudentId" :student-id="selectedStudentId" back-path="/admin" />
    </template>
  </main>
</template>

<style scoped>
.preview-page{min-height:100vh;padding:24px max(18px,calc((100vw - 1100px)/2));box-sizing:border-box;background:#f3f5ec;color:#243127;font-family:system-ui,'Noto Sans TC',sans-serif}.preview-header{display:flex;justify-content:space-between;align-items:center;gap:16px}.preview-header h1{margin:0}.preview-header p{color:#52665a}.preview-header a{color:#264a38;font-weight:800;white-space:nowrap}.student-picker{display:flex;flex-wrap:wrap;gap:12px;padding:18px;margin:18px 0;border:1px solid #c8d8c6;border-radius:16px;background:#fff}.student-picker label{display:grid;gap:6px;flex:1;min-width:180px;font-weight:800}.student-picker select{padding:10px;border:1px solid #94a3b8;border-radius:8px;font:inherit}.student-picker p{width:100%;margin:0;color:#365243;font-weight:700}.notice{padding:18px;border:1px solid #c8d8c6;border-radius:16px;background:#fff}.notice.error{color:#991b1b;border-color:#dc2626}:deep(.mastery-page){min-height:0;padding:0;background:transparent}@media(max-width:700px){.preview-header{display:block}}
.report-tabs{display:flex;flex-wrap:wrap;gap:10px;margin-bottom:16px}.report-tabs button{padding:10px 14px;border:2px solid #365243;border-radius:10px;background:#fff;color:#264a38;font:inherit;font-weight:800;cursor:pointer}.report-tabs button.active{background:#365243;color:#fff}
</style>
