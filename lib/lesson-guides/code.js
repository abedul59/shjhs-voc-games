/** 範例程式碼標籤：保留反斜線；以 ´ 代表反引號、§{ 代表 ${，避免與 JavaScript 樣板字串衝突。 */
export const code = (...args) => String.raw(...args).replaceAll('´', '`').replaceAll('§{', '${');

/** Go 慣例使用 tab 縮排；教材原始檔以四個空格撰寫，輸出時轉換。 */
export const goCode = (...args) => code(...args)
  .replace(/^(?: {4})+/gm, (spaces) => '\t'.repeat(spaces.length / 4));
