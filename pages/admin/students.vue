<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import Papa from 'papaparse';
import SpecialClassManager from '~/components/admin/SpecialClassManager.vue';
import { getStrokeArrayAsync } from '~/utils/strokeCounter';
import { allThemes } from '~/utils/themes';
import { regularClassPermissions, schoolClassNames } from '~/lib/admin-class-permissions';

definePageMeta({ middleware: 'auth' });
const supabase = useSupabaseClient();
const students = ref([]);
const isLoading = ref(true);
const isUploading = ref(false);
const studentNumberSchemaAvailable = ref(false);

const schoolPhone = ref('');

const authCookie = useCookie('teacher_auth');
const allowedClasses = Array.isArray(authCookie.value?.classes) 
  ? authCookie.value.classes 
  : [];
const isSuperAdmin = allowedClasses.includes('ALL');
const allowedRegularClasses = regularClassPermissions(allowedClasses);

// 🌟 產生基本預設班級清單
const generateAllClasses = () => {
  return schoolClassNames();
};

// 🌟 用來儲存從資料庫動態撈取的實際班級
const dynamicClasses = ref([]);

const displayClasses = computed(() => {
  if (isSuperAdmin) {
    // 🌟 將預設班級與資料庫實際存在的班級合併去重複，確保特殊班級一定會出現
    const allSet = new Set([...generateAllClasses(), ...dynamicClasses.value]);
    return Array.from(allSet).sort();
  }
  return [...allowedRegularClasses].sort();
});

const selectedClass = ref('');

const showModal = ref(false);
const isEditing = ref(false);
const formData = ref({ id: null, student_id: '', school_student_id: '', real_name: '', hidden_name: '', class_name: '', seat_number: '', pin_code: '', unlocked_themes: [] });

const showStudentHistoryModal = ref(false);
const selectedStudent = ref(null);
const isHistoryLoading = ref(false);
const studentLoginLogs = ref([]);
const gameStats = ref({});
const playedUnitsList = ref([]);

// 🌟 獨立抽出的更新班級清單函數
const refreshClasses = async () => {
  if (isSuperAdmin) {
    const { data: classData } = await supabase.from('students').select('class_name');
    if (classData) {
      dynamicClasses.value = [...new Set(classData.map(c => c.class_name))];
    }
  }
};

onMounted(async () => {
  if (!authCookie.value) {
    alert('身分已過期，請重新登入！');
    navigateTo('/login');
    return;
  }
  
  const { data: settings } = await supabase.from('system_settings').select('*').eq('id', 1).single();
  if (settings) {
    schoolPhone.value = settings.school_phone || '';
    studentNumberSchemaAvailable.value = Object.prototype.hasOwnProperty.call(settings, 'student_number_login_enabled');
  }

  // 初始化撈取班級
  await refreshClasses();
  if (!selectedClass.value && displayClasses.value.length > 0) {
    selectedClass.value = displayClasses.value[0];
  }

  fetchStudents();
});

const fetchStudents = async () => {
  if (!selectedClass.value) {
    students.value = [];
    isLoading.value = false;
    return;
  }
  isLoading.value = true;
  const { data, error } = await supabase
    .from('students')
    .select('*')
    .eq('class_name', selectedClass.value)
    .order('seat_number', { ascending: true });

  if (!error && data) students.value = data;
  isLoading.value = false;
};

watch(selectedClass, () => fetchStudents());

watch(() => formData.value.real_name, async (newName) => {
  if (newName && !isEditing.value) {
    const strokesArray = await getStrokeArrayAsync(newName);
    if (strokesArray && !strokesArray.includes(0)) {
      const phoneSuffix = schoolPhone.value.slice(-4);
      formData.value.pin_code = strokesArray.join('') + phoneSuffix;
    }
    if (newName.length === 2) formData.value.hidden_name = newName[0] + 'O';
    else if (newName.length >= 3) formData.value.hidden_name = newName[0] + 'O' + newName.substring(2);
  }
});

watch([() => formData.value.class_name, () => formData.value.seat_number], ([cls, seat]) => {
  if (cls && seat && !isEditing.value) formData.value.student_id = `${cls}${String(seat).padStart(2, '0')}`;
});

const openAddModal = () => { isEditing.value = false; formData.value = { id: null, student_id: '', school_student_id: '', real_name: '', hidden_name: '', class_name: selectedClass.value, seat_number: '', pin_code: '', unlocked_themes: [] }; showModal.value = true; };
const openEditModal = (stu) => { isEditing.value = true; formData.value = { ...stu, unlocked_themes: stu.unlocked_themes || [] }; showModal.value = true; };

const formatDateTime = (dateString) => {
  if (!dateString) return '--';
  const d = new Date(dateString);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')} ${String(d.getHours()).padStart(2,'0')}:${String(d.getMinutes()).padStart(2,'0')}`;
};

const parseDevice = (ua) => {
  if (!ua) return '未知設備';
  if (ua.includes('iPhone')) return '📱 iPhone';
  if (ua.includes('iPad')) return '📱 iPad';
  if (ua.includes('Android')) return '📱 Android';
  if (ua.includes('Windows')) return '💻 Windows';
  if (ua.includes('Mac OS')) return '💻 Mac';
  return '🖥️ 其他';
};

const openStudentHistory = async (student) => {
  selectedStudent.value = student;
  isHistoryLoading.value = true;
  showStudentHistoryModal.value = true;
  
  const { data: logs } = await supabase.from('login_logs').select('*').eq('student_id', student.student_id).order('login_time', { ascending: false });
    
  studentLoginLogs.value = (logs || []).map(log => {
    let durationStr = '約 10 分鐘 (系統自動登出)';
    if (log.logout_time) {
      const diff = new Date(log.logout_time) - new Date(log.login_time);
      durationStr = Math.max(1, Math.round(diff / 60000)) + ' 分鐘';
    } else {
      const diff = Date.now() - new Date(log.login_time);
      if (diff < 600000) {
        durationStr = '在線中 / 尚未登出';
      }
    }
    return { ...log, durationStr, login_time_fmt: formatDateTime(log.login_time) };
  });

  const { data: games } = await supabase.from('game_records').select('game_type, version, volume, unit_played').eq('student_id', student.student_id);
    
  const stats = {};
  const units = new Set();
  
  (games || []).forEach(g => {
    stats[g.game_type] = (stats[g.game_type] || 0) + 1;
    const unitStr = `${g.version || ''} ${g.volume || ''} ${g.unit_played || ''}`.trim();
    if (unitStr) units.add(unitStr);
  });
  
  gameStats.value = stats;
  playedUnitsList.value = Array.from(units);
  isHistoryLoading.value = false;
};

const handleImportCsv = (e) => {
  const file = e.target.files[0]; if (!file) return;
  isUploading.value = true;
  Papa.parse(file, {
    header: true, skipEmptyLines: true,
    complete: async (results) => {
      try {
        const valueOf = (row, ...keys) => {
          const key = keys.find(item => row[item] !== undefined && row[item] !== null);
          return key ? String(row[key]).trim() : '';
        };
        const includesSchoolStudentIds = results.data.some(row => valueOf(row, 'school_student_id', 'official_student_id', '學號'));

        if (includesSchoolStudentIds) {
          if (!studentNumberSchemaAvailable.value) throw new Error('正式學號資料庫欄位尚未建立，請先執行本次 Supabase SQL 設定。');
          const importRows = results.data.map((row, index) => ({
            line: index + 2,
            className: valueOf(row, 'class_name', '班級') || selectedClass.value,
            seatNumber: Number(valueOf(row, 'seat_number', '座號')),
            realName: valueOf(row, 'real_name', '姓名'),
            schoolStudentId: valueOf(row, 'school_student_id', 'official_student_id', '學號')
          })).filter(row => row.schoolStudentId);

          const errors = [];
          const seenIds = new Set();
          for (const row of importRows) {
            if (!/^7(?:0[1-9]|10)$/.test(row.className)) errors.push(`第 ${row.line} 列：第一階段僅允許 701～710 班`);
            if (!Number.isInteger(row.seatNumber) || row.seatNumber < 1 || row.seatNumber > 99) errors.push(`第 ${row.line} 列：座號不正確`);
            if (!/^\d{7,12}$/.test(row.schoolStudentId)) errors.push(`第 ${row.line} 列：正式學號格式不正確`);
            if (seenIds.has(row.schoolStudentId)) errors.push(`第 ${row.line} 列：正式學號 ${row.schoolStudentId} 在檔案中重複`);
            seenIds.add(row.schoolStudentId);
            if (!isSuperAdmin && !allowedRegularClasses.includes(row.className)) errors.push(`第 ${row.line} 列：無權管理 ${row.className} 班`);
          }
          if (!importRows.length) errors.push('檔案中沒有可匯入的正式學號');
          if (errors.length) throw new Error(errors.slice(0, 12).join('\n'));

          const targetClasses = [...new Set(importRows.map(row => row.className))];
          const { data: existingStudents, error: fetchError } = await supabase.from('students')
            .select('id,class_name,seat_number,real_name,school_student_id')
            .in('class_name', targetClasses);
          if (fetchError) throw fetchError;

          const updates = [];
          for (const row of importRows) {
            const student = (existingStudents || []).find(item => String(item.class_name) === row.className && Number(item.seat_number) === row.seatNumber);
            if (!student) {
              errors.push(`第 ${row.line} 列：找不到 ${row.className} 班 ${row.seatNumber} 號`);
              continue;
            }
            if (row.realName && student.real_name !== row.realName) {
              errors.push(`第 ${row.line} 列：姓名不一致（資料庫：${student.real_name}／CSV：${row.realName}）`);
              continue;
            }
            updates.push({ ...row, databaseId: student.id });
          }
          if (errors.length) throw new Error(errors.slice(0, 12).join('\n'));

          for (let i = 0; i < updates.length; i += 15) {
            const batch = updates.slice(i, i + 15);
            const responses = await Promise.all(batch.map(row => supabase.from('students')
              .update({ school_student_id: row.schoolStudentId })
              .eq('id', row.databaseId)));
            const failed = responses.find(response => response.error);
            if (failed) throw failed.error;
          }
          const skipped = results.data.length - importRows.length;
          alert(`✅ 已為 ${updates.length} 位七年級學生更新正式學號。${skipped ? `\n另有 ${skipped} 列未填學號，已略過。` : ''}`);
          await fetchStudents();
          return;
        }

        const cleanData = [];
        const phoneSuffix = schoolPhone.value.slice(-4);
        for (const row of results.data) {
          const rName = row.real_name ? String(row.real_name).trim() : '';
          const seat = row.seat_number ? String(row.seat_number).trim() : '';
          const cls = selectedClass.value;
          if (rName && cls && seat) {
            const strokesArray = await getStrokeArrayAsync(rName);
            const pCode = strokesArray.join('') + phoneSuffix;
            const hName = rName.length === 2 ? rName[0] + 'O' : (rName.length >= 3 ? rName[0] + 'O' + rName.substring(2) : rName);
            cleanData.push({
              student_id: `${cls}${seat.padStart(2, '0')}`,
              class_name: cls, seat_number: seat, real_name: rName, hidden_name: hName, pin_code: pCode
            });
          }
        }

        if (!cleanData.length) throw new Error('請檢查 CSV 格式（需有 seat_number 與 real_name）');
        const { error } = await supabase.from('students').insert(cleanData);
        if (error) throw error;
        alert(`✅ 成功匯入 ${cleanData.length} 位學生到 ${selectedClass.value} 班！`);
        await refreshClasses();
        await fetchStudents();
      } catch (error) {
        alert('❌ 匯入失敗：\n' + (error?.message || String(error)));
      } finally {
        isUploading.value = false;
        e.target.value = '';
      }
    }
  });
};

const exportToCSV = () => {
  if (students.value.length === 0) { alert('沒有資料可匯出！'); return; }
  const csvContent = "data:text/csv;charset=utf-8,\uFEFF"
    + "class_name,seat_number,real_name,school_student_id\n"
    + students.value.map(s => `${s.class_name},${s.seat_number},${s.real_name},${s.school_student_id || ''}`).join("\n");

  const encodedUri = encodeURI(csvContent);
  const link = document.createElement("a");
  link.setAttribute("href", encodedUri);
  link.setAttribute("download", `students_${selectedClass.value}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
};

const saveStudent = async () => {
  if (!formData.value.student_id || !formData.value.real_name || !formData.value.pin_code) { alert('必填欄位不可為空！'); return; }
  const officialId = formData.value.school_student_id?.trim() || '';
  if (officialId && !/^\d{7,12}$/.test(officialId)) { alert('正式學號必須是 7～12 位數字！'); return; }
  if (officialId && !/^7(?:0[1-9]|10)$/.test(String(formData.value.class_name))) { alert('第一階段僅開放 701～710 班設定正式學號！'); return; }
  
  if (!isSuperAdmin && !allowedRegularClasses.includes(formData.value.class_name)) {
    alert('您無權修改此班級的資料！');
    return;
  }

  const seat = Number(formData.value.seat_number);
  if (!Number.isInteger(seat) || seat < 1) { alert('請輸入有效座號！'); return; }
  const { data: classmates, error: classError } = await supabase.from('students')
    .select('id,seat_number').eq('class_name', formData.value.class_name);
  if (classError) { alert('無法核對班級座號：' + classError.message); return; }
  if (classmates?.some(student => student.id !== formData.value.id && Number(student.seat_number) === seat)) {
    alert('此班級已有相同座號的學生，請先核對名單。');
    return;
  }

  const payload = {
    real_name: formData.value.real_name, hidden_name: formData.value.hidden_name,
    class_name: formData.value.class_name, seat_number: formData.value.seat_number, pin_code: String(formData.value.pin_code).trim(), unlocked_themes: formData.value.unlocked_themes 
  };
  // 編輯班級、座號或正式學號時，不變更遊戲紀錄參照的內部帳號。
  if (!isEditing.value) payload.student_id = formData.value.student_id;
  if (studentNumberSchemaAvailable.value) payload.school_student_id = officialId || null;
  const { error } = isEditing.value
    ? await supabase.from('students').update(payload).eq('id', formData.value.id)
    : await supabase.from('students').insert([payload]);
  if (error) { alert('儲存失敗：' + error.message); return; }
  
  showModal.value = false;
  await refreshClasses(); // 若新增了新班級，刷新清單
  fetchStudents();
};

const deleteStudent = async (id) => {
  if (!confirm('⚠️ 確定要刪除該名學生？')) return;
  await supabase.from('students').delete().eq('id', id); fetchStudents();
};

// 🌟 新增：重新命名班級 (僅總管理員)
const renameClass = async (oldName) => {
  const newName = prompt(`請輸入新的班級名稱 (原名稱: ${oldName})：\n⚠️ 系統會將該班【所有學生】的班級同步更新。`, oldName);
  if (!newName || newName.trim() === '' || newName === oldName) return;
  
  if (!confirm(`確定要將【${oldName}】班改名為【${newName.trim()}】班嗎？`)) return;

  isLoading.value = true;
  const { error } = await supabase.from('students').update({ class_name: newName.trim() }).eq('class_name', oldName);
  if (error) {
    alert('修改失敗：' + error.message);
  } else {
    alert('✅ 班級名稱修改成功！');
    await refreshClasses();
    selectedClass.value = newName.trim();
  }
  isLoading.value = false;
};

// 🌟 新增：刪除整個班級 (僅總管理員)
const deleteClass = async (className) => {
  if (!confirm(`⚠️ 嚴重警告！確定要刪除整個【${className}】班以及裡面的「所有學生資料」嗎？\n刪除後將無法還原！`)) return;
  
  const confirmText = prompt(`為防止誤刪，請輸入「${className}」以確認刪除：`);
  if (confirmText !== className) {
    alert('輸入錯誤，已取消刪除操作。');
    return;
  }

  isLoading.value = true;
  const { error } = await supabase.from('students').delete().eq('class_name', className);
  if (error) {
    alert('刪除失敗：' + error.message);
  } else {
    alert(`✅ 【${className}】班已成功刪除！`);
    await refreshClasses();
    selectedClass.value = displayClasses.value.length > 0 ? displayClasses.value[0] : '';
  }
  isLoading.value = false;
};
</script>

<template>
  <div class="admin-container">
    <div class="header">
      <h1>🧑‍🎓 學生名單管理</h1>
      <p class="role-badge">
        目前身分：{{ authCookie?.name || '未知' }} 
        <span v-if="isSuperAdmin">(總管理員)</span>
      </p>
    </div>

    <div class="top-actions">
      <NuxtLink to="/admin" class="retro-btn back-btn">← 控制中心</NuxtLink>
      
      <div class="right-actions">
        <a href="#special-classes" class="retro-btn">📚 學習扶助／特殊班級</a>
        <button class="retro-btn export-btn" @click="exportToCSV" :disabled="isLoading">📊 匯出名單</button>
        <input type="file" accept=".csv" id="student-csv" @change="handleImportCsv" style="display:none" :disabled="isUploading"/>
        <label for="student-csv" class="retro-btn csv-btn" title="可匯入新班級名單，或以班級、座號、姓名、學號欄位更新正式學號">{{ isUploading ? '處理資料中...' : '📁 匯入(CSV)' }}</label>
        <button class="retro-btn add-btn" @click="openAddModal">➕ 新增</button>
      </div>
    </div>

    <div class="filters-panel retro-element">
      <div class="filter-group">
        <label>選擇班級：</label>
        <select v-model="selectedClass" class="retro-input-class">
          <option v-if="displayClasses.length === 0" value="">(無授權班級)</option>
          <option v-for="cls in displayClasses" :key="cls" :value="cls">
            {{ cls }} 班
          </option>
        </select>
        
        <!-- 🌟 新增：班級批次操作按鈕 -->
        <button v-if="isSuperAdmin && selectedClass" class="action-btn edit" @click="renameClass(selectedClass)" title="修改班級名稱">✏️</button>
        <button v-if="isSuperAdmin && selectedClass" class="action-btn del" @click="deleteClass(selectedClass)" title="刪除整個班級">🗑️</button>
      </div>
    </div>

    <div class="table-container retro-element">
      <p v-if="isLoading" class="loading-msg">⏳ 讀取中...</p>
      <p v-else-if="displayClasses.length === 0" class="empty-msg">您目前沒有被授權管理任何班級，請聯繫管理員。</p>
      <table v-else class="retro-table">
        <thead><tr><th>班級</th><th>座號</th><th>🎮 遊戲紀錄識別碼</th><th>🪪 正式學號</th><th>真實姓名 (點擊查看)</th><th>🔑 筆畫密碼</th><th>🎵 解鎖風格數</th><th>操作</th></tr></thead>
        <tbody>
          <tr v-if="students.length === 0"><td colspan="8" class="empty-msg">此班級目前沒有學生資料。</td></tr>
          <tr v-for="stu in students" :key="stu.id">
            <td>{{ stu.class_name }}</td><td>{{ stu.seat_number }}</td><td><strong>{{ stu.student_id }}</strong></td>
            <td><strong>{{ stu.school_student_id || '—' }}</strong></td>
            <td>
              <button class="student-name-link" @click="openStudentHistory(stu)" title="點擊查看登入與遊戲紀錄">
                🔍 <strong>{{ stu.real_name }}</strong>
              </button>
            </td>
            <td style="color:var(--danger-color); font-weight:bold;">{{ stu.pin_code }}</td>
            <td><span class="badge" :class="stu.unlocked_themes?.length > 0 ? 'bgm-badge' : 'none-badge'">{{ stu.unlocked_themes?.length || 0 }} 款</span></td>
            <td><button class="action-btn edit" @click="openEditModal(stu)" title="編輯學生">✏️</button><button class="action-btn del" @click="deleteStudent(stu.id)" title="刪除學生">🗑️</button></td>
          </tr>
        </tbody>
      </table>
    </div>

    <SpecialClassManager :allowed-classes="allowedClasses" :is-super-admin="isSuperAdmin" :teacher-name="authCookie?.name || ''" />

    <div v-if="showStudentHistoryModal" class="modal-overlay">
      <div class="modal-box retro-element dashboard-modal">
        <h2 style="margin-top:0; border-bottom: 2px dashed var(--border-color); padding-bottom: 10px; color: var(--danger-color);">
          🧑‍🎓 {{ selectedStudent?.class_name }}班 {{ selectedStudent?.real_name }} 的學習足跡
        </h2>
        
        <div v-if="isHistoryLoading" class="loading-msg">⏳ 正在調閱資料庫...</div>
        <div v-else class="history-content">
          
          <div class="dashboard-section">
            <h3>🎮 遊戲參與統計</h3>
            <div class="stats-grid">
              <div v-for="(count, game) in gameStats" :key="game" class="stat-card">
                <strong>{{ game }}</strong>
                <span class="stat-count">{{ count }} 次</span>
              </div>
              <div v-if="Object.keys(gameStats).length === 0" class="empty-text">尚無遊戲紀錄，快提醒他去闖關！</div>
            </div>
            
            <div style="margin-top: 15px;">
              <strong>📖 挑戰過的範圍 (版本 / 冊數 / 單元)：</strong>
              <div class="tags-container">
                <span v-for="unit in playedUnitsList" :key="unit" class="unit-tag">{{ unit }}</span>
                <span v-if="playedUnitsList.length === 0" class="empty-text">無</span>
              </div>
            </div>
          </div>

          <div class="dashboard-section">
            <h3>🕒 歷史登入紀錄與時長</h3>
            <div class="logs-table-wrapper">
              <table class="retro-table logs-table">
                <thead><tr><th>登入時間</th><th>停留時間</th><th>設備</th><th>IP 位址</th></tr></thead>
                <tbody>
                  <tr v-if="studentLoginLogs.length === 0"><td colspan="4" class="empty-text" style="text-align:center;">無登入紀錄</td></tr>
                  <tr v-for="log in studentLoginLogs" :key="log.id">
                    <td>{{ log.login_time_fmt }}</td>
                    <td style="color:var(--success-color); font-weight:bold;">{{ log.durationStr }}</td>
                    <td>{{ parseDevice(log.device_info) }}</td>
                    <td>{{ log.ip_address || '未知' }}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

        </div>

        <div class="modal-actions" style="margin-top: 20px;">
          <button class="retro-btn cancel-btn" style="width:100%" @click="showStudentHistoryModal = false">關閉儀表板</button>
        </div>
      </div>
    </div>

    <div v-if="showModal" class="modal-overlay">
      <div class="modal-box retro-element">
        <h2>{{ isEditing ? '✏️ 編輯學生' : '➕ 新增學生' }}</h2>
        <div class="form-grid">
          <div class="input-group"><label>1. 班級 (受權限保護)</label><input type="text" v-model="formData.class_name" class="retro-input" :disabled="!isSuperAdmin" /></div>
          <div class="input-group"><label>2. 座號</label><input type="number" v-model="formData.seat_number" class="retro-input" /></div>
          <div class="input-group"><label>3. 🎮 遊戲紀錄識別碼 *</label><input type="text" v-model="formData.student_id" class="retro-input" :disabled="isEditing" placeholder="新增時自動產生；編輯後保持不變" /></div>
          <div class="input-group"><label>4. 🪪 正式學號</label><input type="text" inputmode="numeric" v-model="formData.school_student_id" class="retro-input" :disabled="!studentNumberSchemaAvailable" :placeholder="studentNumberSchemaAvailable ? '七年級例如：1150001' : '請先執行本次 Supabase SQL 設定'" /></div>
          <div class="input-group"><label>5. 真實姓名 *</label><input type="text" v-model="formData.real_name" class="retro-input" /></div>
          <div class="input-group"><label>6. 顯示名稱</label><input type="text" v-model="formData.hidden_name" class="retro-input" /></div>
          <div class="input-group highlight-input"><label>🔑 筆畫密碼 *</label><input type="text" v-model="formData.pin_code" class="retro-input" placeholder="自動計算" /></div>
        </div>
        
        <div class="unlock-section" v-if="isEditing">
          <label class="section-title">🎁 解鎖風格管理 (共解鎖 {{ formData.unlocked_themes.length }} 款)</label>
          <div class="themes-grid">
            <label v-for="theme in allThemes" :key="theme.id" class="theme-checkbox" :title="theme.desc">
              <input type="checkbox" :value="theme.id" v-model="formData.unlocked_themes" />
              <span>{{ theme.name }}</span>
            </label>
          </div>
        </div>
        
        <div class="modal-actions"><button class="retro-btn save-btn" @click="saveStudent">💾 儲存</button><button class="retro-btn cancel-btn" @click="showModal = false">❌ 取消</button></div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.admin-container { padding: 20px; max-width: 1000px; margin: 0 auto; box-sizing: border-box; }
.header h1 { text-align: center; color: var(--text-main); margin: 0 0 5px 0; font-weight: 900;}
.role-badge { text-align: center; color: var(--info-color); font-weight: bold; margin-bottom: 20px; background: var(--info-bg); padding: 5px 15px; border-radius: 20px; display: inline-block; border: 2px solid var(--info-color);}
.header { text-align: center; }

.top-actions { display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; flex-wrap: wrap; gap: 10px;}
.right-actions { display: flex; gap: 10px; flex-wrap: wrap;}

.filters-panel { background: var(--box-bg); padding: 15px 20px; display: flex; gap: 20px; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-box); margin-bottom: 20px; align-items: center;}
.filter-group { display: flex; align-items: center; gap: 10px; font-weight: bold; color: var(--text-main); }
.retro-input-class { padding: 8px 12px; border: 2px solid var(--border-color); border-radius: 8px; font-size: 1.1rem; font-family: inherit; font-weight: bold; min-width: 150px; background: var(--input-bg); color: var(--text-main);}

.retro-btn { padding: 10px 15px; font-weight: 900; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); box-shadow: var(--shadow-btn); background: var(--box-bg); color: var(--text-main); text-decoration: none; cursor: pointer; transition: all 0.15s;}
.retro-btn:active:not(.disabled) { transform: var(--transform-active); box-shadow: var(--shadow-btn-active); }
.retro-btn:disabled { opacity: 0.6; cursor: not-allowed; }
.add-btn { background-color: var(--btn-primary-bg); color: var(--btn-primary-text); }
.csv-btn { background-color: var(--success-bg); color: var(--success-color); cursor: pointer; border-color: var(--success-color); }
.export-btn { background: var(--info-bg); color: var(--text-main); }

.table-container { background: var(--box-bg); border: var(--box-border-width) solid var(--border-color); border-radius: var(--radius-box); box-shadow: var(--shadow-box); overflow-x: auto; color: var(--text-main);}
.retro-table { width: 100%; border-collapse: collapse; text-align: left; }
.retro-table th, .retro-table td { padding: 12px; border-bottom: 2px solid var(--border-color); white-space: nowrap; }
.retro-table th { background: var(--tab-bg); font-weight: 900; }

.empty-msg { text-align: center; padding: 30px; color: var(--text-muted); font-weight: bold;}

.student-name-link { background: var(--info-bg); border: var(--border-width) solid var(--border-color); border-radius: 6px; padding: 6px 12px; cursor: pointer; font-size: 1rem; font-weight: 900; color: var(--text-main); transition: all 0.2s; box-shadow: 2px 2px 0px var(--border-color); }
.student-name-link:hover { background: var(--tab-active-bg); color: var(--tab-active-text); transform: translate(1px, 1px); box-shadow: 1px 1px 0px var(--border-color); }
.student-name-link:active { transform: translate(2px, 2px); box-shadow: none; }

.badge { padding: 4px 8px; border-radius: 12px; font-size: 0.85rem; font-weight: bold; }
.bgm-badge { background: var(--success-bg); color: var(--success-color); border: 1px solid var(--success-color); }
.none-badge { background: var(--tab-bg); color: var(--text-muted); border: 1px dashed var(--text-muted); }
.action-btn { background: none; border: none; font-size: 1.3rem; cursor: pointer; transition: transform 0.1s;}
.action-btn:hover { transform: scale(1.2); }

.modal-overlay { position: fixed; top: 0; left: 0; width: 100%; height: 100%; background: rgba(0,0,0,0.7); display: flex; justify-content: center; align-items: center; z-index: 100; padding: 20px; box-sizing: border-box;}
.modal-box { background: var(--box-bg); border: var(--box-border-width) solid var(--border-color); border-radius: var(--radius-box); padding: 25px; width: 100%; max-width: 650px; max-height: 90vh; overflow-y: auto; color: var(--text-main); box-shadow: var(--shadow-box); }
.form-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 15px; margin-bottom: 20px; }
.input-group { display: flex; flex-direction: column; } .input-group label { font-weight: bold; margin-bottom: 5px; }
.retro-input { padding: 10px; border: var(--border-width) solid var(--border-color); border-radius: var(--radius-element); background: var(--input-bg); color: var(--text-main); font-family: inherit; font-weight: bold; }
.retro-input:disabled { opacity: 0.6; cursor: not-allowed; }
.highlight-input .retro-input { border: 2px solid var(--danger-color); background: var(--danger-bg); }
.unlock-section { background: var(--tab-bg); border: 2px dashed var(--border-color); border-radius: var(--radius-element); padding: 15px; margin-bottom: 20px; }
.section-title { font-weight: 900; font-size: 1.1rem; display: block; margin-bottom: 15px; color: var(--danger-color); border-bottom: 1px solid var(--border-color); padding-bottom: 8px;}
.themes-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(140px, 1fr)); gap: 10px; max-height: 250px; overflow-y: auto; padding-right: 10px; }
.theme-checkbox { display: flex; align-items: center; gap: 6px; font-size: 0.9rem; cursor: pointer; background: var(--box-bg); padding: 6px; border: 1px solid var(--border-color); border-radius: 4px; position: relative;}
.theme-checkbox:hover { border-color: var(--success-color); }
.theme-checkbox input { accent-color: var(--text-main); width: 16px; height: 16px; cursor: pointer; }
.modal-actions { display: flex; justify-content: flex-end; gap: 10px; margin-top: 10px; }
.save-btn { background: var(--btn-primary-bg); color: var(--btn-primary-text); } .cancel-btn { background: var(--tab-bg); color: var(--text-main); }

.dashboard-modal { max-width: 800px; }
.dashboard-section { background: var(--tab-bg); border: 2px solid var(--border-color); border-radius: var(--radius-element); padding: 15px; margin-bottom: 15px; }
.dashboard-section h3 { margin-top: 0; color: var(--text-main); border-bottom: 1px dashed var(--border-color); padding-bottom: 5px;}
.stats-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(150px, 1fr)); gap: 10px; }
.stat-card { background: var(--box-bg); padding: 10px; border: var(--border-width) solid var(--border-color); border-radius: 6px; display: flex; flex-direction: column; align-items: center; gap: 5px; text-align: center; }
.stat-count { font-size: 1.2rem; font-weight: 900; color: var(--danger-color); }
.tags-container { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
.unit-tag { background: var(--btn-secondary-bg); color: var(--btn-secondary-text); padding: 4px 8px; border: 1px solid var(--border-color); border-radius: 4px; font-size: 0.85rem; font-weight: bold; }
.logs-table-wrapper { max-height: 250px; overflow-y: auto; border: 1px solid var(--border-color); }
.logs-table th { background: var(--info-bg); position: sticky; top: 0; z-index: 1; }
.empty-text { color: var(--text-muted); font-weight: bold; font-style: italic; }
</style>
