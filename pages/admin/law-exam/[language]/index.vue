<script setup>
import LanguageReviewPanel from '~/components/language/LanguageReviewPanel.vue';
import { loadLanguageCourse } from '~/lib/language';
definePageMeta({ middleware: ['auth', 'law-auth'] });
const route = useRoute();
const data = await loadLanguageCourse(route.params.language);
if (!data) throw createError({ statusCode: 404, statusMessage: '找不到私人語言課程' });
const course = {
  ...data, eyebrow: `PRIVATE ${data.nativeName.toUpperCase()}`, primary: data.nativeName, secondaryTitle: `/ ${data.name}`,
  lead: `100 堂從 A1 到 C2 的私人${data.name}課程，整合發音、文法、情境會話、閱讀、寫作與單字遊戲。`,
  roadmap: `從零開始到${data.name}高階精準表達`,
  roadmapSummary: data.complete ? `八大階段、100 堂課、${data.vocabulary.length.toLocaleString()} 個附例句的單字。` : `八大階段、100 堂課。本語言的教材尚在逐課重寫，目前詞庫為 ${data.vocabulary.length} 個基礎單字。`,
  syncCopy: '課程進度、練習答案、錯題本、遊戲成績與私人筆記會同步至資料庫，可跨裝置繼續學習。',
  secondaryAction: { to: `${data.base}/games`, label: `進入${data.name}單字遊戲` }
};
const progressApi = usePrivateLanguageProgress(data);
</script>
<template>
  <ProgrammingCourseOverview :course="course" :progress-api="progressApi">
    <template #before-roadmap="{ progress }"><LanguageReviewPanel :course="data" :progress="progress" /></template>
  </ProgrammingCourseOverview>
</template>
