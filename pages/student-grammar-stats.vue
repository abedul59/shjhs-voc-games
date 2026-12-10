<script setup>
import { onMounted } from 'vue';
const student = useCookie('currentStudent');
onMounted(() => { if (!student.value?.id || student.value?.isAnon) navigateTo('/'); });
</script>
<template><StudentGrammarStatsReport v-if="student?.id && !student?.isAnon" :student-id="student.id" :student-class="student.class || ''" /></template>
