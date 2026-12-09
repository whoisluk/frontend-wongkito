'use client';

import React, { useEffect, useRef, useState, useTransition } from 'react';
import { createPortal } from 'react-dom';
import { useRouter } from 'next/navigation';
import { useApp } from '@/context/AppContext';
import { useDebounce } from '@/hooks/useDebounce';
import { PageJump } from '@/components/common/PageJump';
import { formatDateTime, formatRupiah } from '@/utils/format';
import { Order, OrderHistoryPage } from '@/types';
import {
  Search,
  Receipt,
  X,
  Printer,
  CheckCircle2,
  XCircle,
  Clock,
  User,
  ShoppingBag,
} from 'lucide-react';

export interface HistoryOrderItem {
  name: string;
  qty: number;
  price: number;
}

export interface HistoryOrder {
  id: string;
  orderNumber: string;
  customerName: string;
  totalItem: number;
  totalBayar: number;
  tanggalWaktu: string;
  status: 'Selesai' | 'Dibatalkan';
  paymentMethod: string;
  items: HistoryOrderItem[];
  notes?: string;
}

const PAYMENT_LABEL: Record<Order['paymentMethod'], string> = {
  cash: 'Tunai',
  qris: 'QRIS',
  qris_demo: 'QRIS Demo',
  transfer: 'Transfer',
  debit: 'Debit',
};

// History shows finished orders only; active ones live on the Pesanan page.
const toHistoryOrder = (order: Order): HistoryOrder => ({
  id: order.id,
  orderNumber: order.orderNumber,
  customerName: order.customerName,
  totalItem: order.items.reduce((sum, ci) => sum + ci.quantity, 0),
  totalBayar: order.total,
  tanggalWaktu: formatDateTime(order.createdAt),
  status: order.status === 'completed' ? 'Selesai' : 'Dibatalkan',
  paymentMethod: PAYMENT_LABEL[order.paymentMethod],
  items: order.items.map((ci) => ({ name: ci.menuItem.name, qty: ci.quantity, price: ci.menuItem.price * ci.quantity })),
  ...(order.notes ? { notes: order.notes } : {}),
});

// Shows up to 7 page buttons; long lists collapse to 1 … 4 5 6 … 20.
const pageButtons = (current: number, total: number): (number | 'gap-left' | 'gap-right')[] => {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((n) => n >= 1 && n <= total).sort((x, y) => x - y);
  const out: (number | 'gap-left' | 'gap-right')[] = [];
  sorted.forEach((n, i) => {
    const prev = sorted[i - 1];
    if (prev !== undefined && n - prev > 1) out.push(i < 3 ? 'gap-left' : 'gap-right');
    out.push(n);
  });
  return out;
};

// `history` (one page of finished orders + the true totals) is fetched on the server by
// app/(dashboard)/reports/page.tsx. Page number and search text live in the URL, so changing
// either one asks the server for the matching page.
export const ReportsView: React.FC<{ history: OrderHistoryPage; query: string }> = ({ history, query }) => {
  const router = useRouter();
  const { setShowReceiptModal, setLastCompletedOrder, globalSearch, setGlobalSearch } = useApp();
  // The page keeps its own copy (seeded from the URL) and stays in step with the top search bar.
  const [searchTerm, setSearchTermLocal] = useState(query);
  const lastGlobalRef = useRef(globalSearch);
  const setSearchTerm = (value: string) => {
    lastGlobalRef.current = value;
    setSearchTermLocal(value);
    setGlobalSearch(value);
  };
  useEffect(() => {
    if (globalSearch !== lastGlobalRef.current) {
      lastGlobalRef.current = globalSearch;
      setSearchTermLocal(globalSearch);
    }
  }, [globalSearch]);
  useEffect(() => {
    if (query && !globalSearch) {
      lastGlobalRef.current = query;
      setGlobalSearch(query);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const debouncedSearch = useDebounce(searchTerm.trim());
  const [isPending, startTransition] = useTransition();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  const [selectedOrder, setSelectedOrder] = useState<HistoryOrder | null>(null);

  const { orders, page: currentPage, totalPages, completedCount, completedRevenue } = history;
  const displayedOrders = orders.map(toHistoryOrder);

  const goTo = (page: number, q: string) => {
    const params = new URLSearchParams();
    if (q) params.set('q', q);
    if (page > 1) params.set('page', String(page));
    const qs = params.toString();
    startTransition(() => router.replace(qs ? `/reports?${qs}` : '/reports'));
  };

  // A new search always starts from page 1.
  useEffect(() => {
    if (debouncedSearch !== query) goTo(1, debouncedSearch);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debouncedSearch]);

  const handlePrintReceipt = (order: HistoryOrder) => {
    const raw = orders.find((o) => o.id === order.id);
    if (!raw) return;
    setLastCompletedOrder(raw);
    setShowReceiptModal(true);
  };

  return (
    <div className="w-full max-w-6xl mx-auto space-y-5 animate-fade-in">
      {/* Header */}
      <div>
        <h1 className="text-xl md:text-2xl font-black text-[#242424] tracking-tight uppercase">
          RIWAYAT
        </h1>
        <p className="text-xs md:text-sm text-[#737373] mt-1 font-normal italic">
          &ldquo;Arsip seluruh log transaksi pesanan dan log presensi operasional.&rdquo;
        </p>
      </div>

      {/* Tab: Riwayat Pesanan */}
      <div className="flex items-center gap-2">
        <button className="flex items-center gap-2 px-3.5 py-1.5 rounded-[8px] border border-[#F47C0B]/60 bg-[#FFF7E8]/70 text-[#F47C0B] text-xs font-bold shadow-2xs">
          <Receipt className="w-3.5 h-3.5 text-[#F47C0B]" />
          <span>Riwayat Pesanan</span>
        </button>
      </div>

      {/* Search Input Box */}
      <div className="w-full">
        <div className="relative w-full bg-[#F5F5F4]/60 p-2 md:p-2.5 rounded-[10px] border border-[#E5E7EB]">
          <div className="relative w-full">
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Cari nomor order ID atau nama customer..."
              className="w-full pl-9 pr-4 py-2 bg-white border border-[#E5E7EB] rounded-[6px] text-xs text-[#242424] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#F47C0B] transition-all"
            />
            <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2" />
          </div>
        </div>
      </div>

      {/* Table Container */}
      <div className="bg-white rounded-[10px] border border-[#E5E7EB] overflow-hidden shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        <div className={`overflow-x-auto transition-opacity ${isPending ? 'opacity-60' : ''}`}>
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#F5F5F4] border-b border-[#E5E7EB] text-[#525252] text-[10px] md:text-[11px] font-bold uppercase tracking-wider">
                <th className="py-3 px-4 md:px-5 font-bold">ORDER ID</th>
                <th className="py-3 px-4 md:px-5 font-bold">CUSTOMER</th>
                <th className="py-3 px-4 md:px-5 font-bold">TOTAL ITEM</th>
                <th className="py-3 px-4 md:px-5 font-bold">TOTAL BAYAR</th>
                <th className="py-3 px-4 md:px-5 font-bold">TANGGAL & WAKTU</th>
                <th className="py-3 px-4 md:px-5 font-bold text-center">STATUS</th>
                <th className="py-3 px-4 md:px-5 font-bold text-center">ACTION</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB] text-xs">
              {displayedOrders.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-8 text-center text-stone-500 text-xs">
                    {searchTerm.trim() ? (
                      <>Tidak ada riwayat transaksi yang cocok dengan pencarian &ldquo;{searchTerm}&rdquo;.</>
                    ) : (
                      'Belum ada riwayat transaksi. Pesanan yang sudah selesai atau dibatalkan akan muncul di sini.'
                    )}
                  </td>
                </tr>
              ) : (
                displayedOrders.map((order) => (
                  <tr
                    key={order.id}
                    className="hover:bg-stone-50/70 transition-colors"
                  >
                    {/* Order ID */}
                    <td className="py-3.5 px-4 md:px-5 font-bold text-[#F47C0B]">
                      <button
                        onClick={() => setSelectedOrder(order)}
                        className="hover:underline text-left cursor-pointer"
                      >
                        {order.orderNumber}
                      </button>
                    </td>

                    {/* Customer Name */}
                    <td className="py-3.5 px-4 md:px-5 font-medium text-[#242424]">
                      {order.customerName}
                    </td>

                    {/* Total Item */}
                    <td className="py-3.5 px-4 md:px-5 text-[#525252]">
                      {order.totalItem} {order.totalItem > 1 ? 'Items' : 'Item'}
                    </td>

                    {/* Total Bayar */}
                    <td className="py-3.5 px-4 md:px-5 font-semibold text-[#242424]">
                      {formatRupiah(order.totalBayar).replace(',00', '')}
                    </td>

                    {/* Tanggal & Waktu */}
                    <td className="py-3.5 px-4 md:px-5 text-[#737373] text-[11px]">
                      {order.tanggalWaktu}
                    </td>

                    {/* Status Badge */}
                    <td className="py-3.5 px-4 md:px-5 text-center">
                      {order.status === 'Selesai' ? (
                        <span className="inline-block border border-emerald-300 bg-emerald-50 text-emerald-600 rounded-[4px] px-2.5 py-0.5 text-[10px] md:text-[11px] font-semibold">
                          Selesai
                        </span>
                      ) : (
                        <span className="inline-block border border-red-300 bg-red-50 text-red-600 rounded-[4px] px-2.5 py-0.5 text-[10px] md:text-[11px] font-semibold">
                          Dibatalkan
                        </span>
                      )}
                    </td>

                    {/* Action Button */}
                    <td className="py-3.5 px-4 md:px-5 text-center">
                      <button
                        onClick={() => setSelectedOrder(order)}
                        className="border border-[#D1D5DB] text-[#4B5563] hover:bg-stone-100 hover:text-[#242424] rounded-[4px] px-2.5 py-1 text-[10px] font-bold tracking-wider uppercase transition-colors cursor-pointer"
                      >
                        DETAIL
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Summary Footer & Pagination Card */}
      <div className="bg-white rounded-[10px] border border-[#E5E7EB] p-3.5 px-5 flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-[#525252] shadow-[0_1px_2px_rgba(0,0,0,0.02)]">
        {/* Left Stats */}
        <div className="flex items-center gap-3 text-[11px] md:text-xs font-medium flex-wrap">
          <span>
            Total Transaksi Selesai: <strong className="text-[#242424] font-bold">{completedCount.toLocaleString('id-ID')} Pesanan</strong>
          </span>
          <span className="text-[#D1D5DB]">|</span>
          <span>
            Total Omzet: <strong className="text-[#242424] font-bold">{formatRupiah(completedRevenue).replace(',00', '')}</strong>
          </span>
        </div>

        {/* Right Pagination */}
        <div className="flex items-center gap-1.5 text-xs">
          <span className="text-[#737373] mr-1 text-[11px]">Halaman</span>

          {pageButtons(currentPage, totalPages).map((item) =>
            typeof item === 'string' ? (
              <span key={item} className="px-1 text-[#9CA3AF]">
                &hellip;
              </span>
            ) : (
              <button
                key={item}
                onClick={() => goTo(item, query)}
                disabled={isPending}
                className={`px-2.5 py-1 rounded-[4px] text-xs font-bold transition-colors cursor-pointer ${
                  currentPage === item
                    ? 'bg-[#1C1C1E] text-white'
                    : 'border border-[#D1D5DB] text-[#525252] hover:bg-stone-50'
                }`}
              >
                {item}
              </button>
            )
          )}
          <PageJump page={currentPage} totalPages={totalPages} onChange={(p) => goTo(p, query)} disabled={isPending} />
        </div>
      </div>

      {/* ORDER DETAIL MODAL */}
      {mounted && selectedOrder && createPortal(
        <div className="fixed inset-0 bg-black/50 backdrop-blur-xs z-50 flex items-center justify-center p-4 animate-fade-in">
          <div className="bg-white rounded-[16px] max-w-md w-full p-5 md:p-6 shadow-xl border border-[#E5E7EB] space-y-4">
            {/* Modal Header */}
            <div className="flex items-center justify-between pb-3 border-b border-[#F1F1EF]">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-base font-black text-[#242424]">
                    Detail Pesanan #{selectedOrder.orderNumber}
                  </span>
                  {selectedOrder.status === 'Selesai' ? (
                    <span className="border border-emerald-300 bg-emerald-50 text-emerald-600 text-[10px] font-bold px-2 py-0.5 rounded-[4px]">
                      Selesai
                    </span>
                  ) : (
                    <span className="border border-red-300 bg-red-50 text-red-600 text-[10px] font-bold px-2 py-0.5 rounded-[4px]">
                      Dibatalkan
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-[#737373] mt-0.5 flex items-center gap-1">
                  <Clock className="w-3 h-3" />
                  {selectedOrder.tanggalWaktu}
                </p>
              </div>

              <button
                onClick={() => setSelectedOrder(null)}
                className="p-1.5 rounded-full hover:bg-stone-100 text-[#737373] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Customer & Payment Meta */}
            <div className="grid grid-cols-2 gap-3 p-3 bg-stone-50 rounded-[8px] text-xs border border-[#E5E7EB]">
              <div>
                <span className="text-[10px] text-[#737373] block">Nama Pelanggan:</span>
                <span className="font-bold text-[#242424] flex items-center gap-1 mt-0.5">
                  <User className="w-3.5 h-3.5 text-[#F47C0B]" />
                  {selectedOrder.customerName}
                </span>
              </div>
              <div>
                <span className="text-[10px] text-[#737373] block">Metode Pembayaran:</span>
                <span className="font-bold text-[#242424] mt-0.5 block uppercase">
                  {selectedOrder.paymentMethod}
                </span>
              </div>
            </div>

            {/* Itemized List */}
            <div className="space-y-2">
              <span className="text-xs font-bold text-[#242424] flex items-center gap-1.5">
                <ShoppingBag className="w-3.5 h-3.5 text-[#737373]" />
                Rincian Item ({selectedOrder.totalItem} Item):
              </span>
              <div className="border border-[#E5E7EB] rounded-[8px] p-3 space-y-2 max-h-48 overflow-y-auto">
                {selectedOrder.items.map((item, idx) => (
                  <div key={idx} className="flex justify-between text-xs">
                    <span className="text-[#525252]">
                      {item.qty}x {item.name}
                    </span>
                    <span className="font-semibold text-[#242424]">
                      {formatRupiah(item.price * item.qty).replace(',00', '')}
                    </span>
                  </div>
                ))}

                {selectedOrder.notes && (
                  <div className="pt-2 border-t border-[#F1F1EF] text-[11px] text-red-500 italic">
                    Catatan: {selectedOrder.notes}
                  </div>
                )}
              </div>
            </div>

            {/* Total */}
            <div className="flex justify-between items-center pt-2 border-t border-[#F1F1EF]">
              <span className="text-xs font-bold text-[#525252]">Total Tagihan:</span>
              <span className="text-base font-black text-[#F47C0B]">
                {formatRupiah(selectedOrder.totalBayar).replace(',00', '')}
              </span>
            </div>

            {/* Action Buttons */}
            <div className="flex items-center gap-2 pt-2">
              <button
                onClick={() => {
                  handlePrintReceipt(selectedOrder);
                  setSelectedOrder(null);
                }}
                className="flex-1 py-2 bg-[#1C1C1E] hover:bg-black text-white text-xs font-bold rounded-[8px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Cetak Ulang Struk</span>
              </button>
              <button
                onClick={() => setSelectedOrder(null)}
                className="px-4 py-2 bg-stone-100 hover:bg-stone-200 text-[#525252] text-xs font-bold rounded-[8px] transition-colors cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
