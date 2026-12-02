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

interface DailySalesPoint {
  date: string;
  transactionCount: number;
  quantitySold: number;
  revenue: number;
  estimatedGrossProfit: number;
}

interface AiAnalysisResponse {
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

  const trendIcon = analysis?.salesTrend.direction === 'increasing'
    ? <TrendingUp className="w-4 h-4" />
    : analysis?.salesTrend.direction === 'decreasing'
      ? <TrendingDown className="w-4 h-4" />
      : <Minus className="w-4 h-4" />;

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
                <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-bold ${statusClass(analysis.salesTrend.direction)}`}>
                  {trendIcon}
                  {trendLabel(analysis.salesTrend.direction)}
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
                  <p className="text-[#737373]">Rata-rata 4 hari awal</p>
                  <p className="mt-1 font-bold text-[#242424]">{number(analysis.salesTrend.previousAverage, 2)} item/hari</p>
                </div>
                <div>
                  <p className="text-[#737373]">Rata-rata 3 hari terbaru</p>
                  <p className="mt-1 font-bold text-[#242424]">{number(analysis.salesTrend.recentAverage, 2)} item/hari</p>
                </div>
                <div className="col-span-2">
                  <p className="text-[#737373]">Perubahan penjualan</p>
                  <p className="mt-1 font-bold text-[#242424]">
                    {analysis.salesTrend.changePercent === null ? 'Belum dapat dihitung' : `${number(analysis.salesTrend.changePercent, 2)}%`}
                  </p>
                </div>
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
                  {analysis.menuStock.map((menu) => (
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
