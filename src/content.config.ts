import { defineCollection, z } from 'astro:content';
import { glob } from 'astro/loaders';

// spec §3.1 — BR 章節細項
const br = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/br' }),
  schema: z.object({
    title: z.string().min(1),
    section_id: z
      .string()
      .regex(
        /^(\d+(\.\d+)*|appendix-[a-z](\.\d+)*)$/,
        'section_id 須為點分數字（如 "3.2.2.4"）或附錄識別碼（如 "appendix-a"、"appendix-a.1.1"）',
      ),
    parent: z
      .string()
      .regex(/^(\d+(\.\d+)*|appendix-[a-z](\.\d+)*)$/)
      .optional(),
    order: z.number().int().nonnegative(),
    original_url: z.string().url(),
    original_version: z.string().min(1),
    ballot_refs: z.array(z.string()).default([]),
    translator: z.string().min(1),
    last_updated: z.coerce.date(),
    // pending-review：升版重譯完成、尚未經人工審閱。與 draft 的差別是「譯完了」，
    // 與 translated 的差別是「還沒審」——升版期間需要區分這兩者，故獨立一個狀態。
    // 不列入 lint_version_consistency.py 的 PUBLISHABLE_STATUS，所以會擋 push。
    status: z.enum(['draft', 'translated', 'reviewed', 'outdated', 'pending-review']),
    tags: z.array(z.string()).default([]),
  }),
});

// spec §3.2 — 術語表（多來源一字多義；見 memory project_glossary_multisource）
// 一個英文詞一個檔，sources[] 裝多來源譯名/定義；recommended_zh 為總覽頁顯示的推薦譯名。
const glossarySource = z.object({
  /** 來源代碼：BR｜HiPKICA｜TWCA｜（未來）NCSSR / Root Program 等 */
  source: z.string().min(1),
  /** 來源文件版本（如 "v2.2.7"、"v1.1"）；同一來源可能有不同版本各佔一筆 */
  version: z.string().optional(),
  term_zh: z.string().min(1),
  definition: z.string().min(1),
  /** 站內路徑（/server-cert-br/...）或外部文件引用字串（如「HiPKICA CP/CPS v1.1 附錄 2」） */
  ref: z.string().optional(),
});

const glossary = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/glossary' }),
  schema: z.object({
    term_en: z.string().min(1),
    abbreviation: z.string().optional(),
    /** 推薦譯名（總覽頁顯示）；BR 有的詞預設＝§1.6.1/§1.6.2 定版 */
    recommended_zh: z.string().min(1),
    /** 推薦解釋（總覽頁顯示）；與 sources 解耦、可獨立編輯，不綁定任一來源 */
    recommended_definition: z.string().min(1),
    /** 推薦譯名「參考自」哪個來源（僅標示出處用，內容不由此推導） */
    recommended_source: z.string().optional(),
    /** 各來源的譯名與定義；至少一筆 */
    sources: z.array(glossarySource).min(1),
    // 此詞在 BR 章節細項首次出現的頁面路徑（若已知）
    first_seen_at: z
      .string()
      .regex(/^\/server-cert-br\/.+\/$/, 'first_seen_at 須為 /server-cert-br/ 下的頁面路徑')
      .optional(),
    tags: z.array(z.string()).default([]),
  }),
});

// 縮寫表（與 glossary 分開、同在 /glossary/ 主頁顯示）：一縮寫一檔，sources[] 裝多來源的中文與英文全稱。
// 對應的 glossary 詞條不另存欄位，於頁面上以 glossary 的 abbreviation 比對自動連結。
const acronymSource = z.object({
  /** 來源代碼：沿用 glossary（BR｜HiPKICA｜TWCA｜BR 翻譯小站 …） */
  source: z.string().min(1),
  version: z.string().optional(),
  /** 該來源的中文名稱；部分來源（如 TWCA）只列英文全稱 */
  term_zh: z.string().optional(),
  expansion_en: z.string().optional(),
  ref: z.string().optional(),
});

const acronyms = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/acronyms' }),
  schema: z.object({
    acronym: z.string().min(1),
    /** 推薦英文全稱（表格顯示） */
    expansion_en: z.string().optional(),
    recommended_zh: z.string().min(1),
    recommended_source: z.string().optional(),
    sources: z.array(acronymSource).min(1),
    tags: z.array(z.string()).default([]),
  }),
});

// spec §3.3 — 客服爭議卡片
// 兩層結構：front-matter 的 short_answer 是封面卡片的引用區塊簡答（1–2 句、白話、不引規範原文），
// md 內文則是 /quick-reference/<slug>/ 詳細頁的完整說明（道理 → 範例 → 《基本要求》的規定）。
const quickReference = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/quick-reference' }),
  schema: z.object({
    slug: z.string().regex(/^[a-z0-9-]+$/, 'slug 須為小寫英數與連字號'),
    question: z.string().min(1),
    /** 封面卡片引用區塊的簡答：1–2 句講清楚「為什麼」，不寫節號、不引規範用詞 */
    short_answer: z.string().min(1),
    /** 卡片顯示順序（由淺入深，非章節號順序）；未填者排在最後並以章節號排序 */
    order: z.number().int().nonnegative().default(999),
    related_sections: z
      .array(z.string().regex(/^\d+(\.\d+)*$/))
      .min(1, '至少需關聯一節 BR 章節細項'),
    last_updated: z.coerce.date(),
    tags: z.array(z.string()).default([]),
  }),
});

// 更新消息（站台最新消息）：首頁列出最近數則，/news/ 為完整列表、/news/<slug>/ 為詳細頁。
// ⚠️ spec §1.1 的頂層路由清單沒有 /news/，此為使用者 2026-09-20 指示新增；web-spec-doc/ 未動。
const news = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/news' }),
  schema: z.object({
    slug: z.string().regex(/^[a-z0-9-]+$/, 'slug 須為小寫英數與連字號'),
    title: z.string().min(1),
    /** 發布日期；列表一律以此由新到舊排序 */
    date: z.coerce.date(),
    /** 分類徽章。新增分類要同時改 src/lib/news.ts 的配色表 */
    category: z.enum(['站務公告', '翻譯更新', '原文動態', '勘誤']),
    /** 列表摘要（1–2 句）；同時用作詳細頁的 meta description */
    summary: z.string().min(1),
    tags: z.array(z.string()).default([]),
  }),
});

// 技術專欄（教學型部落格文章）：/tech-column-blog/ 為列表、/tech-column-blog/<slug>/ 為文章頁。
// ⚠️ spec 沒有這個路由與 collection，為使用者 2026-12-07 指示新增；web-spec-doc/ 未動。
// 文章的用詞與寫法（例如文件名稱、client 的譯法）以各篇為準，不受全站 BR 翻譯慣例約束，
// 也不要反過來把某篇的寫法套到全站。
const techColumn = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/tech-column' }),
  schema: z.object({
    /** 網址代稱；URL 永久不變，發布後不要改 */
    slug: z.string().regex(/^[a-z0-9-]+$/, 'slug 須為小寫英數與連字號'),
    title: z.string().min(1),
    /** SEO 摘要：列表頁摘要＋ meta description＋結構化資料 description */
    description: z.string().min(1),
    /** 主題詞（結構化資料 keywords、文章頁標籤） */
    keywords: z.array(z.string()).default([]),
    /** 發布日期；列表一律以此由新到舊排序 */
    published: z.coerce.date(),
    /** 最後更新日期；未填視同發布日期 */
    updated: z.coerce.date().optional(),
    /** 系列名稱：同名的文章在文末列出整個系列供跳頁（spec 沒有，使用者 2026-12-12 指示新增） */
    series: z.string().min(1).optional(),
    /** 在系列中的順序（1 起算）；有 series 就必填，缺漏時 build 會失敗（見 lib/tech-column.ts） */
    series_order: z.number().int().positive().optional(),
  }),
});

export const collections = {
  br,
  glossary,
  acronyms,
  'quick-reference': quickReference,
  news,
  'tech-column': techColumn,
};
