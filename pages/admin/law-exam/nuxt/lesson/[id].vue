<script setup>
import { applyLessonGuides } from '~/lib/lesson-guides/apply';
import { nuxtGuides } from '~/lib/lesson-guides/nuxt';
import { createDefaultNuxtProgress, nuxtLessons, nuxtStages } from '~/lib/nuxt-course';
definePageMeta({ middleware: ['auth', 'law-auth'] });
const course = {
  lessons: applyLessonGuides(nuxtLessons, nuxtGuides), stages: nuxtStages, createDefault: createDefaultNuxtProgress,
  base: '/admin/law-exam/nuxt', shortTitle: 'Nuxt / Vue', logo: '▲', accent: '#34d399',
  editorLabel: 'app.vue / JavaScript', notePlaceholder: '記下今天理解的 JavaScript、Vue 或 Nuxt 觀念……'
};
const progressApi = useNuxtProgress();
</script>
<template><ProgrammingLessonPage :course="course" :progress-api="progressApi" /></template>
