import { ref } from 'vue';

/** 同一份進度的寫入依序執行；換頁時下一頁會等上一頁存完再讀取，避免讀到舊資料。 */
const writeQueues = new Map();

export function usePrivateProgrammingProgress({ ownerKey, storageKey, createDefault, label }) {
  const supabase = useSupabaseClient();
  const isLoading = ref(false);
  const isSaving = ref(false);
  const syncError = ref('');
  const migratedFromBrowser = ref(false);
  // 讀取失敗時畫面上只有空白進度，絕不可寫回資料庫。
  let canSave = false;

  function normalize(value) {
    const fallback = createDefault();
    if (!value || typeof value !== 'object') return fallback;
    return { ...fallback, ...value, lessons: value.lessons && typeof value.lessons === 'object' ? value.lessons : {} };
  }

  function readLegacy() {
    if (!import.meta.client) return null;
    try {
      const value = JSON.parse(localStorage.getItem(storageKey) || 'null');
      return value?.lessons ? normalize(value) : null;
    } catch {
      return null;
    }
  }

  async function write(progress) {
    const { error } = await supabase
      .from('nuxt_learning_progress')
      .upsert({ owner_key: ownerKey, progress, updated_at: new Date().toISOString() }, { onConflict: 'owner_key' });
    if (error) throw error;
  }

  async function saveProgress(value) {
    if (!canSave) {
      syncError.value = '尚未成功讀取資料庫進度，為避免覆蓋原有紀錄，這次沒有保存。請重新整理後再試。';
      throw new Error('progress-not-loaded');
    }
    isSaving.value = true;
    syncError.value = '';
    const progress = normalize(value);
    const snapshot = JSON.parse(JSON.stringify(progress));
    const task = (writeQueues.get(ownerKey) || Promise.resolve()).catch(() => {}).then(() => write(snapshot));
    writeQueues.set(ownerKey, task);
    try {
      await task;
      return progress;
    } catch (error) {
      console.error(`${label} progress save failed:`, error);
      syncError.value = '無法同步至資料庫，請檢查連線後再試。';
      throw error;
    } finally {
      if (writeQueues.get(ownerKey) === task) {
        writeQueues.delete(ownerKey);
        isSaving.value = false;
      }
    }
  }

  async function loadProgress() {
    canSave = false;
    isLoading.value = true;
    syncError.value = '';
    try {
      await writeQueues.get(ownerKey)?.catch(() => {});
      const { data, error } = await supabase
        .from('nuxt_learning_progress')
        .select('progress')
        .eq('owner_key', ownerKey)
        .maybeSingle();
      if (error) throw error;
      canSave = true;
      if (data?.progress) return normalize(data.progress);
      const legacy = readLegacy();
      const initial = legacy || createDefault();
      await saveProgress(initial);
      if (legacy && import.meta.client) {
        localStorage.removeItem(storageKey);
        migratedFromBrowser.value = true;
      }
      return initial;
    } catch (error) {
      console.error(`${label} progress load failed:`, error);
      if (!canSave) syncError.value = '無法讀取資料庫進度，暫時不開放保存。請稍後重新整理。';
      return readLegacy() || createDefault();
    } finally {
      isLoading.value = false;
    }
  }

  return { isLoading, isSaving, syncError, migratedFromBrowser, loadProgress, saveProgress };
}
