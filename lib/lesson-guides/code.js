/**
 * Nuxt 建置時會把 typeof window、process.env.NODE_ENV、import.meta 等文字直接換成固定值，連字串內容也不例外。
 * 教材以 ¤ 斷開這些文字（例如 process¤.env.NODE_ENV），使用時再移除。
 */
export const restoreText = (text) => text.replaceAll('¤', '');

/** 範例程式碼標籤：保留反斜線；以 ´ 代表反引號、§{ 代表 ${，避免與 JavaScript 樣板字串衝突。 */
export const code = (...args) => String.raw(...args).replaceAll('´', '`').replaceAll('§{', '${').replaceAll('¤', '');

/** Go 慣例使用 tab 縮排；教材原始檔以四個空格撰寫，輸出時轉換。 */
export const goCode = (...args) => code(...args)
  .replace(/^(?: {4})+/gm, (spaces) => '\t'.repeat(spaces.length / 4));
