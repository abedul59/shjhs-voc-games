<script setup>
import { applyLessonGuides } from '~/lib/lesson-guides/apply';
import { phpGuides } from '~/lib/lesson-guides/php';
import { phpLessons, phpStages, createDefaultPhpProgress } from '~/lib/php-course';

definePageMeta({ middleware: ['auth', 'law-auth'] });

const course = {
  lessons: applyLessonGuides(phpLessons, phpGuides),
  stages: phpStages,
  createDefault: createDefaultPhpProgress,
  base: '/admin/law-exam/php',
  shortTitle: 'PHP / Laravel',
  logo: 'PHP',
  accent: '#a5b4fc',
  editorLabel: 'PHP / Laravel / Artisan',
  notePlaceholder: '記下今天理解的 PHP、Laravel、Web、安全或框架工程觀念……'
};

const progressApi = usePhpProgress();
</script>

<template>
  <ProgrammingLessonPage :course="course" :progress-api="progressApi" />
</template>
