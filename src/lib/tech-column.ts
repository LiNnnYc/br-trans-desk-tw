// 技術專欄（tech-column collection）的共用工具：列表頁與文章頁共用，避免各寫一份而走樣。
import type { CollectionEntry } from 'astro:content';

export type TechColumnEntry = CollectionEntry<'tech-column'>;

/**
 * 由新到舊；同日再依「系列名稱（不屬於系列的用 slug）」排序，同系列依 series_order 由小到大，
 * 讓同一天上架的系列文以（1）（2）（3）的順序排在一起，且每次 build 的順序一致。
 */
export function sortTechColumn(entries: TechColumnEntry[]): TechColumnEntry[] {
  const groupKey = (e: TechColumnEntry) => e.data.series ?? e.data.slug;
  return [...entries].sort(
    (a, b) =>
      b.data.published.getTime() - a.data.published.getTime() ||
      groupKey(a).localeCompare(groupKey(b)) ||
      (a.data.series_order ?? 0) - (b.data.series_order ?? 0) ||
      a.data.slug.localeCompare(b.data.slug),
  );
}

export function techColumnPath(slug: string): string {
  return `/tech-column-blog/${slug}/`;
}

/** 最後更新日；未填 updated 時等於發布日 */
export function updatedDate(entry: TechColumnEntry): Date {
  return entry.data.updated ?? entry.data.published;
}

/**
 * 同系列的所有文章（含自己），依 series_order 由小到大排序；不屬於任何系列時回傳空陣列。
 * series 與 series_order 要成對出現，同系列的 series_order 不得重複，否則直接讓 build 失敗。
 */
export function seriesEntries(entry: TechColumnEntry, all: TechColumnEntry[]): TechColumnEntry[] {
  const name = entry.data.series;
  if (!name) return [];
  const list = all.filter((e) => e.data.series === name);
  const seen = new Set<number>();
  for (const e of list) {
    const order = e.data.series_order;
    if (order === undefined) {
      throw new Error(`技術專欄「${e.data.slug}」有 series 但缺少 series_order`);
    }
    if (seen.has(order)) {
      throw new Error(`技術專欄系列「${name}」的 series_order ${order} 重複`);
    }
    seen.add(order);
  }
  return list.sort((a, b) => (a.data.series_order ?? 0) - (b.data.series_order ?? 0));
}
