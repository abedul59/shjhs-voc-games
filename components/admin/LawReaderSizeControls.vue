<script setup>
import { computed } from 'vue';
import {
  DEFAULT_LAW_READING_SIZE,
  LAW_READING_SIZES,
  setLawReadingSize,
  useLawReadingSize
} from '~/composables/useLawReadingSize';

const size = useLawReadingSize();
const index = computed(() => LAW_READING_SIZES.indexOf(size.value));

const resetSize = () => setLawReadingSize(size, DEFAULT_LAW_READING_SIZE);

function step(offset) {
  const next = LAW_READING_SIZES[index.value + offset];
  if (next) setLawReadingSize(size, next);
}
</script>

<template>
  <div class="law-reader-size-controls" role="group" aria-label="閱讀字級">
    <span>閱讀字級</span>
    <div class="law-reader-size-buttons">
      <button type="button" aria-label="縮小閱讀字級" :disabled="index === 0" @click="step(-1)">A−</button>
      <button
        type="button"
        :aria-label="'目前閱讀字級 ' + size + '%，按一下恢復預設'"
        title="恢復預設字級"
        @click="resetSize"
      ><span aria-live="polite">{{ size }}%</span></button>
      <button type="button" aria-label="放大閱讀字級" :disabled="index === LAW_READING_SIZES.length - 1" @click="step(1)">A＋</button>
    </div>
  </div>
</template>

<style scoped>
.law-reader-size-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 0.4rem 0.7rem;
  margin-block: 0 0.875rem;
  color: #334155;
  font: 600 0.875rem / 1.45 system-ui, sans-serif;
}

.law-reader-size-buttons {
  display: inline-flex;
  overflow: hidden;
  border: 1px solid #94a3b8;
  border-radius: 0.625rem;
  background: #fff;
}

.law-reader-size-buttons button {
  min-inline-size: 2.75rem;
  min-block-size: 2.75rem;
  padding-inline: 0.5rem;
  border: 0;
  border-radius: 0;
  background: #fff;
  color: #1e293b;
  font: inherit;
  cursor: pointer;
}

.law-reader-size-buttons button + button { border-inline-start: 1px solid #cbd5e1; }
.law-reader-size-buttons button:nth-child(2) { min-inline-size: 3.75rem; font-variant-numeric: tabular-nums; }
.law-reader-size-buttons button:hover:not(:disabled) { background: #e2e8f0; }
.law-reader-size-buttons button:focus-visible { outline: 2px solid #1d4ed8; outline-offset: -3px; }
.law-reader-size-buttons button:disabled { color: #64748b; background: #f1f5f9; cursor: default; }
</style>
