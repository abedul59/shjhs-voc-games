// nuxt.config.ts
export default defineNuxtConfig({
  modules: ['@nuxtjs/supabase'],
  supabase: {
    redirect: false // 關閉預設跳轉，我們自己寫邏輯
  },
  nitro: {
    externals: {
      // Vercel 無法用 require() 載入只有 ESM 的 htmlparser2，直接打包才不會在開啟法律專區時出現 500。
      inline: ['sanitize-html', 'htmlparser2', 'domhandler', 'domutils', 'dom-serializer', 'domelementtype', 'entities']
    }
  }
})