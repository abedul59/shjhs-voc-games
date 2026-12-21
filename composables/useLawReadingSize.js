import { onMounted } from 'vue';

export const LAW_READING_SIZES = [85, 100, 115, 130, 150, 175, 200];
export const DEFAULT_LAW_READING_SIZE = 100;
const STORAGE_KEY = 'law-reader-text-size';

export function useLawReadingSize() {
  const size = useState('law-reader-text-size', () => DEFAULT_LAW_READING_SIZE);
  const restored = useState('law-reader-text-size-restored', () => false);
  onMounted(() => {
    if (restored.value) return;
    restored.value = true;
    try {
      const stored = Number(localStorage.getItem(STORAGE_KEY));
      if (LAW_READING_SIZES.includes(stored)) size.value = stored;
    } catch {
      // The current reading size is still usable when browser storage is unavailable.
    }
  });
  return size;
}

export function setLawReadingSize(size, value) {
  size.value = value;
  try {
    localStorage.setItem(STORAGE_KEY, String(value));
  } catch {
    // Keep the selected size for the current visit.
  }
}
