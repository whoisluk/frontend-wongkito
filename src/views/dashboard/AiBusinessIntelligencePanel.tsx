'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarDays,
  ChartNoAxesCombined,
  Info,
  LoaderCircle,
  Package,
  RefreshCw,
  TrendingDown,
  TrendingUp,
  Minus,
} from 'lucide-react';
import { ApiError, api } from '@/utils/api';
import { PageJump } from '@/components/common/PageJump';
import { pageButtons } from '@/utils/pagination';

interface DailySalesPoint {
  date: string;
  transactionCount: number;
  quantitySold: number;
  revenue: number;
  estimatedGrossProfit: number;
}

type TrendDirection = 'no_sales' | 'new_demand' | 'increasing' | 'decreasing' | 'stable';

interface ErrorMetrics {
  mae: number;
  mape: number | null;
  wape: number | null;
}

// Local statistical forecast from the backend (demand-forecast.service.ts). Absent on older backends.
interface DemandForecast {
  meta: {
    status: 'ready' | 'limited_history' | 'no_history';
    method: 'weekday_smoothing' | 'moving_average' | null;
    historyDays: number;
    historyStart: string | null;
    historyEnd: string | null;
    horizonDays: number;
    forecastStart: string | null;
    dataSource: 'none' | 'simulated' | 'mixed' | 'real';
    simulatedSharePercent: number | null;
    dataNote: string | null;
  };
  accuracy: {
    holdoutDays: number;
    evaluatedBlocks: number;
    model: ErrorMetrics;
    baseline: ErrorMetrics;
    improvementPercent: number | null;
    modelSelected: boolean;
  } | null;
  totalForecast: number | null;
  daily: Array<{ date: string; weekday: string; forecastQuantity: number }>;
  trend: {
    recentWeekTotal: number;
    previousWeekTotal: number;
    changePercent: number | null;
    direction: TrendDirection;
  } | null;
}

interface AiAnalysisResponse {
  forecast?: DemandForecast | null;
  meta: {
    periodDays: number;
    forecastDays: number;
    timezone: string;
    startDate: string;
    endDate: string;
    status: 'ready' | 'no_transactions';
    generatedAt: string;
  };
  summary: {
    transactionCount: number;
    quantitySold: number;
    totalRevenue: number;
    estimatedGrossProfit: number | null;
  };
  salesTrend: {
    daily: DailySalesPoint[];
    recentAverage: number;
    previousAverage: number;
    changePercent: number | null;
    direction: 'no_sales' | 'new_demand' | 'increasing' | 'decreasing' | 'stable';
  };
  topMenus: Array<{
    menuId: string | null;
    menuName: string;
    category: string | null;
    quantitySold: number;
    revenue: number;
  }>;
  menuStock: Array<{
    menuId: string;
    menuName: string;
    isAvailable: boolean;
    currentStock: number;
    quantitySold: number;
    transactionCount: number;
    averageDailySales: number | null;
    forecastDays: number;
    forecastedDemand: number | null;
    recommendedAdditionalPortions: number | null;
    status:
      | 'insufficient_history'
      | 'no_recent_sales'
      | 'unavailable'
      | 'restock_recommended'
      | 'stock_sufficient';
  }>;
  rawMaterialStock: Array<{
    stockItemId: string;
    name: string;
    category: string;
    unit: string;
    currentStock: number;
    minimumStock: number;
    costPerUnit: number;
    supplier: string | null;
    recommendedPurchaseQuantity: number;
    estimatedPurchaseCost: number | null;
    status: 'below_minimum' | 'at_minimum' | 'above_minimum';
  }>;
  procurement: {
    menuRestockCount: number;
    rawMaterialCriticalCount: number;
    rawMaterialAtMinimumCount: number;
    estimatedPurchaseCost: number | null;
  };
}

const currency = (value: number | null): string => {
  if (value === null || !Number.isFinite(value)) return 'Belum tersedia';
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    maximumFractionDigits: 0,
  }).format(value);
};

// The menu forecast table shows this many rows per page; the rest are reached with the pager.
const MENU_STOCK_PER_PAGE = 10;

const number = (value: number | null, digits = 0): string => {
  if (value === null || !Number.isFinite(value)) return 'Belum tersedia';
  return new Intl.NumberFormat('id-ID', { maximumFractionDigits: digits }).format(value);
};

const dateLabel = (value: string): string => {
  const date = new Date(`${value}T12:00:00+07:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat('id-ID', {
    day: '2-digit',
    month: 'short',
    timeZone: 'Asia/Jakarta',
  }).format(date);
};

const trendLabel = (direction: AiAnalysisResponse['salesTrend']['direction']): string => {
  switch (direction) {
    case 'increasing': return 'Indikasi penjualan meningkat';
    case 'decreasing': return 'Indikasi penjualan menurun';
    case 'stable': return 'Penjualan relatif stabil';
    case 'new_demand': return 'Ada penjualan baru pada periode terbaru';
    default: return 'Belum ada penjualan pada periode analisis';
  }
};

const forecastMethodLabel = (method: DemandForecast['meta']['method']): string =>
  method === 'weekday_smoothing' ? 'Model pola mingguan' : 'Rata-rata 7 hari terakhir';

const menuStockLabel = (status: AiAnalysisResponse['menuStock'][number]['status']): string => {
  switch (status) {
    case 'restock_recommended': return 'Perlu penambahan';
    case 'stock_sufficient': return 'Stok mencukupi';
    case 'no_recent_sales': return 'Belum ada penjualan terbaru';
    case 'unavailable': return 'Menu tidak tersedia';
    default: return 'Data penjualan belum cukup';
  }
};

const materialStatusLabel = (status: AiAnalysisResponse['rawMaterialStock'][number]['status']): string => {
  switch (status) {
    case 'below_minimum': return 'Di bawah minimum';
    case 'at_minimum': return 'Tepat batas minimum';
    default: return 'Di atas minimum';
  }
};

const statusClass = (status: string): string => {
  if (status === 'below_minimum' || status === 'restock_recommended') {
    return 'bg-red-50 text-red-700 border-red-200';
  }
  if (status === 'at_minimum' || status === 'insufficient_history' || status === 'no_recent_sales') {
    return 'bg-amber-50 text-amber-700 border-amber-200';
  }
  if (status === 'unavailable') return 'bg-stone-100 text-stone-600 border-stone-200';
  return 'bg-emerald-50 text-emerald-700 border-emerald-200';
};

export const AiBusinessIntelligencePanel: React.FC = () => {
  const [analysis, setAnalysis] = useState<AiAnalysisResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<string | null>(null);
  const [menuStockPage, setMenuStockPage] = useState(1);

  const loadAnalysis = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await api<AiAnalysisResponse>('/api/dashboard/ai-analysis', {
        method: 'POST',
        body: {},
      });
      setAnalysis(result);
      setLastUpdated(new Date().toISOString());
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setError('Akun ini tidak memiliki izin untuk melihat analitik Owner.');
      } else if (err instanceof ApiError && err.status === 401) {
        setError('Sesi login berakhir. Silakan login kembali.');
      } else {
        setError(err instanceof Error ? err.message : 'Analisis belum dapat dimuat.');
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAnalysis();
  }, [loadAnalysis]);

  const maxDailyQuantity = useMemo(
    () => Math.max(1, ...(analysis?.salesTrend.daily.map((day) => day.quantitySold) ?? [0])),
    [analysis]
  );

  // Trend: compare two full weeks when the backend provides it. Each week holds every weekday once,
  // so a busy Saturday is not mistaken for growth. Older data falls back to the original 4-day vs 3-day comparison.
  const weeklyTrend = analysis?.forecast?.trend ?? null;
  const trendView = analysis
    ? weeklyTrend
      ? {
          direction: weeklyTrend.direction,
          changePercent: weeklyTrend.changePercent,
          previousAverage: weeklyTrend.previousWeekTotal / 7,
          recentAverage: weeklyTrend.recentWeekTotal / 7,
          previousLabel: 'Rata-rata minggu sebelumnya',
          recentLabel: 'Rata-rata 7 hari terakhir',
          note: 'Dibandingkan per minggu penuh agar lonjakan akhir pekan tidak terbaca sebagai tren.',
        }
      : {
          direction: analysis.salesTrend.direction,
          changePercent: analysis.salesTrend.changePercent,
          previousAverage: analysis.salesTrend.previousAverage,
          recentAverage: analysis.salesTrend.recentAverage,
          previousLabel: 'Rata-rata 4 hari awal',
          recentLabel: 'Rata-rata 3 hari terbaru',
          note: null as string | null,
        }
    : null;

  const trendIcon = trendView?.direction === 'increasing'
    ? <TrendingUp className="w-4 h-4" />
    : trendView?.direction === 'decreasing'
      ? <TrendingDown className="w-4 h-4" />
      : <Minus className="w-4 h-4" />;

  // Menu forecast pager. The page is clamped, so a refresh that returns fewer menus never leaves an empty page.
  const menuStockTotal = analysis?.menuStock.length ?? 0;
  const menuStockTotalPages = Math.max(1, Math.ceil(menuStockTotal / MENU_STOCK_PER_PAGE));
  const menuStockCurrentPage = Math.min(menuStockPage, menuStockTotalPages);
  const menuStockStart = (menuStockCurrentPage - 1) * MENU_STOCK_PER_PAGE;

  return (
    <section className="space-y-5" aria-labelledby="ai-business-intelligence-title">
      <div className="rounded-[16px] border border-[#FFB21A]/30 bg-[#FFF7E8] p-5 md:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="mb-1 flex items-center gap-2">
              <ChartNoAxesCombined className="h-5 w-5 text-[#F47C0B]" />
              <h2 id="ai-business-intelligence-title" className="text-sm font-extrabold uppercase tracking-wider text-[#F47C0B]">
                AI Business Intelligence
              </h2>
            </div>
            <p className="text-xs text-[#525252]">
              Analisis penjualan dan persediaan berdasarkan data Wong Kito.
            </p>
            <p className="mt-1 text-[11px] text-[#737373]">
              {analysis?.meta.startDate && analysis?.meta.endDate
                ? `${dateLabel(analysis.meta.startDate)} – ${dateLabel(analysis.meta.endDate)}`
                : 'Periode 7 hari terakhir'} · Asia/Jakarta
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAnalysis()}
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-[8px] border border-[#F47C0B]/30 bg-white px-3 py-2 text-xs font-bold text-[#9A4D06] transition-colors hover:bg-[#FFF0D5] disabled:cursor-not-allowed disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            {loading ? 'Memuat...' : 'Perbarui analisis'}
          </button>
        </div>

        <div className="mt-4 flex items-start gap-2 rounded-[10px] border border-[#F1D7A8] bg-white/80 p-3 text-[11px] leading-relaxed text-[#6B542D]">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>
            Angka dan prediksi dihitung oleh backend dari data transaksi dan persediaan. Interpretasi AI eksternal belum diaktifkan pada tahap ini.
          </p>
        </div>

        {error && (
          <div role="alert" className="mt-4 flex items-start gap-2 rounded-[10px] border border-red-200 bg-red-50 p-3 text-xs text-red-700">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {loading && !analysis ? (
        <div className="flex items-center justify-center gap-2 rounded-[12px] border border-[#F1F1EF] bg-white p-8 text-sm text-[#737373]">
          <LoaderCircle className="h-4 w-4 animate-spin" /> Memuat analisis bisnis...
        </div>
      ) : analysis ? (
        <>
          {analysis.meta.status === 'no_transactions' && (
            <div className="rounded-[12px] border border-amber-200 bg-amber-50 p-3 text-xs leading-relaxed text-amber-800">
              Belum ada transaksi yang memenuhi syarat pada periode ini. Ringkasan penjualan dan prediksi stok menu belum dapat dihitung. Pemantauan stok bahan baku tetap tersedia berdasarkan batas minimum.
            </div>
          )}

          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            <MetricCard label="Total transaksi" value={number(analysis.summary.transactionCount)} detail="Transaksi dibayar, tidak dibatalkan" />
            <MetricCard label="Produk terjual" value={number(analysis.summary.quantitySold)} detail="Total kuantitas item" />
            <MetricCard label="Total omzet" value={currency(analysis.summary.totalRevenue)} detail="Berdasarkan total transaksi" />
            <MetricCard label="Estimasi laba kotor" value={currency(analysis.summary.estimatedGrossProfit)} detail="Berdasarkan modal tersimpan" />
          </div>

          <div className="grid grid-cols-1 gap-5 xl:grid-cols-2">
            <div className="rounded-[16px] border border-[#F1F1EF] bg-white p-5 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-extrabold text-[#242424]">Tren penjualan harian</h3>
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold ${statusClass(trendView!.direction)}`}>
                  {trendIcon}
                  {trendLabel(trendView!.direction)}
                </span>
              </div>
              <div className="mt-5 grid grid-cols-7 items-end gap-2" aria-label="Grafik jumlah produk terjual per hari">
                {analysis.salesTrend.daily.map((day) => {
                  const height = day.quantitySold === 0 ? 3 : Math.max(8, (day.quantitySold / maxDailyQuantity) * 112);
                  return (
                    <div key={day.date} className="flex min-w-0 flex-col items-center gap-2">
                      <span className="text-[9px] font-semibold text-[#737373]">{number(day.quantitySold)}</span>
                      <div className="flex h-28 w-full items-end justify-center rounded-t-md bg-[#FFF7E8]">
                        <div className="w-5/6 rounded-t-md bg-[#F47C0B]" style={{ height: `${height}px` }} />
                      </div>
                      <span className="text-[9px] text-[#737373]">{dateLabel(day.date)}</span>
                    </div>
                  );
                })}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-3 border-t border-[#F1F1EF] pt-3 text-xs">
                <div>
                  <p className="text-[#737373]">{trendView!.previousLabel}</p>
                  <p className="mt-1 font-bold text-[#242424]">{number(trendView!.previousAverage, 2)} item/hari</p>
                </div>
                <div>
                  <p className="text-[#737373]">{trendView!.recentLabel}</p>
                  <p className="mt-1 font-bold text-[#242424]">{number(trendView!.recentAverage, 2)} item/hari</p>
                </div>
                <div className="col-span-2">
                  <p className="text-[#737373]">Perubahan penjualan</p>
                  <p className="mt-1 font-bold text-[#242424]">
                    {trendView!.changePercent === null ? 'Belum dapat dihitung' : `${number(trendView!.changePercent, 2)}%`}
                  </p>
                </div>
                {trendView!.note && <p className="col-span-2 text-[10px] leading-relaxed text-[#737373]">{trendView!.note}</p>}
              </div>
            </div>

            <div className="rounded-[16px] border border-[#F1F1EF] bg-white p-5 shadow-sm">
              <h3 className="text-sm font-extrabold text-[#242424]">Menu dengan penjualan tertinggi</h3>
              <p className="mt-1 text-[11px] text-[#737373]">Maksimal lima menu berdasarkan kuantitas terjual.</p>
              {analysis.topMenus.length === 0 ? (
                <EmptyState message="Belum ada data penjualan menu pada periode analisis." />
              ) : (
                <div className="mt-4 divide-y divide-[#F1F1EF]">
                  {analysis.topMenus.map((menu, index) => (
                    <div key={`${menu.menuId ?? menu.menuName}-${index}`} className="flex items-center justify-between gap-3 py-3 text-xs">
                      <div className="min-w-0">
                        <p className="truncate font-bold text-[#242424]">{index + 1}. {menu.menuName}</p>
                        <p className="mt-1 text-[10px] text-[#737373]">{menu.category ?? 'Kategori tidak tersedia'}</p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className="font-extrabold text-[#242424]">{number(menu.quantitySold)} terjual</p>
                        <p className="mt-1 text-[10px] text-[#737373]">{currency(menu.revenue)}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {analysis.forecast && <ForecastCard forecast={analysis.forecast} />}

          <div className="rounded-[16px] border border-[#F1F1EF] bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <Package className="h-4 w-4 text-[#F47C0B]" />
              <h3 className="text-sm font-extrabold text-[#242424]">Prediksi kebutuhan stok menu</h3>
            </div>
            <p className="mb-3 text-[11px] text-[#737373]">
              Estimasi kebutuhan {analysis.meta.forecastDays} hari berikutnya berdasarkan rata-rata penjualan tujuh hari lengkap.
            </p>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-left text-xs">
                <thead>
                  <tr className="bg-[#FFF7E8] text-[10px] font-bold uppercase tracking-wider text-[#737373]">
                    <th className="rounded-l-lg px-3 py-2">Menu</th>
                    <th className="px-3 py-2 text-right">Stok saat ini</th>
                    <th className="px-3 py-2 text-right">Terjual 7 hari</th>
                    <th className="px-3 py-2 text-right">Prediksi kebutuhan</th>
                    <th className="px-3 py-2 text-right">Tambahan</th>
                    <th className="rounded-r-lg px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F1EF]">
                  {analysis.menuStock.slice(menuStockStart, menuStockStart + MENU_STOCK_PER_PAGE).map((menu) => (
                    <tr key={menu.menuId}>
                      <td className="px-3 py-3 font-semibold text-[#242424]">{menu.menuName}</td>
                      <td className="px-3 py-3 text-right">{number(menu.currentStock)} porsi</td>
                      <td className="px-3 py-3 text-right">{number(menu.quantitySold)}</td>
                      <td className="px-3 py-3 text-right">{menu.forecastedDemand === null ? '—' : `${number(menu.forecastedDemand)} porsi`}</td>
                      <td className="px-3 py-3 text-right font-bold">{menu.recommendedAdditionalPortions === null ? '—' : `${number(menu.recommendedAdditionalPortions)} porsi`}</td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex rounded-full border px-2 py-1 text-[9px] font-bold ${statusClass(menu.status)}`}>
                          {menuStockLabel(menu.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Pager: same look as the Riwayat page */}
            <div className="mt-3 flex flex-col items-center justify-between gap-3 border-t border-[#F1F1EF] pt-3 text-xs text-[#525252] sm:flex-row">
              <span className="text-[11px] font-medium md:text-xs">
                {menuStockTotal === 0
                  ? 'Belum ada menu'
                  : <>Menampilkan menu <strong className="font-bold text-[#242424]">{menuStockStart + 1} – {Math.min(menuStockStart + MENU_STOCK_PER_PAGE, menuStockTotal)}</strong> dari total <strong className="font-bold text-[#242424]">{menuStockTotal}</strong> menu</>}
              </span>
              <div className="flex flex-wrap items-center justify-center gap-1.5 text-xs">
                <span className="mr-1 text-[11px] text-[#737373]">Halaman</span>
                {pageButtons(menuStockCurrentPage, menuStockTotalPages).map((item) =>
                  typeof item === 'string' ? (
                    <span key={item} className="px-1 text-[#9CA3AF]">&hellip;</span>
                  ) : (
                    <button
                      key={item}
                      type="button"
                      onClick={() => setMenuStockPage(item)}
                      className={`cursor-pointer rounded-[4px] px-2.5 py-1 text-xs font-bold transition-colors ${
                        menuStockCurrentPage === item
                          ? 'bg-[#1C1C1E] text-white'
                          : 'border border-[#D1D5DB] text-[#525252] hover:bg-stone-50'
                      }`}
                    >
                      {item}
                    </button>
                  )
                )}
                <PageJump page={menuStockCurrentPage} totalPages={menuStockTotalPages} onChange={setMenuStockPage} />
              </div>
            </div>
          </div>

          <div className="rounded-[16px] border border-[#F1F1EF] bg-white p-5 shadow-sm">
            <div className="mb-3 flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#F47C0B]" />
              <h3 className="text-sm font-extrabold text-[#242424]">Pemantauan stok bahan baku</h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[650px] text-left text-xs">
                <thead>
                  <tr className="bg-[#FFF7E8] text-[10px] font-bold uppercase tracking-wider text-[#737373]">
                    <th className="rounded-l-lg px-3 py-2">Bahan baku</th>
                    <th className="px-3 py-2 text-right">Stok saat ini</th>
                    <th className="px-3 py-2 text-right">Batas minimum</th>
                    <th className="px-3 py-2 text-right">Disarankan ditambah</th>
                    <th className="rounded-r-lg px-3 py-2">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1F1EF]">
                  {analysis.rawMaterialStock.map((item) => (
                    <tr key={item.stockItemId}>
                      <td className="px-3 py-3 font-semibold text-[#242424]">{item.name}</td>
                      <td className="px-3 py-3 text-right">{number(item.currentStock, 2)} {item.unit}</td>
                      <td className="px-3 py-3 text-right">{number(item.minimumStock, 2)} {item.unit}</td>
                      <td className="px-3 py-3 text-right font-bold">{number(item.recommendedPurchaseQuantity, 2)} {item.unit}</td>
                      <td className="px-3 py-3">
                        <span className={`inline-flex rounded-full border px-2 py-1 text-[9px] font-bold ${statusClass(item.status)}`}>
                          {materialStatusLabel(item.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 border-t border-[#F1F1EF] pt-4 sm:grid-cols-3">
              <SmallSummary label="Di bawah minimum" value={number(analysis.procurement.rawMaterialCriticalCount)} />
              <SmallSummary label="Tepat batas minimum" value={number(analysis.procurement.rawMaterialAtMinimumCount)} />
              <SmallSummary label="Estimasi biaya pengadaan" value={currency(analysis.procurement.estimatedPurchaseCost)} />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] text-[#737373]">
            <span>Data diperbarui dari database saat analisis diminta. Stok tidak diubah otomatis.</span>
            <span>{lastUpdated ? `Dimuat ${new Intl.DateTimeFormat('id-ID', { hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Jakarta' }).format(new Date(lastUpdated))} WIB` : ''}</span>
          </div>
        </>
      ) : (
        <div className="rounded-[12px] border border-[#F1F1EF] bg-white p-6 text-center text-xs text-[#737373]">
          {error ? 'Analisis belum tersedia. Periksa koneksi backend lalu coba perbarui analisis.' : 'Belum ada hasil analisis.'}
        </div>
      )}
    </section>
  );
};

const ForecastCard: React.FC<{ forecast: DemandForecast }> = ({ forecast }) => {
  const { meta, accuracy, daily, totalForecast } = forecast;
  const maxQuantity = Math.max(1, ...daily.map((day) => day.forecastQuantity));
  const isSimulated = meta.dataSource === 'simulated' || meta.dataSource === 'mixed';
  const hasForecast = meta.status !== 'no_history' && daily.length > 0;
  const metric = (m: ErrorMetrics): string =>
    `${number(m.mae, 1)} porsi/hari${m.wape === null ? '' : ` (${number(m.wape, 1)}%)`}`;

  return (
    <div className="rounded-[16px] border border-[#F1F1EF] bg-white p-5 shadow-sm">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <CalendarDays className="h-4 w-4 text-[#F47C0B]" />
            <h3 className="text-sm font-extrabold text-[#242424]">Prediksi permintaan 7 hari ke depan</h3>
          </div>
          <p className="mt-1 text-[11px] text-[#737373]">
            Jumlah porsi yang diperkirakan terjual per hari, dihitung dari seluruh riwayat penjualan.
          </p>
        </div>
        {hasForecast && (
          <div className="flex flex-wrap items-center gap-1.5">
            {isSimulated && (
              <span className="rounded-full border border-amber-200 bg-amber-50 px-2 py-1 text-[10px] font-bold text-amber-700">
                Data simulasi
              </span>
            )}
            <span className="rounded-full border border-stone-200 bg-stone-100 px-2 py-1 text-[10px] font-bold text-stone-600">
              {forecastMethodLabel(meta.method)}
            </span>
          </div>
        )}
      </div>

      {meta.dataNote && (
        <div className="mt-3 flex items-start gap-2 rounded-[10px] border border-amber-200 bg-amber-50 p-3 text-[11px] leading-relaxed text-amber-800">
          <Info className="mt-0.5 h-4 w-4 shrink-0" />
          <p>{meta.dataNote}</p>
        </div>
      )}

      {!hasForecast ? (
        <EmptyState message="Belum ada riwayat penjualan yang cukup untuk membuat prediksi. Prediksi muncul setelah ada minimal satu minggu transaksi." />
      ) : (
        <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="grid grid-cols-7 items-end gap-2" aria-label="Grafik prediksi porsi terjual per hari">
              {daily.map((day, index) => {
                const height = day.forecastQuantity === 0 ? 3 : Math.max(8, (day.forecastQuantity / maxQuantity) * 112);
                return (
                  <div key={day.date} className="flex min-w-0 flex-col items-center gap-2">
                    <span className="text-[9px] font-semibold text-[#737373]">{number(day.forecastQuantity)}</span>
                    <div className="flex h-28 w-full items-end justify-center rounded-t-md bg-[#FFF7E8]">
                      <div className="w-5/6 rounded-t-md bg-[#F47C0B]" style={{ height: `${height}px` }} />
                    </div>
                    <div className="text-center">
                      <p className="text-[10px] font-bold text-[#242424]">{day.weekday.slice(0, 3)}</p>
                      <p className="text-[9px] text-[#737373]">{index === 0 ? 'Hari ini' : dateLabel(day.date)}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 rounded-[12px] bg-[#FAFAF8] p-3">
              <SmallSummary label="Total 7 hari" value={`${number(totalForecast)} porsi`} />
              <SmallSummary label="Rata-rata per hari" value={`${number((totalForecast ?? 0) / Math.max(1, daily.length), 1)} porsi`} />
            </div>

            <div className="rounded-[12px] bg-[#FAFAF8] p-3 text-xs">
              <p className="font-bold text-[#242424]">Uji akurasi</p>
              {accuracy ? (
                <>
                  <p className="mt-1 text-[10px] leading-relaxed text-[#737373]">
                    Model menebak {accuracy.holdoutDays} hari terakhir tanpa melihat jawabannya, lalu dibandingkan dengan penjualan sebenarnya. Makin kecil angka meleset, makin akurat.
                  </p>
                  <div className="mt-2 space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#737373]">Model pola mingguan</span>
                      <span className="font-bold text-[#242424]">{metric(accuracy.model)}</span>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[#737373]">Rata-rata 7 hari (lama)</span>
                      <span className="font-bold text-[#242424]">{metric(accuracy.baseline)}</span>
                    </div>
                  </div>
                  <p className={`mt-2 rounded-[8px] border px-2 py-1.5 text-[10px] font-bold leading-relaxed ${
                    accuracy.modelSelected
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                      : 'border-amber-200 bg-amber-50 text-amber-700'
                  }`}>
                    {accuracy.modelSelected
                      ? `Model ${number(accuracy.improvementPercent, 0)}% lebih akurat daripada metode lama, jadi dipakai untuk prediksi.`
                      : 'Model belum lebih akurat daripada metode lama, jadi prediksi memakai rata-rata 7 hari terakhir.'}
                  </p>
                </>
              ) : (
                <p className="mt-1 text-[10px] leading-relaxed text-[#737373]">
                  Riwayat belum cukup untuk uji akurasi (butuh minimal 6 minggu). Prediksi sementara memakai rata-rata 7 hari terakhir.
                </p>
              )}
            </div>

            {meta.historyStart && meta.historyEnd && (
              <p className="text-[10px] text-[#737373]">
                Riwayat dipakai: {number(meta.historyDays)} hari ({dateLabel(meta.historyStart)} – {dateLabel(meta.historyEnd)}).
              </p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

const MetricCard: React.FC<{ label: string; value: string; detail: string }> = ({ label, value, detail }) => (
  <div className="rounded-[12px] border border-[#F1F1EF] bg-white p-4 shadow-sm">
    <p className="text-[10px] font-bold uppercase tracking-wider text-[#737373]">{label}</p>
    <p className="mt-2 break-words text-lg font-black text-[#242424]">{value}</p>
    <p className="mt-1 text-[10px] text-[#737373]">{detail}</p>
  </div>
);

const SmallSummary: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div>
    <p className="text-[10px] text-[#737373]">{label}</p>
    <p className="mt-1 text-sm font-extrabold text-[#242424]">{value}</p>
  </div>
);

const EmptyState: React.FC<{ message: string }> = ({ message }) => (
  <div className="mt-4 rounded-[10px] bg-[#FAFAF9] p-5 text-center text-xs text-[#737373]">
    {message}
  </div>
);
