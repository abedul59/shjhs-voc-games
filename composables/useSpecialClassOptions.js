import { computed, ref } from 'vue';
import { canAccessSpecialClass, specialClassIdFromPermission, specialClassPermission } from '~/lib/admin-class-permissions';

export function useSpecialClassOptions(permissions, isSuperAdmin) {
  const db = useSupabaseClient();
  const groups = ref([]);
  const error = ref('');
  const options = computed(() => groups.value
    .filter(group => canAccessSpecialClass(group.id, permissions(), isSuperAdmin()))
    .map(group => ({ value: specialClassPermission(group.id), label: `${group.grade} 年級｜${group.name}`, grade: String(group.grade) })));

  async function load() {
    const result = await db.from('special_classes').select('id,grade,name').order('grade').order('name');
    error.value = result.error ? '讀取特殊班級失敗。' : '';
    groups.value = result.data || [];
  }

  async function members(key) {
    if (!options.value.some(option => option.value === key)) throw new Error('沒有此特殊班級的管理權限。');
    const { data, error } = await db.from('special_class_members').select('student_id')
      .eq('special_class_id', specialClassIdFromPermission(key)).order('student_id').limit(1000);
    if (error) throw error;
    if (data.length >= 1000) throw new Error('特殊班級名單超出單次處理筆數。');
    return data.map(row => row.student_id);
  }

  return { options, error, load, members };
}
