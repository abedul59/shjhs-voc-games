<script setup>
import { createDefaultRustProgress, rustLessons, rustStages } from '~/lib/rust-course';
import { applyLessonGuides } from '~/lib/lesson-guides/apply';
import { rustGuides } from '~/lib/lesson-guides/rust';
definePageMeta({ middleware: ['auth', 'law-auth'] });
const course = {
  lessons: applyLessonGuides(rustLessons, rustGuides), stages: rustStages, createDefault: createDefaultRustProgress,
  base: '/admin/law-exam/rust', shortTitle: 'Rust', logo: '🦀', accent: '#fdba74',
  editorLabel: 'src/main.rs', notePlaceholder: '記下今天理解的所有權、借用或 Rust 觀念……'
};
const progressApi = useRustProgress();
</script>
<template><ProgrammingLessonPage :course="course" :progress-api="progressApi" /></template>
