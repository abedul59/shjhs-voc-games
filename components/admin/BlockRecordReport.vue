<script setup>
import { computed } from 'vue';
import { BLOCK_MODE_FILTERS, BLOCK_RECORD_SORTS, dateInputValue, summarizeBlockModes } from '~/lib/block-match-report';
import { vocabularyVersionLabel } from '~/lib/vocabulary-version-names';

const props = defineProps({
  records: { type: Array, required: true },
  filteredRecords: { type: Array, required: true },
  classes: { type: Array, required: true },
  loading: Boolean
});
const filters = defineModel('filters', { type: Object, required: true });

const values = (records, field) => [...new Set(records.map(record => record[field]).filter(Boolean))]
  .sort((a, b) => String(a).localeCompare(String(b), 'zh-Hant', { numeric: true }));
const versions = computed(() => values(props.records, 'version'));
const volumes = computed(() => values(props.records.filter(record => record.version === filters.value.version), 'volume'));
const units = computed(() => values(props.records.filter(record => record.version === filters.value.version
  && record.volume === filters.value.volume), 'unit_played'));
const summaries = computed(() => summarizeBlockModes(props.filteredRecords, filters.value.mode));

const set = changes => { filters.value = { ...filters.value, ...changes }; };
const setRange = days => set({ from: days ? dateInputValue(days - 1) : '', to: '' });
</script>

<template>
  <section class="block-report" aria-label="方塊消消樂報表篩選與統計">
    <div class="filters">
      <label>模式
        <select :value="filters.mode" @change="set({ mode: $event.target.value })">
          <option v-for="mode in BLOCK_MODE_FILTERS" :key="mode.value" :value="mode.value">{{ mode.label }}</option>
        </select>
      </label>
      <label>班級
        <select :value="filters.className" @change="set({ className: $event.target.value })">
          <option value="ALL">全部班級</option>
          <option v-for="item in classes" :key="item.value" :value="item.value">{{ item.label }}</option>
        </select>
      </label>
      <label>版本
        <select :value="filters.version" @change="set({ version: $event.target.value, volume: '', unit: '' })">
          <option value="">全部版本</option>
          <option v-for="version in versions" :key="version" :value="version">{{ vocabularyVersionLabel(version) }}</option>
        </select>
      </label>
      <label>冊數
        <select :value="filters.volume" :disabled="!filters.version" @change="set({ volume: $event.target.value, unit: '' })">
          <option value="">全部冊數</option>
          <option v-for="volume in volumes" :key="volume" :value="volume">{{ volume }}</option>
        </select>
      </label>
      <label>單元
        <select :value="filters.unit" :disabled="!filters.volume" @change="set({ unit: $event.target.value })">
          <option value="">全部單元</option>
          <option v-for="unit in units" :key="unit" :value="unit">{{ unit }}</option>
        </select>
      </label>
      <label>排序
        <select :value="filters.sort" @change="set({ sort: $event.target.value })">
          <option v-for="sort in BLOCK_RECORD_SORTS" :key="sort.value" :value="sort.value">{{ sort.label }}</option>
        </select>
      </label>
      <label>開始日期
        <input type="date" :value="filters.from" :max="filters.to || undefined" @change="set({ from: $event.target.value })">
      </label>
      <label>結束日期
        <input type="date" :value="filters.to" :min="filters.from || undefined" @change="set({ to: $event.target.value })">
      </label>
      <div class="ranges">
        <button type="button" @click="setRange(7)">近 7 天</button>
        <button type="button" @click="setRange(30)">近 30 天</button>
        <button type="button" @click="setRange(0)">全部日期</button>
      </div>
    </div>

    <div v-if="!loading" class="summaries">
      <article v-for="summary in summaries" :key="summary.value" class="summary">
        <h3>{{ summary.label }}</h3>
        <dl>
          <div><dt>遊玩人數</dt><dd>{{ summary.players }}</dd></div>
          <div><dt>局數</dt><dd>{{ summary.rounds }}</dd></div>
          <div><dt>平均分數</dt><dd>{{ summary.averageScore ?? '－' }}</dd></div>
          <div><dt>平均耗時</dt><dd>{{ summary.averageSeconds == null ? '－' : `${summary.averageSeconds} 秒` }}</dd></div>
        </dl>
        <p><strong>最常錯的單字：</strong>
          <span v-for="item in summary.wrongWords" :key="item.word" class="word">{{ item.word }}（{{ item.rounds }} 局）</span>
          <span v-if="!summary.wrongWords.length">無</span>
        </p>
      </article>
    </div>
  </section>
</template>

<style scoped>
.block-report { margin-bottom: 20px; padding: 15px; color: var(--text-main); background: var(--box-bg); border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); }
.filters { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 10px; align-items: end; }
.filters label { display: grid; gap: 4px; min-width: 0; font-weight: bold; }
.filters select, .filters input { width: 100%; min-width: 0; min-height: 42px; box-sizing: border-box; padding: 8px; font: inherit; color: var(--text-main); background: var(--input-bg); border: var(--border-width) solid var(--border-color); border-radius: 6px; }
.filters select:disabled { opacity: .55; }
.ranges { display: flex; gap: 6px; grid-column: span 2; }
.ranges button { flex: 1; min-height: 42px; font: inherit; font-weight: bold; white-space: nowrap; cursor: pointer; color: var(--text-main); background: var(--tab-bg); border: var(--border-width) solid var(--border-color); border-radius: 6px; }
.summaries { display: grid; grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); gap: 10px; margin-top: 15px; padding-top: 15px; border-top: 1px dashed var(--border-color); }
.summary { min-width: 0; padding: 12px; background: var(--tab-bg); border-radius: 6px; }
.summary h3 { margin: 0 0 8px; font-size: 1.05rem; }
.summary dl { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; margin: 0 0 10px; }
.summary dt { font-size: .85rem; }
.summary dd { margin: 2px 0 0; font-size: 1.2rem; font-weight: 900; }
.summary p { margin: 0; line-height: 1.7; overflow-wrap: anywhere; }
.word { display: inline-block; margin-right: 10px; }
</style>
