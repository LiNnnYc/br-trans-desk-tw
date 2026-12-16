#!/usr/bin/env node
// IndexNow 通知（Bing、Yandex、Naver、Seznam 等共用；Google 不參與）。
// 不需要任何帳號：網站根目錄放一個金鑰檔（public/<金鑰>.txt，內容就是金鑰）
// 證明網站是我們的，再把網址清單 POST 到 api.indexnow.org。
//
// 網址一律取自「線上」的 sitemap，確保送出的都是已部署的頁面；
// 送出前也會先確認線上的金鑰檔可以讀到。所以請在 push、Actions 部署完成後再跑。
//
// 用法：
//   npm run indexnow -- --all                    送出 sitemap 全部網址（只在第一次用）
//   npm run indexnow -- --since 2026-12-15       送出 lastmod 在這天（含）之後的網址
//   npm run indexnow -- tech-column-blog/xxx/    送出指定網址（可多個；路徑或完整網址皆可，
//                                                Git Bash 下路徑請不要以 / 開頭）
//   加上 --dry-run 只列出要送的網址，不實際送出。
//
// 注意：沒有可靠日期的頁面在 sitemap 裡沒有 lastmod（見 scripts/sitemap-lastmod.mjs），
// --since 不會選到它們；改了這類頁面請直接指定網址。
// 只送有變動的網址，不要每次都 --all 重送全站。

import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

// 改網域時一併修改（另見 astro.config.mjs 的 SITE）
const SITE = 'https://tls.brdesk.tw';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const BATCH = 10000; // IndexNow 單次上限

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

function die(msg) {
  console.error(`✗ ${msg}`);
  process.exit(1);
}

function findKey() {
  const dir = join(root, 'public');
  const keys = readdirSync(dir).filter((f) => /^[0-9a-f]{32}\.txt$/.test(f));
  if (keys.length !== 1)
    die(`public/ 裡應該剛好有一個 IndexNow 金鑰檔，實際找到 ${keys.length} 個`);
  const key = keys[0].slice(0, -4);
  if (readFileSync(join(dir, keys[0]), 'utf8').trim() !== key)
    die(`金鑰檔 ${keys[0]} 的內容和檔名不一致`);
  return key;
}

async function fetchText(url) {
  const res = await fetch(url);
  if (!res.ok) die(`讀取 ${url} 失敗：HTTP ${res.status}`);
  return res.text();
}

/** 線上 sitemap 的全部網址：[{ loc, lastmod }] */
async function liveSitemap() {
  const index = await fetchText(`${SITE}/sitemap-index.xml`);
  const children = [...index.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1]);
  const entries = [];
  for (const child of children) {
    const xml = await fetchText(child);
    for (const m of xml.matchAll(/<url>(.*?)<\/url>/gs)) {
      const loc = m[1].match(/<loc>(.*?)<\/loc>/)?.[1];
      const lastmod = m[1].match(/<lastmod>(.*?)<\/lastmod>/)?.[1] ?? null;
      if (loc) entries.push({ loc, lastmod });
    }
  }
  if (entries.length === 0) die('線上 sitemap 沒有任何網址');
  return entries;
}

function toUrl(arg) {
  // Git Bash（MSYS）會把開頭是 / 的參數轉成 Windows 路徑，例如 C:/Program Files/Git/news/
  if (/^[A-Za-z]:[\\/]/.test(arg))
    die(
      `「${arg}」被 Git Bash 轉成了 Windows 路徑：請拿掉開頭的 /（寫成 news/xxx/），或改用完整網址`,
    );
  const url = arg.startsWith('http') ? arg : `${SITE}${arg.startsWith('/') ? '' : '/'}${arg}`;
  if (!url.startsWith(`${SITE}/`)) die(`不是本站網址：${arg}`);
  return url;
}

const RESPONSES = {
  200: '已接受',
  202: '已收到，金鑰驗證中（第一次送出時常見，屬正常）',
  400: '格式錯誤',
  403: '金鑰無效（線上找不到金鑰檔，或內容不符）',
  422: '網址不屬於這個網域，或金鑰不符',
  429: '送太頻繁，被暫時擋下',
};

// ---- 解析參數 ----
const args = process.argv.slice(2);
const dryRun = args.includes('--dry-run');
const all = args.includes('--all');
const sinceIdx = args.indexOf('--since');
const since = sinceIdx >= 0 ? args[sinceIdx + 1] : null;
const explicit = args.filter(
  (a, i) => !a.startsWith('--') && !(sinceIdx >= 0 && i === sinceIdx + 1),
);

const modes = [all, since !== null, explicit.length > 0].filter(Boolean).length;
if (modes !== 1) die('請指定一種模式：--all、--since YYYY-MM-DD，或列出網址（見檔頭說明）');
if (since !== null && !/^\d{4}-\d{2}-\d{2}$/.test(since))
  die(`--since 的日期格式應為 YYYY-MM-DD：${since}`);

// ---- 決定要送的網址 ----
const key = findKey();
const sitemap = await liveSitemap();
let urls;
if (all) {
  urls = sitemap.map((e) => e.loc);
} else if (since !== null) {
  urls = sitemap.filter((e) => e.lastmod && e.lastmod.slice(0, 10) >= since).map((e) => e.loc);
} else {
  urls = [...new Set(explicit.map(toUrl))];
  const known = new Set(sitemap.map((e) => e.loc));
  const unknown = urls.filter((u) => !known.has(u));
  if (unknown.length > 0)
    die(
      `線上 sitemap 沒有這些網址（打錯字，或還沒部署完成？），全部不送出：\n  ${unknown.join('\n  ')}`,
    );
}

if (urls.length === 0) {
  console.log('沒有符合條件的網址，不送出。');
  process.exit(0);
}
console.log(`共 ${urls.length} 個網址：`);
for (const u of urls.slice(0, 20)) console.log(`  ${u}`);
if (urls.length > 20) console.log(`  …另有 ${urls.length - 20} 個`);

if (dryRun) {
  console.log('（--dry-run：未送出）');
  process.exit(0);
}

// ---- 確認線上金鑰檔，然後送出 ----
const keyLocation = `${SITE}/${key}.txt`;
const liveKey = (await fetchText(keyLocation)).trim();
if (liveKey !== key) die(`線上金鑰檔內容不符：${keyLocation}`);

for (let i = 0; i < urls.length; i += BATCH) {
  const urlList = urls.slice(i, i + BATCH);
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(SITE).host, key, keyLocation, urlList }),
  });
  const note = RESPONSES[res.status] ?? (await res.text()).slice(0, 200);
  const ok = res.status === 200 || res.status === 202;
  console.log(`${ok ? '✓' : '✗'} HTTP ${res.status}：${note}（${urlList.length} 個網址）`);
  if (!ok) process.exit(1);
}
