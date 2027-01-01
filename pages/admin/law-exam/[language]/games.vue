<script setup>
import PrivateLanguageGames from '~/components/language/PrivateLanguageGames.vue';
import { loadLanguageCourse } from '~/lib/language';
definePageMeta({ middleware: ['auth', 'law-auth'] });
const route = useRoute();
const course = await loadLanguageCourse(route.params.language);
if (!course) throw createError({ statusCode: 404, statusMessage: '找不到私人語言課程' });
const progressApi = usePrivateLanguageProgress(course);
</script>
<template><PrivateLanguageGames :course="course" :progress-api="progressApi" /></template>
