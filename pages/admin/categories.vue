<script setup>
definePageMeta({ middleware: 'auth' });
import { ref, onMounted } from 'vue';
import { GAME_ACCESS_CATALOG, normalizeGameCategories } from '~/lib/game-access-catalog';

const supabase = useSupabaseClient();
const isLoading = ref(true);
const isSaving = ref(false);
const categories = ref([]);
const loadError = ref('');

const allGames = GAME_ACCESS_CATALOG;

onMounted(async () => {
  try {
    const { data, error } = await supabase.from('system_settings').select('game_categories').eq('id', 1).single();
    if (error) throw error;
    categories.value = normalizeGameCategories(data?.game_categories);
  } catch (error) {
    loadError.value = `分類設定載入失敗：${error.message || '請稍後重新整理頁面。'}`;
  } finally {
    isLoading.value = false;
  }
});

const addCategory = () => {
  categories.value.push({ id: 'cat_' + Date.now(), name: '🏷️ 新分類名稱', games: [] });
};

const removeCategory = (index) => {
  if(confirm('確定要刪除這個分類嗎？')) categories.value.splice(index, 1);
};

const moveUp = (index) => {
  if (index === 0) return;
  const temp = categories.value[index];
  categories.value[index] = categories.value[index - 1];
  categories.value[index - 1] = temp;
};

const assignGame = (category, gameId, checked) => {
  if (checked) {
    for (const item of categories.value) item.games = item.games.filter(id => id !== gameId);
    category.games.push(gameId);
  } else {
    category.games = category.games.filter(id => id !== gameId);
  }
};

const saveSettings = async () => {
  if (isLoading.value || isSaving.value || loadError.value) return;
  isSaving.value = true;
  try {
    const nextCategories = normalizeGameCategories(categories.value);
    const { error } = await supabase.from('system_settings')
      .update({ game_categories: nextCategories }).eq('id', 1).select('id').single();
    if (error) throw error;
    categories.value = nextCategories;
    alert('✅ 前台分類與排版已儲存！');
  } catch (error) {
    alert(`❌ 儲存失敗：${error.message || '請稍後再試。'}`);
  } finally {
    isSaving.value = false;
  }
};
</script>

<template>
  <div class="cat-container">
    <div class="header">
      <h1>🗂️ 前台遊戲分類與排版管理</h1>
      <div style="display: flex; gap: 10px;">
        <NuxtLink to="/admin" class="retro-btn btn-secondary" style="text-decoration:none;">返回後台</NuxtLink>
        <button class="retro-btn btn-primary" :disabled="isLoading || isSaving || !!loadError" @click="saveSettings">{{ isSaving ? '儲存中...' : '💾 儲存分類設定' }}</button>
      </div>
    </div>

    <div v-if="isLoading">載入中...</div>
    <p v-else-if="loadError" role="alert">{{ loadError }}</p>
    
    <div v-else>
      <p style="color: #666; margin-bottom: 20px;">您可以在這裡自訂前台的遊戲區塊。打勾的遊戲會出現在該分類中，分類順序也會直接影響前台顯示順序。</p>
      <p style="color: #666; margin-bottom: 20px;">每個遊戲只屬於一個分類。在新分類勾選遊戲，系統會取消原分類的勾選。</p>
      
      <p>「全班解咒」會列在遊戲選擇區，學生使用老師給的房間代碼加入。</p>
      <div v-for="(cat, index) in categories" :key="cat.id" class="cat-card">
        <div class="cat-header">
          <input v-model="cat.name" :disabled="isSaving" class="cat-title-input" placeholder="請輸入分類名稱 (例如: 📖 讀寫測驗)" />
          <div class="cat-actions">
            <button @click="moveUp(index)" :disabled="index === 0 || isSaving" class="mini-btn">⬆️ 上移</button>
            <button @click="removeCategory(index)" :disabled="isSaving" class="mini-btn btn-danger">✖ 刪除分類</button>
          </div>
        </div>
        
        <div class="games-grid">
          <label v-for="game in allGames" :key="game.id" class="game-cb" :class="{ 'is-selected': cat.games.includes(game.id) }">
            <input type="checkbox" :checked="cat.games.includes(game.id)" :disabled="isSaving" @change="assignGame(cat, game.id, $event.target.checked)" />
            {{ game.name }}
          </label>
        </div>
      </div>

      <button class="retro-btn btn-secondary" :disabled="isSaving" style="width: 100%; border: 2px dashed #888; margin-top: 20px;" @click="addCategory">
        ➕ 新增一個遊戲分類
      </button>
    </div>
  </div>
</template>

<style scoped>
.cat-container { padding: 20px; max-width: 1000px; margin: 0 auto; color: #333; }
.header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #ccc; padding-bottom: 15px; margin-bottom: 20px; }
.retro-btn { padding: 8px 15px; border-radius: 6px; font-weight: bold; cursor: pointer; border: 2px solid; transition: 0.1s; }
.btn-primary { background: #007bff; color: white; border-color: #0056b3; }
.btn-secondary { background: #e0e0e0; color: #333; border-color: #ccc; }
.btn-danger { background: #dc3545; color: white; border-color: #a71d2a; }
button:disabled { opacity: 0.6; cursor: not-allowed; }
.mini-btn { padding: 5px 10px; cursor: pointer; border-radius: 4px; border: 1px solid #ccc; font-weight: bold;}

.cat-card { background: #f8f9fa; border: 2px solid #dee2e6; border-radius: 8px; padding: 20px; margin-bottom: 20px; box-shadow: 0 4px 6px rgba(0,0,0,0.05);}
.cat-header { display: flex; justify-content: space-between; margin-bottom: 15px; align-items: center;}
.cat-title-input { font-size: 1.3rem; font-weight: bold; padding: 8px; width: 300px; border: 2px solid #ccc; border-radius: 6px; }

.games-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px; }
.game-cb { background: #fff; border: 1px solid #ccc; padding: 8px; border-radius: 6px; cursor: pointer; display: flex; align-items: center; gap: 8px; font-size: 0.9rem; transition: 0.2s;}
.game-cb.is-selected { background: #e3f2fd; border-color: #2196f3; font-weight: bold; color: #0d47a1; }
</style>
