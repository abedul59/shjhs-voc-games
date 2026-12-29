<script setup>
import { ref, onMounted } from 'vue';
import { LAND_REGULATION_GROUPS } from '~/utils/landRegulations';
import { courseNameError, updateCustomCourse } from '~/utils/courseNoteImport';
definePageMeta({ middleware: ['auth', 'law-auth'] });
const supabase = useSupabaseClient();

// 🌟 動態科目的狀態管理
const customCourses = ref([]);
const showCourseForm = ref(false);
const editingId = ref(null);
const isSavingCourse = ref(false);
const showImport = ref(false);
const courseForm = ref({ subject: '', icon: '📖', theme_color: '#3b82f6' });

// 載入自訂科目
const fetchCustomCourses = async () => {
  const { data } = await supabase.from('custom_courses').select('*').order('created_at', { ascending: true });
  if (data) customCourses.value = data;
};

onMounted(fetchCustomCourses);

const onImported = async () => {
  showImport.value = false;
  await fetchCustomCourses();
};

// 開啟新增表單
const openAddForm = () => {
  editingId.value = null;
  courseForm.value = { subject: '', icon: '📖', theme_color: '#3b82f6' };
  showCourseForm.value = true;
};

// 開啟編輯表單
const editCourse = (course) => {
  editingId.value = course.id;
  courseForm.value = { subject: course.subject, icon: course.icon, theme_color: course.theme_color };
  showCourseForm.value = true;
};

// 儲存（包含新增與修改）
const saveCourse = async () => {
  if (!courseForm.value.subject.trim()) return alert('請輸入科目名稱！');
  
  if (editingId.value) {
    // 改名時連帶更新講次與對應的測驗題，避免變成孤兒
    const oldCourse = customCourses.value.find(c => c.id === editingId.value);
    if (!oldCourse) return alert('找不到這個科目，請重新整理頁面。');
    isSavingCourse.value = true;
    try {
      await updateCustomCourse(supabase, oldCourse, courseForm.value);
    } catch (error) {
      return alert(error.message);
    } finally {
      isSavingCourse.value = false;
    }
    alert('✅ 科目已更新！');
  } else {
    // 新增模式
    const invalid = courseNameError(courseForm.value.subject, customCourses.value.map(c => c.subject));
    if (invalid) return alert(invalid);
    const { error } = await supabase.from('custom_courses').insert([{ ...courseForm.value, subject: courseForm.value.subject.trim() }]);
    if (error) {
      if (error.code === '23505') return alert('這個科目名稱已經存在囉！');
      return alert('新增失敗：' + error.message);
    }
    alert('✅ 新科目建立成功！');
  }
  
  showCourseForm.value = false;
  fetchCustomCourses();
};

// 刪除科目
const deleteCourse = async (id, subject) => {
  if (!confirm(`確定要刪除「${subject}」這個專區嗎？\n\n(注意：這只會移除專區入口，不會刪除您在此科目建立的筆記資料，以免誤刪)`)) return;
  const { error } = await supabase.from('custom_courses').delete().eq('id', id);
  if (error) return alert('刪除失敗：' + error.message);
  fetchCustomCourses();
};
</script>

<template>
  <div class="dashboard-container">
    <div class="header">
      <NuxtLink to="/admin" class="back-btn">← 回網站主後台</NuxtLink>
      <h1>⚖️ 司律考試專區</h1>
      <p>個人專屬題庫與法典學習系統</p>
    </div>

    <NuxtLink to="/admin/law-exam/custom-note" class="custom-note-entry">
      <span class="custom-note-icon">📒</span>
      <span><strong>個人讀書筆記專區</strong><small>不限科目與講數，支援 JSON、CSV、Markdown 匯入</small></span>
    </NuxtLink>

    <div class="cards-grid">
      <NuxtLink to="/admin/law-exam/practice" class="dash-card practice-card">
        <div class="icon">🎯</div><h2>開始刷題練習</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/manage" class="dash-card manage-card">
        <div class="icon">📚</div><h2>題庫與解析管理</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/rust" class="dash-card programming-card rust-card">
        <div class="icon">🦀</div><h2>Rust 私人自學工作台</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/go" class="dash-card programming-card go-card">
        <div class="icon">ʕ◔ϖ◔ʔ</div><h2>Go 私人自學工作台</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/nuxt" class="dash-card programming-card nuxt-card">
        <div class="icon">▲</div><h2>Nuxt.js / Vue.js 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/react" class="dash-card programming-card react-card">
        <div class="icon">⚛</div><h2>React.js / Next.js 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/svelte" class="dash-card programming-card svelte-card">
        <div class="icon">S</div><h2>Svelte.js / SvelteKit 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/java-kotlin" class="dash-card programming-card java-kotlin-card">
        <div class="icon">☕</div><h2>Java / Kotlin 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/csharp" class="dash-card programming-card csharp-card">
        <div class="icon">C#</div><h2>C# / .NET 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/c-cpp" class="dash-card programming-card c-cpp-card">
        <div class="icon">C++</div><h2>C / C++ 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/python-mojo" class="dash-card programming-card python-mojo-card">
        <div class="icon">🐍🔥</div><h2>Python / Mojo 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/php" class="dash-card programming-card php-card">
        <div class="icon">PHP</div><h2>PHP 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/git" class="dash-card programming-card git-card">
        <div class="icon">⑂</div><h2>Git / GitHub 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/containers" class="dash-card programming-card containers-card">
        <div class="icon">📦</div><h2>Docker / Podman 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/dart-flutter" class="dash-card programming-card dart-flutter-card">
        <div class="icon">◢</div><h2>Dart / Flutter 私人課程</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/spanish" class="dash-card programming-card spanish-card">
        <div class="icon">🇪🇸</div><h2>西班牙語私人學習專區</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/french" class="dash-card programming-card french-card">
        <div class="icon">🇫🇷</div><h2>法語私人學習專區</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/german" class="dash-card programming-card german-card">
        <div class="icon">🇩🇪</div><h2>德語私人學習專區</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/russian" class="dash-card programming-card russian-card">
        <div class="icon">🇷🇺</div><h2>俄語私人學習專區</h2>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/korean" class="dash-card programming-card korean-card">
        <div class="icon">🇰🇷</div><h2>韓語私人學習專區</h2>
      </NuxtLink>
    </div>

    <hr class="section-divider" />

    <h3 class="section-title">🏢 地政士考試專區 <span style="font-size:14px; color:#64748b; font-weight:normal;">(不限講數，自由新增)</span></h3>
    <div class="cards-grid course-grid">
      <NuxtLink to="/admin/law-exam/land-registration-rule-course" class="dash-card course-card emerald-theme">
        <div class="icon">📜</div><div class="course-info"><span class="course-tag tag-emerald">地政士</span><h2>土地登記規則</h2></div>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/land-law-course" class="dash-card course-card amber-theme">
        <div class="icon">🏞️</div><div class="course-info"><span class="course-tag tag-amber">地政士</span><h2>土地法規</h2></div>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/land-tax-law-course" class="dash-card course-card rose-theme">
        <div class="icon">💰</div><div class="course-info"><span class="course-tag tag-rose">地政士</span><h2>土地稅法</h2></div>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/civil-and-trust-law-course" class="dash-card course-card indigo-theme">
        <div class="icon">🤝</div><div class="course-info"><span class="course-tag tag-indigo">地政士</span><h2>民法與信託法</h2></div>
      </NuxtLink>
    </div>

    <hr class="section-divider" />

    <h3 class="section-title">🎓 學分班筆記專區</h3>
    <div class="cards-grid course-grid">
      <NuxtLink to="/admin/law-exam/civil-course" class="dash-card course-card civil-theme"><div class="icon">📘</div><div class="course-info"><span class="course-tag tag-civil">學分班</span><h2>民法 55 堂課</h2></div></NuxtLink>
      <NuxtLink to="/admin/law-exam/criminal-course" class="dash-card course-card criminal-theme"><div class="icon">📕</div><div class="course-info"><span class="course-tag tag-criminal">學分班</span><h2>刑法 55 堂課</h2></div></NuxtLink>
      <NuxtLink to="/admin/law-exam/administrative-course" class="dash-card course-card admin-theme"><div class="icon">📓</div><div class="course-info"><span class="course-tag tag-admin">學分班</span><h2>行政法 55 堂課</h2></div></NuxtLink>
      <NuxtLink to="/admin/law-exam/civil-procedure-course" class="dash-card course-card cp-theme"><div class="icon">📙</div><div class="course-info"><span class="course-tag tag-cp">學分班</span><h2>民訴法 55 堂課</h2></div></NuxtLink>
      <NuxtLink to="/admin/law-exam/criminal-procedure-course" class="dash-card course-card crp-theme"><div class="icon">📗</div><div class="course-info"><span class="course-tag tag-crp">學分班</span><h2>刑訴法 55 堂課</h2></div></NuxtLink>
      <NuxtLink to="/admin/law-exam/commercial-course" class="dash-card course-card comm-theme"><div class="icon">💼</div><div class="course-info"><span class="course-tag tag-comm">學分班</span><h2>商事法 55 堂課</h2></div></NuxtLink>
      <NuxtLink to="/admin/law-exam/ip-course" class="dash-card course-card ip-theme"><div class="icon">💡</div><div class="course-info"><span class="course-tag tag-ip">學分班</span><h2>智財法 55 堂課</h2></div></NuxtLink>
    </div>

    <hr class="section-divider" />

    <h3 class="section-title">🏛️ 基礎法學專區</h3>
    <div class="cards-grid">
      <NuxtLink to="/admin/law-exam/constitutional-law" class="dash-card law-violet"><div class="icon">👑</div><h2>憲法典籍</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/civil-law" class="dash-card law-indigo"><div class="icon">🏛️</div><h2>民法典籍</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/criminal-law" class="dash-card law-rose"><div class="icon">⚖️</div><h2>刑法典籍</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/civil-procedure-law" class="dash-card law-amber"><div class="icon">📜</div><h2>民事訴訟法</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/criminal-procedure-law" class="dash-card law-emerald"><div class="icon">🚔</div><h2>刑事訴訟法</h2></NuxtLink>
    </div>

    <hr class="section-divider" />

    <h3 class="section-title">🏛️ 行政法與公務員法專區</h3>
    <div class="cards-grid">
      <NuxtLink to="/admin/law-exam/administrative-procedure-act" class="dash-card law-gray"><div class="icon">⚙️</div><h2>行政程序法</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/administrative-litigation-act" class="dash-card law-deep-purple"><div class="icon">🏛️</div><h2>行政訴訟法</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/state-compensation-law" class="dash-card law-rust"><div class="icon">💰</div><h2>國家賠償法</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/public-servants-service-act" class="dash-card law-marine"><div class="icon">👔</div><h2>公務員服務法</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/public-servants-protection-act" class="dash-card law-forest"><div class="icon">🛡️</div><h2>公務人員保障法</h2></NuxtLink>
    </div>

    <hr class="section-divider" />

    <h3 class="section-title">🗺️ 地政士法規專區</h3>
    <section v-for="group in LAND_REGULATION_GROUPS" :key="group.name" class="regulation-group">
      <h4>{{ group.name }}</h4>
      <div class="cards-grid">
        <NuxtLink v-for="law in group.laws" :key="law.slug" :to="`/admin/law-exam/land-regulations/${law.slug}`" class="dash-card" :class="law.cardClass">
          <div class="icon">{{ law.icon }}</div><h2>{{ law.title }}</h2><small v-if="law.scopeNote">限不動產相關條文</small>
        </NuxtLink>
      </div>
    </section>

    <hr class="section-divider" />

    <h3 class="section-title">🎓 教育法規專區</h3>
    <div class="cards-grid">
      <NuxtLink to="/admin/law-exam/educational-fundamental-act" class="dash-card law-teal"><div class="icon">📖</div><h2>教育基本法</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/teachers-act" class="dash-card law-cyan"><div class="icon">🧑‍🏫</div><h2>教師法</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/teachers-act-enforcement-rules" class="dash-card law-sky"><div class="icon">📋</div><h2>教師法施行細則</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/campus-bullying-prevention-guidelines" class="dash-card law-orange"><div class="icon">🛑</div><h2>校園霸凌防制準則</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/teachers-dismissal-regulations" class="dash-card law-pink"><div class="icon">🚫</div><h2>解聘不續聘辦法</h2></NuxtLink>
    </div>

    <hr class="section-divider" />

    <h3 class="section-title">📚 教育與兒少進階法規</h3>
    <div class="cards-grid">
      <NuxtLink to="/admin/law-exam/educational-personnel-employment-act" class="dash-card law-teal"><div class="icon">🧑‍💼</div><h2>教育人員任用條例</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/educational-personnel-employment-act-rules" class="dash-card law-cyan"><div class="icon">📄</div><h2>任用條例施行細則</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/teachers-leave-regulations" class="dash-card law-pink"><div class="icon">🏖️</div><h2>教師請假規則</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/children-and-youth-welfare-act" class="dash-card law-amber"><div class="icon">👶</div><h2>兒少權益保障法</h2></NuxtLink>
      <NuxtLink to="/admin/law-exam/tainan-tutoring-guidelines" class="dash-card law-gray"><div class="icon">🏫</div><h2>臺南市課輔實施要點</h2></NuxtLink>
    </div>

    <hr class="section-divider" />

    <!-- 🌟 全新的高空大 法律校外班專區 (全動態) -->
    <div class="course-heading">
      <h3 class="section-title" style="margin-bottom: 0;">🏛️ 高空大 法律校外班 <span style="font-size:14px; color:#64748b; font-weight:normal;">(不限科目，自由新增)</span></h3>
      <div class="course-heading-actions">
        <button @click="showImport = true" class="btn-toggle-add">📥 匯入筆記</button>
        <button @click="showCourseForm ? (showCourseForm = false) : openAddForm()" class="btn-toggle-add">
          {{ showCourseForm ? '取消設定' : '➕ 建立新科目' }}
        </button>
      </div>
    </div>

    <!-- ✏️ 動態新增/編輯科目的表單 -->
    <div v-if="showCourseForm" class="add-course-panel">
      <h4 style="margin: 0 0 15px 0; color: #334155;">{{ editingId ? '✏️ 編輯科目外觀' : '✨ 建立新科目' }}</h4>
      <div class="add-grid">
        <div><label>科目名稱</label><input v-model="courseForm.subject" placeholder="例如：社會學" class="add-input" /></div>
        <div><label>Emoji 圖示</label><input v-model="courseForm.icon" placeholder="🧑‍🤝‍🧑" class="add-input" /></div>
        <div><label>主題代表色</label><input type="color" v-model="courseForm.theme_color" class="color-picker" /></div>
        <div style="display: flex; align-items: flex-end;"><button @click="saveCourse" class="btn-confirm-add" :disabled="isSavingCourse">{{ editingId ? '💾 儲存變更' : '💾 建立科目' }}</button></div>
      </div>
    </div>

    <div class="cards-grid course-grid">
      <!-- 靜態卡片 -->
      <NuxtLink to="/admin/law-exam/legal-methodology-course" class="dash-card course-card cyan-theme">
        <div class="icon">🧭</div><div class="course-info"><span class="course-tag tag-cyan">校外班</span><h2>法學方法論</h2></div>
      </NuxtLink>
      <NuxtLink to="/admin/law-exam/political-science-course" class="dash-card course-card violet-theme">
        <div class="icon">🏛️</div><div class="course-info"><span class="course-tag tag-violet">校外班</span><h2>政治學</h2></div>
      </NuxtLink>
      
      <!-- 👇 這是動態長出來的科目 -->
      <NuxtLink v-for="course in customCourses" :key="course.id" :to="`/admin/law-exam/custom-course/${course.subject}`" class="dash-card course-card dynamic-theme" :style="{ '--theme-color': course.theme_color }">
        <div class="icon">{{ course.icon }}</div>
        <div class="course-info">
          <span class="course-tag dynamic-tag" :style="{ backgroundColor: course.theme_color }">自訂</span>
          <h2>{{ course.subject }}</h2>
        </div>
        <!-- 🌟 動態卡片的編輯與刪除按鈕 (滑鼠移過去才會出現) -->
        <div class="card-admin-actions">
           <button @click.prevent="editCourse(course)" class="action-btn" title="編輯科目">✏️</button>
           <button @click.prevent="deleteCourse(course.id, course.subject)" class="action-btn" title="刪除專區">🗑️</button>
        </div>
      </NuxtLink>
    </div>

    <AdminCourseNoteImportModal v-if="showImport" @close="showImport = false" @imported="onImported" />
  </div>
</template>

<style scoped>
/* 舊有樣式不變 */
.dashboard-container { font-family: sans-serif; max-width: 1100px; margin: 0 auto; padding: 40px 20px; }
.header { text-align: center; margin-bottom: 40px; }
.custom-note-entry { display: flex; align-items: center; gap: 18px; margin-bottom: 25px; padding: 20px 24px; border-radius: 16px; background: linear-gradient(135deg, #1d4ed8, #3b82f6); color: white; text-decoration: none; box-shadow: 0 4px 10px rgba(37,99,235,0.25); transition: transform 0.2s; }
.custom-note-entry:hover { transform: translateY(-3px); }
.custom-note-entry strong, .custom-note-entry small { display: block; }
.custom-note-entry strong { font-size: 20px; }
.custom-note-entry small { margin-top: 5px; font-size: 14px; opacity: 0.9; }
.custom-note-icon { font-size: 40px; }
.rust-card { background: linear-gradient(135deg, #1f2428, #9a3412) !important; color: white !important; border-color: #fb923c !important; }
.go-card { background: linear-gradient(135deg, #10252e, #087e8b) !important; color: white !important; border-color: #22d3ee !important; }
.nuxt-card { background: linear-gradient(135deg, #17132b, #075e54) !important; color: white !important; border-color: #34d399 !important; }
.react-card { background: linear-gradient(135deg, #111827, #164e63) !important; color: white !important; border-color: #61dafb !important; }
.svelte-card { background: linear-gradient(135deg, #251510, #9a3412) !important; color: white !important; border-color: #ff6a3d !important; }
.java-kotlin-card { background: linear-gradient(135deg, #3f1d0b, #5b21b6) !important; color: white !important; border-color: #f59e0b !important; }
.csharp-card { background: linear-gradient(135deg, #1e1b4b, #6d28d9) !important; color: white !important; border-color: #a78bfa !important; }
.c-cpp-card { background: linear-gradient(135deg, #0f172a, #1d4ed8) !important; color: white !important; border-color: #60a5fa !important; }
.python-mojo-card { background: linear-gradient(135deg, #1e3a5f, #c2410c) !important; color: white !important; border-color: #facc15 !important; }
.php-card { background: linear-gradient(135deg, #1e1b4b, #4f46e5) !important; color: white !important; border-color: #a5b4fc !important; }
.git-card { background: linear-gradient(135deg, #431407, #b91c1c) !important; color: white !important; border-color: #fb923c !important; }
.containers-card { background: linear-gradient(135deg, #0c4a6e, #5b21b6) !important; color: white !important; border-color: #38bdf8 !important; }
.dart-flutter-card { background: linear-gradient(135deg, #075985, #1d4ed8) !important; color: white !important; border-color: #67e8f9 !important; }
.spanish-card { background: linear-gradient(135deg, #7c2d12, #dc2626) !important; color: white !important; border-color: #fbbf24 !important; }
.french-card { background: linear-gradient(135deg, #1e3a8a, #be123c) !important; color: white !important; border-color: #f8fafc !important; }
.german-card { background: linear-gradient(135deg, #111827, #dc2626) !important; color: white !important; border-color: #facc15 !important; }
.russian-card { background: linear-gradient(135deg, #1d4ed8, #dc2626) !important; color: white !important; border-color: #f8fafc !important; }
.korean-card { background: linear-gradient(135deg, #1e3a8a, #e11d48) !important; color: white !important; border-color: #f8fafc !important; }
.programming-card,
.programming-card h2,
.programming-card .icon { color: #fff !important; }
.back-btn { color: #64748b; text-decoration: none; font-weight: bold; background: white; padding: 6px 16px; border-radius: 20px; box-shadow: 0 2px 4px rgba(0,0,0,0.05); display: inline-block; margin-bottom: 20px; transition: 0.2s;}
.back-btn:hover { background: #f1f5f9; color: #1e293b;}
.header h1 { font-size: 32px; color: #1e293b; margin: 0 0 10px 0;}
.header p { color: #64748b; font-size: 16px; margin: 0;}
.section-title { font-size: 20px; color: #334155; margin: 0 0 15px 5px; font-weight: 900;}
.section-divider { border: none; border-top: 1px dashed #cbd5e1; margin: 30px 0; }
.cards-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 15px; }
.dash-card { display: flex; flex-direction: column; justify-content: center; align-items: center; text-decoration: none; background: white; padding: 25px 15px; border-radius: 16px; text-align: center; box-shadow: 0 4px 6px -1px rgba(0,0,0,0.05); border: 2px solid transparent; transition: all 0.2s; }
.dash-card:hover { transform: translateY(-3px); box-shadow: 0 10px 15px -3px rgba(0,0,0,0.1); }
.icon { font-size: 36px; margin-bottom: 12px; transition: transform 0.2s; }
.dash-card:hover .icon { transform: scale(1.1); }
.dash-card h2 { color: #1e293b; font-size: 16px; margin: 0; font-weight: bold; line-height: 1.4;}
.course-grid { grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); }
.course-card { display: flex; flex-direction: row; justify-content: flex-start; align-items: center; gap: 15px; padding: 20px; background: #f8fafc; border: 2px solid #e2e8f0;}
.course-card .icon { margin: 0; font-size: 42px;}
.course-info { display: flex; flex-direction: column; align-items: flex-start; gap: 5px;}
.course-tag { color: white; font-size: 11px; font-weight: bold; padding: 2px 8px; border-radius: 4px; width: fit-content;}

/* 各種顏色 Tag 不變... */
.tag-civil { background: #3b82f6; } .civil-theme:hover { border-color: #3b82f6; background: white;}
.tag-criminal { background: #e11d48; } .criminal-theme:hover { border-color: #e11d48; background: white;}
.tag-admin { background: #475569; } .admin-theme:hover { border-color: #475569; background: white;}
.tag-cp { background: #d97706; } .cp-theme:hover { border-color: #d97706; background: white;}
.tag-crp { background: #059669; } .crp-theme:hover { border-color: #059669; background: white;}
.tag-comm { background: #0f766e; } .comm-theme:hover { border-color: #0f766e; background: white;}
.tag-ip { background: #7c3aed; } .ip-theme:hover { border-color: #7c3aed; background: white;}
.practice-card:hover { border-color: #3b82f6; }
.manage-card:hover { border-color: #10b981; }

.law-indigo:hover { border-color: #4f46e5; background: #eef2ff; } .law-rose:hover { border-color: #e11d48; background: #fff1f2; } .law-amber:hover { border-color: #d97706; background: #fffbeb; } .law-emerald:hover { border-color: #059669; background: #ecfdf5; } .law-violet:hover { border-color: #7c3aed; background: #f5f3ff; } .law-gray:hover { border-color: #374151; background: #f3f4f6; } .law-deep-purple:hover { border-color: #6d28d9; background: #ede9fe; } .law-rust:hover { border-color: #92400e; background: #fef3c7; } .law-marine:hover { border-color: #1e40af; background: #dbeafe; } .law-forest:hover { border-color: #065f46; background: #d1fae5; } .law-cyan:hover { border-color: #0891b2; background: #ecfeff; } .law-sky:hover { border-color: #0284c7; background: #f0f9ff; } .law-pink:hover { border-color: #ec4899; background: #fdf2f8; } .law-teal:hover { border-color: #14b8a6; background: #f0fdfa; } .law-orange:hover { border-color: #ea580c; background: #fff7ed; }
.regulation-group{margin:18px 0 30px}.regulation-group h4{margin:0 0 12px;color:#475569;font-size:17px}.regulation-group .dash-card{position:relative}.regulation-group .dash-card small{display:block;margin-top:7px;color:#64748b;font-weight:700}
.tag-emerald { background: #10b981; } .emerald-theme:hover { border-color: #10b981; background: white;}
.tag-amber { background: #f59e0b; } .amber-theme:hover { border-color: #f59e0b; background: white;}
.tag-rose { background: #e11d48; } .rose-theme:hover { border-color: #e11d48; background: white;}
.tag-indigo { background: #6366f1; } .indigo-theme:hover { border-color: #6366f1; background: white;}
.tag-cyan { background: #0891b2; } .cyan-theme:hover { border-color: #0891b2; background: white;}
.tag-violet { background: #8b5cf6; } .violet-theme:hover { border-color: #8b5cf6; background: white;}

/* 🌟 動態新增功能專屬 CSS */
.course-heading, .course-heading-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; }
.course-heading { justify-content: space-between; margin-bottom: 15px; }
.btn-toggle-add { background: #1e293b; color: white; border: none; padding: 6px 14px; border-radius: 8px; font-weight: bold; cursor: pointer; transition: 0.2s;}
.btn-toggle-add:hover { background: #334155; }
.add-course-panel { background: white; padding: 20px; border-radius: 12px; border: 1px dashed #cbd5e1; margin-bottom: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.05);}
.add-grid { display: grid; grid-template-columns: 2fr 1fr 1fr auto; gap: 15px; }
.add-grid label { display: block; font-size: 13px; font-weight: bold; color: #475569; margin-bottom: 5px;}
.add-input { width: 100%; padding: 10px; border: 1px solid #cbd5e1; border-radius: 8px; box-sizing: border-box;}
.color-picker { width: 100%; height: 40px; border: none; border-radius: 8px; cursor: pointer; padding: 0;}
.btn-confirm-add { background: #10b981; color: white; border: none; padding: 10px 20px; border-radius: 8px; font-weight: bold; cursor: pointer; height: 40px;}
.btn-confirm-add:hover { background: #059669; }

/* 🌟 動態卡片懸浮按鈕 */
.dynamic-theme { position: relative; }
.card-admin-actions { position: absolute; top: 10px; right: 10px; display: flex; gap: 5px; opacity: 0; transition: opacity 0.2s ease-in-out; }
.dynamic-theme:hover .card-admin-actions { opacity: 1; }
.action-btn { background: white; border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px; font-size: 14px; cursor: pointer; transition: 0.2s; display: flex; align-items: center; justify-content: center; box-shadow: 0 2px 4px rgba(0,0,0,0.05); }
.action-btn:hover { background: #f1f5f9; transform: scale(1.1); border-color: #94a3b8;}
.dynamic-theme:hover { border-color: var(--theme-color); background: white;}

@media (max-width: 768px) { 
  .cards-grid { grid-template-columns: 1fr 1fr; }
  .cards-grid > .dash-card:last-child:nth-child(odd) { grid-column: 1 / -1; }
  .course-grid { grid-template-columns: 1fr; }
  .course-grid > .dash-card:last-child:nth-child(odd) { grid-column: auto; }
  .add-grid { grid-template-columns: 1fr; }
  .card-admin-actions { opacity: 1; } /* 手機版常駐顯示按鈕 */
}
@media (max-width: 500px) {
  .dashboard-container { padding: 20px 15px; }
  .cards-grid { grid-template-columns: 1fr; }
  .cards-grid > .dash-card:last-child:nth-child(odd) { grid-column: auto; }
  .dash-card { padding: 20px 15px; }
  .icon { font-size: 30px; margin-bottom: 8px; }
  .dash-card h2 { font-size: 15px; }
}
</style>
