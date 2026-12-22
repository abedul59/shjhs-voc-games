<script setup>
import { ref, onMounted, computed, watch } from 'vue';
import Papa from 'papaparse';
import BlockRecordReport from '~/components/admin/BlockRecordReport.vue';
import { VOCABULARY_BLOCK_GAME, blockDateBounds, blockModeLabel, dateInputValue, filterBlockRecords, isBlockGame, loadAllPages } from '~/lib/block-match-report';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();
const records = ref([]);
const isLoadingAll = ref(true);
const isAdminCookie = useCookie('isAdmin');
const authCookie = useCookie('teacher_auth');
const { options: specialClasses, load: loadSpecialClasses, members: specialClassMembers } =
  useSpecialClassOptions(() => authCookie.value?.classes || [], () => isAdminCookie.value === 'superadmin' || isAdminCookie.value === true || authCookie.value?.classes?.includes('ALL'));

const selectedGameType = ref('單字方塊消消樂'); 
const verbMonopolyTypes = ['動詞變化大富翁（八年級）', '動詞變化大富翁（九年級）'];
const identityMode = ref('student'); 

const showStudentModal = ref(false);
const selectedStudent = ref(null);
const showModal = ref(false);
const isEditing = ref(false);
const formData = ref({ id: null, student_id: '', version: '', volume: '', unit_played: '', score: 0, time_taken_seconds: 0, mistakes: 0, wrong_words: '', correct_words: '', device_info: '' });

const parseDevice = (ua) => {
  if (!ua) return '未知';
  if (ua.includes('iPhone')) return '📱 iPhone';
  if (ua.includes('iPad')) return '📱 iPad';
  if (ua.includes('Android')) return '📱 Android';
  if (ua.includes('Windows')) return '💻 Windows';
  if (ua.includes('Mac OS')) return '💻 Mac';
  return '🖥️ 其他';
};

const formatDateTime = (dateString) => {
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
};

const parseSpeakingDetails = value => {
  if (typeof value !== 'string' || !value.startsWith('SPEAKING_V2:')) return null;
  try {
    const parsed = JSON.parse(value.slice('SPEAKING_V2:'.length));
    return Array.isArray(parsed?.sentences) ? parsed : null;
  } catch (error) {
    return null;
  }
};

const formatIntervals = (jsonObj) => {
  if (!jsonObj) return [];
  
  let parsedObj = jsonObj;
  if (typeof jsonObj === 'string') {
    try { parsedObj = JSON.parse(jsonObj); } catch (e) { return []; }
  }

  return Object.entries(parsedObj)
    .filter(([word, time]) => time !== null && time !== undefined && time !== '' && !isNaN(parseFloat(time)))
    .map(([word, time]) => ({ word, time: parseFloat(time) }))
    .sort((a, b) => b.time - a.time);
};

const studentMap = ref({});
const decorateRecord = record => {
  const stu = studentMap.value[record.student_id] || {};
  const isAnon = record.student_id.startsWith('anon_');
  return {
    ...record,
    student_row_id: stu.id,
    real_name: isAnon ? `匿名 (${record.student_id.split('_')[1]?.substring(0,4)})` : (stu.real_name || '未知'),
    class_name: isAnon ? '無' : (stu.class_name || '未知'),
    seat_number: isAnon ? '-' : (stu.seat_number || '-'),
    school: isAnon ? '無' : (stu.school || '未知'),
    school_student_id: isAnon ? '' : (stu.school_student_id || ''),
    short_device: parseDevice(record.device_info),
    formatted_datetime: formatDateTime(record.played_at),
    speaking_details: parseSpeakingDetails(record.correct_words),
    isAnonRecord: isAnon
  };
};

const fetchAllRecords = async () => {
  isLoadingAll.value = true;
  const { data: gameData } = await supabase.from('game_records').select('*').order('played_at', { ascending: false }).limit(10000);
  let { data: studentData, error: studentError } = await supabase.from('students').select('id, student_id, school_student_id, real_name, class_name, seat_number, school').limit(10000);
  if (studentError) {
    // 舊資料庫尚未增設正式學號欄位時，仍可檢視既有遊戲紀錄。
    ({ data: studentData } = await supabase.from('students').select('id, student_id, real_name, class_name, seat_number, school').limit(10000));
  }

  if (gameData && studentData) {
    studentMap.value = Object.fromEntries(studentData.map(stu => [stu.student_id, stu]));
    records.value = gameData.map(decorateRecord);
  }
  isLoadingAll.value = false;
};

// 兩款方塊消消樂各自完整讀取，不受上方跨遊戲筆數上限影響。
const PAGE_ROWS = 200;
const rawBlockRecords = ref([]);
const isLoadingBlocks = ref(false);
const blockError = ref('');
const classError = ref('');
const visibleRows = ref(PAGE_ROWS);
const blockFilters = ref({ mode: '', className: 'ALL', version: '', volume: '', unit: '', from: dateInputValue(29), to: '', sort: 'newest' });
const specialMemberIds = ref(new Set());
const showingBlocks = computed(() => isBlockGame(selectedGameType.value));
const isLoading = computed(() => isLoadingAll.value || (showingBlocks.value && isLoadingBlocks.value));
let blockRequest = 0;

const fetchBlockRecords = async () => {
  const request = ++blockRequest;
  const isCurrent = () => request === blockRequest;
  rawBlockRecords.value = [];
  blockError.value = '';
  if (!showingBlocks.value) { isLoadingBlocks.value = false; return; }
  isLoadingBlocks.value = true;
  const gameType = selectedGameType.value;
  const { start, end } = blockDateBounds(blockFilters.value.from, blockFilters.value.to);
  try {
    const rows = await loadAllPages(() => {
      let query = supabase.from('game_records').select('*');
      query = gameType === VOCABULARY_BLOCK_GAME
        ? query.or('game_type.eq.單字方塊消消樂,game_type.is.null') : query.eq('game_type', gameType);
      if (start) query = query.gte('played_at', start);
      if (end) query = query.lt('played_at', end);
      return query.order('played_at', { ascending: false }).order('id', { ascending: false });
    }, isCurrent);
    if (isCurrent()) rawBlockRecords.value = rows;
  } catch (error) {
    console.error('方塊消消樂紀錄讀取失敗', error);
    if (isCurrent()) blockError.value = '紀錄讀取失敗，請重新整理或縮小日期範圍。';
  } finally {
    if (isCurrent()) isLoadingBlocks.value = false;
  }
};

const fetchRecords = () => Promise.all([fetchAllRecords(), fetchBlockRecords()]);
const identityBlockRecords = computed(() => rawBlockRecords.value.map(decorateRecord)
  .filter(record => record.isAnonRecord === (identityMode.value === 'anon')));
const classOptions = computed(() => [
  ...[...new Set(Object.values(studentMap.value).map(student => student.class_name).filter(Boolean))].sort()
    .map(name => ({ value: name, label: name })),
  ...specialClasses.value
]);
const isInBlockClass = record => {
  const key = blockFilters.value.className;
  if (key === 'ALL' || identityMode.value === 'anon') return true;
  return key.startsWith('SPECIAL:') ? specialMemberIds.value.has(record.student_row_id) : record.class_name === key;
};

watch([selectedGameType, () => blockFilters.value.from, () => blockFilters.value.to], fetchBlockRecords);
watch(selectedGameType, () => { blockFilters.value = { ...blockFilters.value, version: '', volume: '', unit: '' }; });
watch([selectedGameType, identityMode, blockFilters], () => { visibleRows.value = PAGE_ROWS; });
watch(() => blockFilters.value.className, async key => {
  specialMemberIds.value = new Set();
  classError.value = '';
  if (!key.startsWith('SPECIAL:')) return;
  try {
    const ids = await specialClassMembers(key);
    if (key === blockFilters.value.className) specialMemberIds.value = new Set(ids);
  } catch (error) {
    if (key === blockFilters.value.className) classError.value = error.message || '讀取特殊班級失敗。';
  }
});

onMounted(() => { fetchRecords(); loadSpecialClasses(); });

const filteredRecords = computed(() => {
  if (showingBlocks.value) return filterBlockRecords(identityBlockRecords.value, blockFilters.value, isInBlockClass);
  return records.value.filter(r => {
    const type = r.game_type || '單字方塊消消樂';
    const identityMatch = identityMode.value === 'student' ? !r.isAnonRecord : r.isAnonRecord;
    return type === selectedGameType.value && identityMatch;
  });
});
const displayedRecords = computed(() => showingBlocks.value ? filteredRecords.value.slice(0, visibleRows.value) : filteredRecords.value);

const openStudentHistory = (studentId) => {
  const history = filteredRecords.value.filter(r => r.student_id === studentId);
  if (!history.length) return;
  const basicInfo = history[0];
  const unitStats = {};
  history.forEach(r => {
    if (!unitStats[r.unit_played]) unitStats[r.unit_played] = { totalScore: 0, count: 0 };
    unitStats[r.unit_played].totalScore += r.score;
    unitStats[r.unit_played].count++;
  });
  const averages = Object.keys(unitStats).map(unit => ({ unit, avg: Math.round(unitStats[unit].totalScore / unitStats[unit].count), timesPlayed: unitStats[unit].count }));
  selectedStudent.value = { id: studentId, name: basicInfo.real_name, className: basicInfo.class_name, seat: basicInfo.seat_number, history: history, averages: averages };
  showStudentModal.value = true;
};

const openAddModal = () => { isEditing.value = false; formData.value = { id: null, student_id: '', version: '', volume: 'B1', unit_played: 'U1', score: 100, time_taken_seconds: 15, mistakes: 0, wrong_words: '', correct_words: '', device_info: '手動輸入' }; showModal.value = true; };
const openEditModal = (record) => { isEditing.value = true; formData.value = { ...record }; showModal.value = true; };

const saveRecord = async () => {
  if (!formData.value.student_id || !formData.value.unit_played) { alert('遊戲紀錄識別碼與單元為必填！'); return; }
  const payload = {
    student_id: formData.value.student_id, game_type: selectedGameType.value, version: formData.value.version, volume: formData.value.volume,
    unit_played: formData.value.unit_played, score: formData.value.score, time_taken_seconds: formData.value.time_taken_seconds,
    mistakes: formData.value.mistakes, wrong_words: formData.value.wrong_words, correct_words: formData.value.correct_words, device_info: formData.value.device_info
  };
  if (isEditing.value) await supabase.from('game_records').update(payload).eq('id', formData.value.id);
  else await supabase.from('game_records').insert([payload]);
  showModal.value = false; fetchRecords();
};

const deleteRecord = async (id) => { if (!confirm('⚠️ 確定要刪除這筆成績紀錄嗎？')) return; await supabase.from('game_records').delete().eq('id', id); fetchRecords(); };

const exportToCSV = () => {
  if (filteredRecords.value.length === 0) return alert('目前沒有任何成績可以匯出！');
  const exportData = filteredRecords.value.map(r => {
    const row = {
      '測驗時間': r.formatted_datetime, '學校': r.school, '班級': r.class_name, '座號': r.seat_number, '正式學號': r.school_student_id, '遊戲紀錄識別碼': r.student_id, '姓名': r.real_name,
      '遊戲模式': r.game_type || '單字方塊消消樂', ...(showingBlocks.value ? { '玩法': blockModeLabel(r) } : {}), '教科書版本': r.version, '冊數': r.volume, '單元(課)': r.unit_played,
      '總分': r.score, '滿分': r.speaking_details?.totalMaxScore || '', '耗時(秒)': r.time_taken_seconds, '錯漏字數': r.mistakes,
      '錯漏字': r.wrong_words || '無', '熟練單字(對)': r.speaking_details ? '' : (r.correct_words || '無'),
      'IP位址': r.ip_address || '無紀錄', '設備ID與資訊': r.device_info || '無紀錄'
    };
    r.speaking_details?.sentences.forEach((sentence, index) => {
      const prefix = `第${index + 1}句`;
      row[`${prefix}目標句`] = sentence.target;
      row[`${prefix}辨識文字`] = sentence.transcript;
      row[`${prefix}得分`] = sentence.score;
      row[`${prefix}正確字數`] = `${sentence.correctCount}/${sentence.wordCount}`;
      row[`${prefix}每字配分`] = sentence.pointsPerWord;
      row[`${prefix}漏字`] = sentence.missedWords?.join('、') || '無';
      row[`${prefix}多餘字`] = sentence.extraWords?.join('、') || '無';
    });
    return row;
  });
  const csvString = Papa.unparse(exportData);
  const blob = new Blob(['\uFEFF' + csvString], { type: 'text/csv;charset=utf-8;' });
  const link = document.createElement('a'); link.href = URL.createObjectURL(blob);
  link.download = `${selectedGameType.value}_${identityMode.value === 'student' ? '實名' : '匿名'}_報表.csv`;
  link.click();
};
</script>

<template>
  <div class="admin-container">
    <div class="header"><h1>🏆 成績與紀錄</h1></div>
    <div class="top-actions">
      <NuxtLink to="/admin" class="retro-btn back-btn">← 返回</NuxtLink>
      <div class="action-group">
        <button class="retro-btn add-btn" @click="openAddModal">➕ 補登</button>
        <button class="retro-btn export-btn" @click="exportToCSV" :disabled="isLoading">📊 匯出CSV</button>
      </div>
    </div>

    <div class="filters-panel retro-element">
<div class="game-type-tabs">
        <button class="type-btn" :class="{ active: selectedGameType === '單字大富翁' }" @click="selectedGameType = '單字大富翁'">🏘️ 大富翁</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字開心農場' }" @click="selectedGameType = '單字開心農場'">🌻 開心農場</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字異世界悠閒農莊' }" @click="selectedGameType = '單字異世界悠閒農莊'">✧ 異世界農莊</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字鍊金工房' }" @click="selectedGameType = '單字鍊金工房'">⚗️ 鍊金工房</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字城市建造家' }" @click="selectedGameType = '單字城市建造家'">🏙️ 城市建造家</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字模擬動物園' }" @click="selectedGameType = '單字模擬動物園'">🦁 模擬動物園</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字小朋友下樓梯' }" @click="selectedGameType = '單字小朋友下樓梯'">🪜 小朋友下樓梯</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字馬戲團' }" @click="selectedGameType = '單字馬戲團'">🎪 單字馬戲團</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字Candy Crush' }" @click="selectedGameType = '單字Candy Crush'">🍬 單字 Candy Crush</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字地鐵跑酷' }" @click="selectedGameType = '單字地鐵跑酷'">🚇 地鐵跑酷</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字便利商店' }" @click="selectedGameType = '單字便利商店'">🏪 便利商店</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字西洋棋' }" @click="selectedGameType = '單字西洋棋'">♔ 西洋棋</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字圍棋' }" @click="selectedGameType = '單字圍棋'">⚫ 圍棋</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字象棋' }" @click="selectedGameType = '單字象棋'">帥 象棋</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字鐵路旅遊高手' }" @click="selectedGameType = '單字鐵路旅遊高手'">🚂 鐵路旅遊</button>
        <button v-for="(type, index) in verbMonopolyTypes" :key="type" class="type-btn" :class="{ active: selectedGameType === type }" @click="selectedGameType = type">🏘️ 動詞大富翁（{{ index === 0 ? '八' : '九' }}）</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字方塊消消樂' }" @click="selectedGameType = '單字方塊消消樂'">🟦 方塊</button>
        <button class="type-btn" :class="{ active: selectedGameType === '方塊消消樂 改' }" @click="selectedGameType = '方塊消消樂 改'">🧩 方塊消消樂 改</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字例句排列組合' }" @click="selectedGameType = '單字例句排列組合'">🔤 單字例句排列組合</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字神移動' }" @click="selectedGameType = '單字神移動'">🔠 移動</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字選選樂' }" @click="selectedGameType = '單字選選樂'">✅ 選擇</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字填一填' }" @click="selectedGameType = '單字填一填'">⌨️ 填空</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字例句神絕配' }" @click="selectedGameType = '單字例句神絕配'">📝 例句</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字例句順風耳' }" @click="selectedGameType = '單字例句順風耳'">🎧 聽力</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字拼起來' }" @click="selectedGameType = '單字拼起來'">🧩 拼圖</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字口說測一測' }" @click="selectedGameType = '單字口說測一測'">🎙️ 口說</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字填字FUN' }" @click="selectedGameType = '單字填字FUN'">🔠 填字</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字複習趣' }" @click="selectedGameType = '單字複習趣'">✍️ 複習</button>
        
        <button class="type-btn" :class="{ active: selectedGameType === '單字撲克牌接龍' }" @click="selectedGameType = '單字撲克牌接龍'">🃏 接龍</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字踩地雷' }" @click="selectedGameType = '單字踩地雷'">💣 踩地雷</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字9x9數獨' }" @click="selectedGameType = '單字9x9數獨'">🔢 數獨</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字塔羅21點(單人)' }" @click="selectedGameType = '單字塔羅21點(單人)'">🃏 塔羅21(單)</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字塔羅鍊金術(單人)' }" @click="selectedGameType = '單字塔羅鍊金術(單人)'">🔮 鍊金術(單)</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字塔羅UNO(單人)' }" @click="selectedGameType = '單字塔羅UNO(單人)'">🃏 塔羅UNO(單)</button>

        <button class="type-btn" :class="{ active: selectedGameType === '單字大富翁（雙人）' }" @click="selectedGameType = '單字大富翁（雙人）'">🏘️ 大富翁（雙人）</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字方塊陣' }" @click="selectedGameType = '單字方塊陣'">⚔️ 對戰方塊</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字吞食天地' }" @click="selectedGameType = '單字吞食天地'">🐎 吞食天地</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字塔羅21點' }" @click="selectedGameType = '單字塔羅21點'">🃏 塔羅21(雙)</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字塔羅鍊金術' }" @click="selectedGameType = '單字塔羅鍊金術'">🔮 鍊金術(雙)</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字塔羅UNO對決' }" @click="selectedGameType = '單字塔羅UNO對決'">⚔️ 塔羅UNO(雙)</button>

        <button class="type-btn" :class="{ active: selectedGameType === '單字小精靈' }" @click="selectedGameType = '單字小精靈'">👻 小精靈</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字俄羅斯方塊' }" @click="selectedGameType = '單字俄羅斯方塊'">🧱 俄羅斯</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字皮卡丘排球' }" @click="selectedGameType = '單字皮卡丘排球'">🏐 皮卡排球</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字皮卡丘排球（雙人）' }" @click="selectedGameType = '單字皮卡丘排球（雙人）'">🏐 皮卡排球（雙人）</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字彈珠台' }" @click="selectedGameType = '單字彈珠台'">🎰 彈珠台</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字憤怒鳥' }" @click="selectedGameType = '單字憤怒鳥'">🐦 憤怒鳥</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字憤怒鳥（雙人）' }" @click="selectedGameType = '單字憤怒鳥（雙人）'">🐦 憤怒鳥（雙人）</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字看圖辨義' }" @click="selectedGameType = '單字看圖辨義'">🖼️ 看圖辨義</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字音節忍者' }" @click="selectedGameType = '單字音節忍者'">🥷 音節忍者</button>
        <button class="type-btn" :class="{ active: selectedGameType === '英語口說學霸' }" @click="selectedGameType = '英語口說學霸'">🗣️ 口說學霸-多元評量</button>
        <button class="type-btn" :class="{ active: selectedGameType === '仿會考辨識句意' }" @click="selectedGameType = '仿會考辨識句意'">💯 會考聽力</button>     
  
        
        <button class="type-btn" :class="{ active: selectedGameType === '單字搖搖杯' }" @click="selectedGameType = '單字搖搖杯'">🧋 搖搖杯</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字天平' }" @click="selectedGameType = '單字天平'">⚖️ 天平</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字迷宮滾滾球' }" @click="selectedGameType = '單字迷宮滾滾球'">🔮 迷宮</button>
        <button class="type-btn" :class="{ active: selectedGameType === '霍格華茲單字杖' }" @click="selectedGameType = '霍格華茲單字杖'">🪄 單字杖</button>
        <button class="type-btn" :class="{ active: selectedGameType === 'AR實境單字狙擊手' }" @click="selectedGameType = 'AR實境單字狙擊手'">🔫 狙擊手</button>
        <button class="type-btn" :class="{ active: selectedGameType === '單字地圖 GO' }" @click="selectedGameType = '單字地圖 GO'">🌍 地圖GO</button>
<button class="type-btn" :class="{ active: selectedGameType === '英語口說學霸2' }" @click="selectedGameType = '英語口說學霸2'">📖 口說學霸-朗讀與說故事</button>
  <button class="type-btn" :class="{ active: selectedGameType === '動詞變化大師' }" @click="selectedGameType = '動詞變化大師'">動詞變化大師</button>
  <button class="type-btn" :class="{ active: selectedGameType === '動詞對戰大師' }" @click="selectedGameType = '動詞對戰大師'">動詞對戰大師</button>

      </div>
      <div class="identity-tabs" style="margin-top:10px;">
        <button class="id-btn" :class="{active: identityMode === 'student'}" @click="identityMode = 'student'">🧑‍🎓 實名紀錄</button>
        <button class="id-btn" :class="{active: identityMode === 'anon'}" @click="identityMode = 'anon'">🕵️ 匿名紀錄</button>
      </div>
    </div>

    <p v-if="selectedGameType === '單字大富翁（雙人）'">🏘️ 每位學生各有一筆紀錄：結算現金、勝敗／平手／離場與個人對錯單字。可點姓名查看明細或匯出 CSV。</p>
    <p v-if="selectedGameType === '單字皮卡丘排球（雙人）'">🏐 每位學生各有一筆紀錄：勝敗／平手／離場、排球比分與個人對錯單字。可點姓名查看明細或匯出 CSV。</p>
    <p v-if="selectedGameType === '單字憤怒鳥（雙人）'">🐦 每位學生各有一筆紀錄：勝敗／平手／離場、完成字數、分數與個人對錯單字。可點姓名查看明細或匯出 CSV。</p>
    <p v-if="selectedGameType === '單字大富翁'">🏘️ 分數為本局結算現金；點學生姓名可查看每局對錯單字，也可使用「匯出CSV」下載完整紀錄。</p>
    <p v-if="selectedGameType === '單字開心農場'">🌻 每次學習逐題儲存，答對一題得 10 分；點學生姓名可查看對錯單字，亦可匯出 CSV。</p>
    <p v-if="selectedGameType === '單字異世界悠閒農莊'">✧ 每次學習逐題儲存，答對一題得 10 分；點學生姓名可查看對錯單字，亦可匯出 CSV。</p>
    <p v-if="selectedGameType === '單字鍊金工房'">⚗️ 採集、調合和戰鬥逐題記錄；點學生姓名可查看對錯單字，亦可匯出 CSV。</p>
    <p v-if="selectedGameType === '單字鐵路旅遊高手'">🚂 每局結束儲存經營分與逐題對錯單字；點學生姓名可查看明細並匯出 CSV。</p>
    <p v-if="selectedGameType === '英語口說學霸'">🗣️ 每句滿分 100 分、每字平均配分；後台分別顯示三句得分、辨識文字、正確字數、漏字與多餘字，亦可匯出 CSV。</p>
    <p v-if="verbMonopolyTypes.includes(selectedGameType)">🏘️ 分數為本局結算現金；點學生姓名可查看每局對錯動詞，也可匯出 CSV。</p>
    <BlockRecordReport v-if="showingBlocks" v-model:filters="blockFilters" :records="identityBlockRecords" :filtered-records="filteredRecords" :classes="classOptions" :loading="isLoading" />
    <p v-if="showingBlocks && (blockError || classError)" class="block-error" role="alert">{{ blockError || classError }}</p>
    <div class="table-container retro-element">
      <p v-if="isLoading" class="loading-msg">⏳ 讀取中...</p>
      <table v-else class="retro-table">
        <thead><tr><th>時間</th><th>班級</th><th>姓名</th><th>進度 (版本/冊數/單元)</th><th>成績</th><th>設備</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-if="filteredRecords.length === 0"><td colspan="7" class="empty-msg">沒有符合的紀錄。</td></tr>
          <tr v-for="record in displayedRecords" :key="record.id">
            <td class="time-col">{{ record.formatted_datetime }}</td>
            <td>{{ record.class_name }}</td>
            <td><button class="student-name-link" @click="openStudentHistory(record.student_id)">🔍 <strong>{{ record.real_name }}</strong></button></td>
            <td>
              <span v-if="record.version" class="tag">{{ record.version }}</span>
              <span class="tag volume-tag" v-if="record.volume">{{ record.volume }}</span>
              <br><strong>{{ record.unit_played }}</strong>
              <span v-if="showingBlocks" class="tag mode-tag">{{ blockModeLabel(record) }}</span>
            </td>
            <td>
              <span class="score-text">{{ record.score }}分</span> ({{ record.time_taken_seconds }}s)
              <template v-if="selectedGameType === '英語口說學霸'">
                <div v-if="record.speaking_details" class="sentence-score-row">
                  <span v-for="sentence in record.speaking_details.sentences" :key="sentence.number">第{{ sentence.number }}句 {{ sentence.score }}/100</span>
                </div>
                <small v-else class="score-breakdown">{{ record.correct_words || '尚無分項成績' }}</small>
              </template>
              <br v-if="record.mistakes > 0">
              <small class="mistake-text" v-if="record.mistakes > 0">
                {{ selectedGameType === '英語口說學霸' ? `❌錯漏 ${record.mistakes} 題` : `❌錯${record.mistakes}次` }}
              </small>
            </td>
            <td>{{ record.short_device }}</td>
            <td><button class="action-btn" @click="openEditModal(record)">✏️</button><button class="action-btn" @click="deleteRecord(record.id)">🗑️</button></td>
          </tr>
        </tbody>
      </table>
      <button v-if="!isLoading && displayedRecords.length < filteredRecords.length" type="button" class="retro-btn more-btn" @click="visibleRows += PAGE_ROWS">顯示更多（{{ displayedRecords.length }}／{{ filteredRecords.length }} 筆）</button>
    </div>

    <div v-if="showStudentModal && selectedStudent" class="modal-overlay">
      <div class="modal-box retro-element student-report">
        <div class="report-header"><h2>🧑‍🎓 {{ selectedStudent.name }}</h2><span class="attempt-badge">{{ selectedGameType }}</span></div>
        <div class="report-section">
          <h3>🕒 歷史紀錄</h3>
          <div class="history-list">
            <div class="history-item" v-for="item in selectedStudent.history" :key="item.id">
              <div class="hi-header">
                <strong>{{ verbMonopolyTypes.includes(item.game_type) ? item.unit_played : `${item.version} - ${item.volume || '未記錄冊數'} - ${item.unit_played}` }}<span v-if="showingBlocks">｜{{ blockModeLabel(item) }}</span></strong>
                <span>{{ item.formatted_datetime }}</span>
              </div>
              <div class="hi-body"><span class="hi-score">{{ item.score }} 分</span><span class="hi-details">花費 {{ item.time_taken_seconds }} 秒 | 錯 {{ item.mistakes }} 次</span></div>
              <div class="hi-words-box">
                <div v-if="item.speaking_details" class="speaking-details">
                  <article v-for="sentence in item.speaking_details.sentences" :key="sentence.number">
                    <h4>第 {{ sentence.number }} 句：{{ sentence.score }} / 100</h4>
                    <p><strong>目標：</strong>{{ sentence.target }}</p>
                    <p><strong>辨識：</strong>{{ sentence.transcript || '未記錄' }}</p>
                    <p><strong>正確：</strong>{{ sentence.correctCount }} / {{ sentence.wordCount }} 字（每字 {{ sentence.pointsPerWord }} 分）</p>
                    <p><strong>漏字：</strong>{{ sentence.missedWords?.join('、') || '無' }}</p>
                    <p><strong>多餘字：</strong>{{ sentence.extraWords?.join('、') || '無' }}</p>
                  </article>
                </div>
                <div v-if="item.wrong_words" class="wrong-box"><strong>⚠️ 錯：</strong>{{ item.wrong_words }}</div>
                <div v-if="item.correct_words && !item.speaking_details" class="correct-box"><strong>🌟 對：</strong>{{ item.correct_words }}</div>
                <div v-if="item.word_intervals" class="intervals-row"><strong>⏱️ 秒數：</strong>
                  <span v-for="i in formatIntervals(item.word_intervals)" :key="i.word">{{ i.word }}({{ i.time }}s) </span>
                </div>
              </div>
            </div>
          </div>
        </div>
        <button class="retro-btn cancel-btn" @click="showStudentModal = false">關閉</button>
      </div>
    </div>
    
    <div v-if="showModal" class="modal-overlay">
      <div class="modal-box retro-element edit-modal">
        <h2>{{ isEditing ? '✏️ 編輯' : '➕ 補登' }}</h2>
        <div class="form-grid">
          <div class="input-group"><label>遊戲紀錄識別碼 *</label><input type="text" v-model="formData.student_id" class="retro-input" /></div>
          <div class="input-group"><label>版本</label><input type="text" v-model="formData.version" class="retro-input" /></div>
          <div class="input-group"><label>冊數</label><input type="text" v-model="formData.volume" class="retro-input" placeholder="例如: B1" /></div>
          <div class="input-group"><label>單元 *</label><input type="text" v-model="formData.unit_played" class="retro-input" /></div>
          <div class="input-group"><label>分數</label><input type="number" v-model="formData.score" class="retro-input" /></div>
        </div>
        <div class="modal-actions"><button class="retro-btn save-btn" @click="saveRecord">💾 儲存</button><button class="retro-btn cancel-btn" @click="showModal = false">❌ 取消</button></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-container { padding: 20px; max-width: 1200px; margin: 0 auto; box-sizing: border-box; }
.header { text-align: center; margin-bottom: 20px; }
.header h1 { font-size: 2rem; color: var(--text-main); font-weight: 900; margin: 0; }
.top-actions { display: flex; justify-content: space-between; margin-bottom: 20px; }

.retro-btn { padding: 10px 15px; font-weight: 900; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); box-shadow: var(--shadow-btn); cursor: pointer; background: var(--box-bg); color: var(--text-main); text-decoration: none; transition: all 0.15s;}
.retro-btn:active { transform: var(--transform-active); box-shadow: var(--shadow-btn-active); }
.add-btn { background-color: var(--btn-danger-bg); }
.export-btn { background-color: var(--btn-primary-bg); color: var(--btn-primary-text); }

.filters-panel { background: var(--tab-bg); border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); padding: 15px; margin-bottom: 20px; box-shadow: var(--shadow-btn); }
.game-type-tabs, .identity-tabs { display: flex; gap: 8px; flex-wrap: wrap; }
.type-btn, .id-btn { flex: 1; min-width: 18%; padding: 8px 5px; font-size: 0.9rem; font-weight: 900; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); cursor: pointer; box-shadow: var(--shadow-btn); background: var(--box-bg); color: var(--text-main); transition: all 0.2s;}
.type-btn.active, .id-btn.active { background: var(--tab-active-bg); color: var(--tab-active-text); transform: var(--transform-active); box-shadow: var(--shadow-btn-active); }

.table-container { background: var(--box-bg); border: var(--box-border-width) solid var(--border-color); border-radius: var(--radius-box); box-shadow: var(--shadow-box); overflow-x: auto; }
.retro-table { width: 100%; border-collapse: collapse; text-align: left; color: var(--text-main); }
.retro-table th, .retro-table td { padding: 12px; border-bottom: 2px solid var(--border-color); white-space: nowrap; }
.retro-table th { background: var(--tab-bg); font-weight: 900; }
.score-text { font-weight: 900; color: var(--danger-color); font-size: 1.2rem; }
.score-breakdown { color: var(--text-muted); font-weight: bold; white-space: normal; }
.sentence-score-row { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 5px; }
.sentence-score-row span { padding: 3px 6px; border-radius: 999px; background: #fff3e0; color: #9a3412; font-size: .75rem; font-weight: 900; }
.mistake-text { color: var(--danger-color); font-weight: bold; }
.tag { background: var(--info-bg); padding: 2px 6px; border: 1px solid var(--border-color); border-radius: 4px; font-size: 0.8rem; font-weight: bold; margin-right: 4px; }
.volume-tag { background: var(--success-bg); color: var(--success-color); border-color: var(--success-color); }
.mode-tag { margin-left: 6px; }
.more-btn { display: block; margin: 15px auto; }
.block-error { color: var(--danger-color); font-weight: bold; }
.action-btn { background: none; border: none; font-size: 1.3rem; cursor: pointer; }

.student-name-link { background: var(--info-bg); border: var(--border-width) solid var(--border-color); border-radius: 6px; padding: 4px 8px; cursor: pointer; font-weight: bold; color: var(--text-main); transition: all 0.2s; }
.student-name-link:hover { background: var(--tab-active-bg); color: var(--tab-active-text); }

.modal-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.6); display: flex; justify-content: center; align-items: center; z-index: 100; padding: 20px; box-sizing: border-box; }
.modal-box { background: var(--box-bg); border: var(--box-border-width) solid var(--border-color); border-radius: var(--radius-box); padding: 20px; width: 100%; max-width: 600px; max-height: 90vh; overflow-y: auto; color: var(--text-main); box-shadow: var(--shadow-box); }
.report-header { text-align: center; border-bottom: 2px dashed var(--border-color); padding-bottom: 15px; margin-bottom: 20px; }
.attempt-badge { background: var(--text-main); color: var(--box-bg); padding: 2px 8px; border-radius: 12px; font-size: 0.8rem; font-weight: bold; }
.history-item { background: var(--box-bg); border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); padding: 15px; margin-bottom: 10px; }
.hi-header { display: flex; justify-content: space-between; border-bottom: 1px dashed var(--border-color); padding-bottom: 5px; font-weight: bold; color: var(--text-muted); margin-bottom: 10px;}
.hi-score { font-size: 1.5rem; font-weight: 900; color: var(--danger-color); margin-right: 15px; }

.wrong-box { color: var(--danger-color); margin-bottom: 6px; }
.correct-box { color: var(--success-color); margin-bottom: 6px; }
.speaking-details { display: grid; gap: 8px; margin-bottom: 10px; }
.speaking-details article { padding: 10px; border: 1px solid var(--border-color); border-radius: 7px; background: var(--tab-bg); }
.speaking-details h4 { margin: 0 0 7px; color: #c2410c; }
.speaking-details p { margin: 4px 0; white-space: normal; line-height: 1.45; }
.intervals-row { color: var(--text-muted); font-size: 0.85rem; border-top: 1px dashed var(--border-color); padding-top: 5px; margin-top: 5px; }

.form-grid { display: flex; flex-direction: column; gap: 10px; margin-bottom: 20px;}
.input-group label { font-weight: bold; margin-bottom: 5px; display: block;}
.retro-input { width: 100%; padding: 10px; border: var(--border-width) solid var(--border-color); border-radius: 6px; background: var(--input-bg); color: var(--text-main); font-family: inherit; font-weight: bold; box-sizing: border-box; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; }
.save-btn { background: var(--btn-primary-bg); color: var(--btn-primary-text); }
</style>
