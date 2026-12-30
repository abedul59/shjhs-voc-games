<script setup>
import { applyLessonGuides } from '~/lib/lesson-guides/apply';
import { svelteGuides } from '~/lib/lesson-guides/svelte';
import { createDefaultSvelteProgress, svelteLessons, svelteStages } from '~/lib/svelte-course';
definePageMeta({ middleware: ['auth', 'law-auth'] });
const course = {
  lessons: applyLessonGuides(svelteLessons, svelteGuides), stages: svelteStages, createDefault: createDefaultSvelteProgress,
  base: '/admin/law-exam/svelte', shortTitle: 'Svelte / SvelteKit', logo: 'S', accent: '#ff6a3d',
  editorLabel: '+page.svelte / +page.server.js', notePlaceholder: '記下今天理解的 Svelte、Runes 或 SvelteKit 觀念……'
};
const progressApi = useSvelteProgress();
</script>
<template><ProgrammingLessonPage :course="course" :progress-api="progressApi" /></template>
