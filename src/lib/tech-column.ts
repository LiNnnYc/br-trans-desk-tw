// 技術專欄（tech-column collection）的共用工具：列表頁與文章頁共用，避免各寫一份而走樣。
import type { CollectionEntry } from 'astro:content';

export type TechColumnEntry = CollectionEntry<'tech-column'>;

/** 由新到舊；同日再以 slug 排序，確保每次 build 的順序一致。 */
export function sortTechColumn(entries: TechColumnEntry[]): TechColumnEntry[] {
  return [...entries].sort(
    (a, b) =>
      b.data.published.getTime() - a.data.published.getTime() ||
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
