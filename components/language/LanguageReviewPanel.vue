<script setup>
import { computed } from 'vue';
import { isDue, isLessonDue, isMistake } from '~/lib/language/review';

const props = defineProps({ course: { type: Object, required: true }, progress: { type: Object, required: true } });
const words = computed(() => props.progress.words || {});
const dueWords = computed(() => props.course.vocabulary.filter(word => isDue(words.value, word.term)).length);
const mistakes = computed(() => props.course.vocabulary.filter(word => isMistake(words.value, word.term)).length);
const practised = computed(() => props.course.vocabulary.filter(word => words.value[word.term]?.r).length);
const dueLessons = computed(() => props.course.lessons.filter(item => isLessonDue(props.progress.lessons[item.id])));
</script>

<template>
  <section class="review-panel">
    <h2>今天的複習</h2>
    <div class="cards">
      <NuxtLink :to="`${course.base}/games?mode=due`"><small>到期單字</small><strong>{{ dueWords }}</strong></NuxtLink>
      <NuxtLink :to="`${course.base}/games?mode=mistakes`"><small>錯題本</small><strong>{{ mistakes }}</strong></NuxtLink>
      <div><small>已答對過的單字</small><strong>{{ practised }}<em>/{{ course.vocabulary.length }}</em></strong></div>
      <div><small>到期課程</small><strong>{{ dueLessons.length }}</strong></div>
    </div>
    <p v-if="dueLessons.length" class="lessons">該複習的課：<NuxtLink v-for="item in dueLessons.slice(0, 6)" :key="item.id" :to="`${course.base}/lesson/${item.id}`">{{ item.order }}. {{ item.title }}</NuxtLink></p>
    <p v-else class="lessons">課程標記「已掌握」後，會在 1、3、7、16、35、70 天後提醒複習；單字依答題結果自動安排。</p>
  </section>
</template>

<style scoped>
.review-panel{max-width:1160px;margin:0 auto 46px;padding:26px 30px;box-sizing:border-box;border:1px solid #e1e3ec;border-radius:22px;background:#fff}
h2{margin:0 0 16px;font-size:26px}
.cards{display:grid;grid-template-columns:repeat(4,1fr);gap:12px}
.cards>*{padding:16px;border:1px solid #e5e7eb;border-radius:14px;color:inherit;text-decoration:none}
.cards a{border-color:var(--accent)}.cards a:hover{background:#f8fafc}
small{display:block;color:#5b6070;font-weight:800}strong{font-size:30px}em{font-size:14px;color:#6b7080;font-style:normal}
.lessons{margin:16px 0 0;color:#4b5563;line-height:2.2}
.lessons a{margin-right:8px;padding:5px 10px;border-radius:8px;background:#f3f4f6;color:#1f2937;text-decoration:none;font-weight:700}
@media(max-width:700px){.review-panel{padding:20px}.cards{grid-template-columns:1fr 1fr}}
</style>
