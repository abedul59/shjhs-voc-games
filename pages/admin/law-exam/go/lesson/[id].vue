<script setup>
import { createDefaultGoProgress, goLessons, goStages } from '~/lib/go-course';
import { applyLessonGuides } from '~/lib/lesson-guides/apply';
import { goGuides } from '~/lib/lesson-guides/go';
definePageMeta({ middleware: ['auth', 'law-auth'] });
const course = {
  lessons: applyLessonGuides(goLessons, goGuides), stages: goStages, createDefault: createDefaultGoProgress,
  base: '/admin/law-exam/go', shortTitle: 'Go', logo: 'Go', accent: '#67e8f9',
  editorLabel: 'main.go', notePlaceholder: '記下今天理解的 Go 觀念……'
};
const progressApi = useGoProgress();
</script>
<template><ProgrammingLessonPage :course="course" :progress-api="progressApi" /></template>
