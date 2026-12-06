import { getOrderHistoryForSession } from '@/lib/server/backend';
import { ReportsView } from '@/views/reports/ReportsView';

type SearchParams = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string => (Array.isArray(value) ? (value[0] ?? '') : (value ?? ''));

// Server-side rendering: one page of the order history (plus the true totals) is fetched on the
// Next.js server for every request, with the visitor's own session cookie. The page number and the
// search text live in the URL (?page=2&q=budi). While it loads, (dashboard)/loading.tsx is shown;
// if the backend fails, (dashboard)/error.tsx takes over.
export default async function ReportsPage({ searchParams }: { searchParams: Promise<SearchParams> }) {
  const params = await searchParams;
  const q = first(params.q).trim().slice(0, 100);
  const page = Math.max(1, Number.parseInt(first(params.page), 10) || 1);
  const history = await getOrderHistoryForSession({ page, q });
  return <ReportsView history={history} query={q} />;
}
