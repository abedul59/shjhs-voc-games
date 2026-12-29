<script setup>
import { onMounted, ref } from 'vue';
import CustomNoteQuiz from '~/components/admin/CustomNoteQuiz.vue';
import { loadLectureQuestions } from '~/utils/courseNoteImport';

const props = defineProps({ subject: { type: String, default: '' }, topic: { type: String, default: '' } });
const supabase = useSupabaseClient();
const questions = ref([]);
const errorMessage = ref('');
const isLoading = ref(true);

async function load() {
  isLoading.value = true;
  errorMessage.value = '';
  try {
    questions.value = await loadLectureQuestions(supabase, props.subject, props.topic);
  } catch (error) {
    errorMessage.value = '測驗題載入失敗：' + error.message;
  }
  isLoading.value = false;
}
onMounted(load);
</script>

<template>
  <p v-if="isLoading" class="quiz-hint">測驗題載入中...</p>
  <div v-else-if="errorMessage" class="quiz-hint" role="alert"><p>{{ errorMessage }}</p><button @click="load">重新載入</button></div>
  <p v-else-if="!questions.length" class="quiz-hint">尚未新增測驗</p>
  <CustomNoteQuiz v-else :questions="questions" />
</template>

<style scoped>
.quiz-hint { color: #64748b; text-align: center; }
.quiz-hint button { padding: 9px 16px; border: 1px solid var(--theme); border-radius: 8px; background: white; color: var(--theme); font-weight: bold; cursor: pointer; }
</style>
