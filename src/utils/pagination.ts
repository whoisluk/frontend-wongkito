// Page buttons for a pager. Shows up to 7 buttons; long lists collapse to 1 … 4 5 6 … 20.
// Same look and behaviour as the pager on the Riwayat page.
export type PageButton = number | 'gap-left' | 'gap-right';

export const pageButtons = (current: number, total: number): PageButton[] => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((n) => n >= 1 && n <= total).sort((x, y) => x - y);
  const out: PageButton[] = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev > 1) out.push(i < 3 ? 'gap-left' : 'gap-right');
    out.push(n);
  });
  return out;
};
