'use client';

import { useToast } from '@/hooks/useToast';
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { playChime } from '@/utils/format';
import { useApp } from '@/context/AppContext';
import { useAuth } from '@/context/AuthContext';
import { StockItem } from '@/types';
import {
  Package,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Search,
  Plus,
  Minus,
  Save,
  X,
} from 'lucide-react';

interface StockRow {
  id: string;
  name: string;
  category: 'Bahan Utama' | 'Bahan Pembantu' | 'Kemasan';
  currentStock: number;
  unit: string;
  minStock: string;
  status: 'TERSEDIA' | 'MENIPIS' | 'HABIS';
}

// Minimum stock given to items added from this form (the form has no field for it).
const DEFAULT_MIN_STOCK = 5;

const stockStatus = (item: Pick<StockItem, 'currentStock' | 'minStock'>): StockRow['status'] => {
  if (item.currentStock <= 0) return 'HABIS';
  if (item.currentStock <= item.minStock) return 'MENIPIS';
  return 'TERSEDIA';
};

const toStockRow = (item: StockItem): StockRow => ({
  id: item.id,
  name: item.name,
  category: item.category as StockRow['category'],
  currentStock: item.currentStock,
  unit: item.unit,
  minStock: `${item.minStock} ${item.unit}`,
  status: stockStatus(item),
});

const EMPTY_FORM = {
  name: '',
  category: 'Bahan Utama' as StockRow['category'],
  currentStock: 0,
  unit: 'Kg',
};

export const InventoryView: React.FC = () => {
  const { stockItems, addStockItem, updateStockItem } = useApp();
  const { user } = useAuth();
  // Kasir only sees the stock; adding, editing and reducing it is the owner's job (the server enforces it too).
  const canEditStock = user?.role === 'superadmin';
  const stockList = stockItems.map(toStockRow);
  const { globalSearch: searchQuery, setGlobalSearch: setSearchQuery } = useApp();
  const { toastMessage, showToast } = useToast();

  // Portal & Modal state
  const [mounted, setMounted] = useState(false);
  const [isUpdateFormOpen, setIsUpdateFormOpen] = useState(false);
  const [selectedItemToEdit, setSelectedItemToEdit] = useState<StockRow | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [updatingStockId, setUpdatingStockId] = useState<string | null>(null);

  const [formData, setFormData] = useState(EMPTY_FORM);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Lock background scroll when modal is open
  useEffect(() => {
    if (isUpdateFormOpen) {
      document.body.style.overflow = 'hidden';
    } else {
      document.body.style.overflow = '';
    }
    return () => {
      document.body.style.overflow = '';
    };
  }, [isUpdateFormOpen]);

  // Close modal on Escape key press
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isUpdateFormOpen) {
        setIsUpdateFormOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isUpdateFormOpen]);

  // Check if opened from notification or external action
  useEffect(() => {
    if (stockItems.length === 0) return;
    const itemToEdit = localStorage.getItem('open_update_stock_item');
    if (itemToEdit) {
      localStorage.removeItem('open_update_stock_item');
      if (!canEditStock) return;
      const found = stockItems.map(toStockRow).find((s) => s.name.toLowerCase().includes(itemToEdit.toLowerCase()));
      if (found) {
        setSelectedItemToEdit(found);
        setFormData({
          name: found.name,
          category: found.category,
          currentStock: found.currentStock,
          unit: found.unit,
        });
      }
      setIsUpdateFormOpen(true);
    }
  }, [stockItems, canEditStock]);


  // With an item: edit it. Without: blank form for a new item.
  const handleOpenUpdateForm = (item?: StockRow) => {
    if (!canEditStock) return;
    if (item) {
      setSelectedItemToEdit(item);
      setFormData({
        name: item.name,
        category: item.category,
        currentStock: item.currentStock,
        unit: item.unit,
      });
    } else {
      setSelectedItemToEdit(null);
      setFormData(EMPTY_FORM);
    }
    setIsUpdateFormOpen(true);
  };

  const handleQuickAddStock = async (row: StockRow) => {
    if (!canEditStock || updatingStockId) return;

    setUpdatingStockId(row.id);
    const newStock = row.currentStock + 1;
    const ok = await updateStockItem(row.id, { currentStock: newStock });
    setUpdatingStockId(null);

    if (ok) {
      showToast(`Stok "${row.name}" bertambah menjadi ${newStock} ${row.unit}!`);
      playChime('success');
    }
  };

  const handleQuickReduceStock = async (row: StockRow) => {
    if (!canEditStock || updatingStockId || row.currentStock <= 0) return;

    setUpdatingStockId(row.id);
    const newStock = Math.max(0, row.currentStock - 1);
    const ok = await updateStockItem(row.id, { currentStock: newStock });
    setUpdatingStockId(null);

    if (ok) {
      showToast(`Stok "${row.name}" berkurang menjadi ${newStock} ${row.unit}!`);
      playChime('click');
    }
  };

  const handleSaveStock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSaving) return;

    const fields = {
      name: formData.name.trim(),
      category: formData.category,
      currentStock: formData.currentStock,
      unit: formData.unit,
    };
    // Typing the name of an existing item updates that item instead of creating a duplicate.
    const target =
      selectedItemToEdit ?? stockList.find((s) => s.name.toLowerCase() === fields.name.toLowerCase()) ?? null;

    setIsSaving(true);
    const ok = target
      ? await updateStockItem(target.id, fields)
      : await addStockItem({ ...fields, minStock: DEFAULT_MIN_STOCK, costPerUnit: 0, supplier: '' });
    setIsSaving(false);
    if (!ok) return;

    showToast(target ? `Stok "${fields.name}" berhasil diperbarui!` : `Item "${fields.name}" berhasil ditambahkan!`);
    playChime('success');
    setIsUpdateFormOpen(false);
  };

  const filteredItems = stockList.filter(
    (item) =>
      item.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.category.toLowerCase().includes(searchQuery.toLowerCase())
  );

  // Stats calculation
  const totalItemsCount = stockList.length;
  const tersediaCount = stockList.filter((s) => s.status === 'TERSEDIA').length;
  const menipisCount = stockList.filter((s) => s.status === 'MENIPIS').length;
  const habisCount = stockList.filter((s) => s.status === 'HABIS').length;

  return (
    <div className="space-y-6 max-w-6xl mx-auto animate-fade-in">
      {/* Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div>
          <h1 className="text-xl md:text-2xl font-black text-[#242424] tracking-tight uppercase">
            STOK
          </h1>
          <p className="text-xs text-[#525252] mt-0.5">
            Manajemen ketersediaan bahan baku dan inventaris warkop.
          </p>
        </div>

        {canEditStock ? (
          <button
            onClick={() => handleOpenUpdateForm()}
            className="px-4 py-2.5 bg-[#F47C0B] hover:bg-[#EA580C] text-white font-bold text-xs rounded-[8px] shadow-2xs transition-all cursor-pointer flex items-center justify-center gap-1.5 shrink-0 uppercase tracking-wider"
          >
            <Plus className="w-4 h-4" />
            <span>UPDATE STOK</span>
          </button>
        ) : (
          <span className="px-3 py-2 bg-[#F1F1EF] text-[#525252] font-semibold text-[11px] rounded-[8px] shrink-0">
            Hanya lihat · perubahan stok dilakukan Owner
          </span>
        )}
      </div>

      {toastMessage && (
        <div className="p-3 bg-emerald-50 border border-emerald-300 text-emerald-800 text-xs font-bold rounded-[8px] flex items-center gap-2 animate-fade-in">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* 4 Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {/* TOTAL ITEM */}
        <div className="bg-white rounded-[12px] p-4 md:p-5 border border-[#F1F1EF] wkm-card-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider">
              TOTAL ITEM
            </span>
            <Package className="w-4 h-4 text-[#737373]" />
          </div>
          <div className="mt-2">
            <span className="text-2xl md:text-3xl font-black text-[#242424]">
              {totalItemsCount}
            </span>
            <span className="text-xs font-semibold text-[#737373] ml-1.5">Item</span>
          </div>
        </div>

        {/* TERSEDIA */}
        <div className="bg-white rounded-[12px] p-4 md:p-5 border border-[#F1F1EF] wkm-card-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-[#737373] uppercase tracking-wider">
              TERSEDIA
            </span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="mt-2">
            <span className="text-2xl md:text-3xl font-black text-[#242424]">
              {tersediaCount}
            </span>
            <span className="text-xs font-semibold text-[#737373] ml-1.5">Item</span>
          </div>
        </div>

        {/* MENIPIS */}
        <div className="bg-white rounded-[12px] p-4 md:p-5 border-2 border-blue-400 wkm-card-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-blue-600 uppercase tracking-wider">
              MENIPIS
            </span>
            <AlertTriangle className="w-4 h-4 text-blue-500" />
          </div>
          <div className="mt-2">
            <span className="text-2xl md:text-3xl font-black text-[#242424]">
              {menipisCount}
            </span>
            <span className="text-xs font-semibold text-[#737373] ml-1.5">Item</span>
          </div>
        </div>

        {/* HABIS */}
        <div className="bg-white rounded-[12px] p-4 md:p-5 border-2 border-red-400 wkm-card-shadow flex flex-col justify-between">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-red-600 uppercase tracking-wider">
              HABIS
            </span>
            <XCircle className="w-4 h-4 text-red-500" />
          </div>
          <div className="mt-2">
            <span className="text-2xl md:text-3xl font-black text-[#242424]">
              {habisCount}
            </span>
            <span className="text-xs font-semibold text-[#737373] ml-1.5">Item</span>
          </div>
        </div>
      </div>

      {/* Search Input */}
      <div className="relative w-full">
        <input
          type="text"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Cari nama barang"
          className="w-full pl-9 pr-4 py-2.5 bg-white border border-[#E5E7EB] rounded-[8px] text-xs text-[#242424] placeholder:text-[#737373] focus:outline-none focus:border-[#F47C0B]"
        />
        <Search className="w-4 h-4 text-[#737373] absolute left-3 top-1/2 -translate-y-1/2" />
      </div>

      {/* Main Stock Table */}
      <div className="bg-white rounded-[16px] border border-[#E5E7EB] wkm-card-shadow overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="bg-[#FAF7F2] text-[#737373] font-bold uppercase text-[10px] tracking-wider border-b border-[#E5E7EB]">
                <th className="py-3 px-4">ITEM</th>
                <th className="py-3 px-4">KATEGORI</th>
                <th className="py-3 px-4 text-center">STOK SAAT INI</th>
                <th className="py-3 px-4">SATUAN</th>
                <th className="py-3 px-4">BATAS MINIMUM</th>
                <th className="py-3 px-4 text-center">STATUS</th>
                {canEditStock && <th className="py-3 px-4 text-center">AKSI</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5E7EB]">
              {filteredItems.map((row) => (
                <tr key={row.id} className="hover:bg-[#FAFAF9] transition-colors">
                  {/* ITEM */}
                  <td className="py-3.5 px-4 font-bold text-[#242424]">
                    {row.name}
                  </td>

                  {/* KATEGORI */}
                  <td className="py-3.5 px-4 text-[#525252]">
                    {row.category}
                  </td>

                  {/* STOK SAAT INI */}
                  <td className="py-3.5 px-4 text-center">
                    <span
                      className={`text-sm font-black ${
                        row.status === 'HABIS'
                          ? 'text-red-600'
                          : row.status === 'MENIPIS'
                          ? 'text-blue-600'
                          : 'text-[#242424]'
                      }`}
                    >
                      {row.currentStock}
                    </span>
                  </td>

                  {/* SATUAN */}
                  <td className="py-3.5 px-4 text-[#525252]">
                    {row.unit}
                  </td>

                  {/* BATAS MINIMUM */}
                  <td className="py-3.5 px-4 text-[#525252]">
                    {row.minStock}
                  </td>

                  {/* STATUS */}
                  <td className="py-3.5 px-4 text-center">
                    {row.status === 'HABIS' ? (
                      <span className="px-2.5 py-0.5 rounded-[20px] text-[10px] font-bold text-red-600 bg-red-50 border border-red-200">
                        HABIS
                      </span>
                    ) : row.status === 'MENIPIS' ? (
                      <span className="px-2.5 py-0.5 rounded-[20px] text-[10px] font-bold text-blue-600 bg-blue-50 border border-blue-200">
                        MENIPIS
                      </span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-[20px] text-[10px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200">
                        TERSEDIA
                      </span>
                    )}
                  </td>

                  {/* AKSI */}
                  {canEditStock && (
                    <td className="py-3.5 px-4 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          onClick={() => handleOpenUpdateForm(row)}
                          className="px-3 py-1 bg-white hover:bg-[#F1F1EF] border border-[#D1D5DB] text-[#525252] hover:text-[#242424] font-bold text-xs rounded-[6px] transition-colors cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          onClick={() => handleQuickReduceStock(row)}
                          disabled={row.currentStock <= 0 || updatingStockId === row.id}
                          className="px-2.5 py-1 bg-red-50 hover:bg-red-100 border border-red-200 text-red-600 font-bold text-xs rounded-[6px] transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
                          title={row.currentStock <= 0 ? 'Stok sudah 0' : `Kurangi 1 ${row.unit}`}
                        >
                          <Minus className="w-3 h-3" />
                          <span>{updatingStockId === row.id ? '...' : 'Stok'}</span>
                        </button>
                        <button
                          onClick={() => handleQuickAddStock(row)}
                          disabled={updatingStockId === row.id}
                          className="px-2.5 py-1 bg-[#242424] hover:bg-black text-white font-bold text-xs rounded-[6px] transition-colors cursor-pointer flex items-center gap-1 disabled:opacity-50 disabled:cursor-not-allowed"
                          title={`Tambah 1 ${row.unit}`}
                        >
                          <Plus className="w-3 h-3" />
                          <span>{updatingStockId === row.id ? '...' : 'Stok'}</span>
                        </button>
                      </div>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* AI STOCK INSIGHT Box */}
      <div className="bg-white rounded-[16px] p-5 border border-[#E5E7EB] wkm-card-shadow space-y-2">
        <div className="flex items-center gap-1.5 text-blue-600 text-xs font-bold uppercase tracking-wider">
          <span>★</span>
          <span>AI STOCK INSIGHT</span>
        </div>
        <p className="text-xs text-[#525252] leading-relaxed">
          <strong className="text-[#242424]">AI Stock Insight:</strong> Fresh Milk dan Gula berada di bawah batas minimum pemakaian mingguan. Diprediksi habis sebelum sesi malam pukul 19:00. Disarankan membuat Purchase Order ke supplier sekarang.
        </p>
      </div>

      {/* MODAL: UPDATE / TAMBAH STOK (Rendered via React Portal directly into document.body) */}
      {mounted && isUpdateFormOpen && canEditStock && createPortal(
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setIsUpdateFormOpen(false)}
        >
          <div
            className="bg-white rounded-[16px] max-w-[520px] w-full shadow-2xl flex flex-col max-h-[90vh] border border-[#E5E7EB] overflow-hidden animate-fade-in"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="flex items-center justify-between px-6 py-4 border-b border-[#F1F1EF] shrink-0 bg-white">
              <div>
                <h3 className="font-black text-base text-[#242424] uppercase tracking-tight">
                  {selectedItemToEdit ? 'Update Stok' : 'Tambah Stok Baru'}
                </h3>
                <p className="text-xs text-[#737373] mt-0.5 font-normal">
                  Masukkan data kuantitas dan spesifikasi bahan baku.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUpdateFormOpen(false)}
                className="p-1 rounded-full hover:bg-[#F1F1EF] text-[#737373] transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSaveStock} className="flex flex-col flex-1 min-h-0 overflow-hidden">
              {/* Scrollable Form Body */}
              <div className="p-6 overflow-y-auto flex-1 space-y-4 text-xs">
                {/* Nama Barang */}
                <div>
                  <label className="block text-xs font-bold text-[#374151] mb-1.5">
                    Nama Barang <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.name}
                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                    placeholder="e.g. Fresh Milk"
                    className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] rounded-[6px] text-xs text-[#242424] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#F47C0B] transition-all"
                  />
                </div>

                {/* Kategori */}
                <div>
                  <label className="block text-xs font-bold text-[#374151] mb-1.5">
                    Kategori <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <select
                      value={formData.category}
                      onChange={(e) =>
                        setFormData({ ...formData, category: e.target.value as StockRow['category'] })
                      }
                      className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] rounded-[6px] text-xs text-[#242424] focus:outline-none focus:border-[#F47C0B] transition-all appearance-none cursor-pointer"
                    >
                      <option value="Bahan Utama">Bahan Utama</option>
                      <option value="Bahan Pembantu">Bahan Pembantu</option>
                      <option value="Kemasan">Kemasan</option>
                    </select>
                    <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#737373] text-[10px]">
                      ▼
                    </div>
                  </div>
                </div>

                {/* Grid: Jumlah Stok & Satuan */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-bold text-[#374151] mb-1.5">
                      Jumlah Stok Saat Ini <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="number"
                      required
                      min="0"
                      value={formData.currentStock}
                      onChange={(e) =>
                        setFormData({ ...formData, currentStock: Number(e.target.value) })
                      }
                      className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] rounded-[6px] text-xs font-bold text-[#242424] focus:outline-none focus:border-[#F47C0B] transition-all"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-bold text-[#374151] mb-1.5">
                      Satuan <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <select
                        value={formData.unit}
                        onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                        className="w-full px-3.5 py-2.5 bg-white border border-[#D1D5DB] rounded-[6px] text-xs text-[#242424] focus:outline-none focus:border-[#F47C0B] transition-all appearance-none cursor-pointer"
                      >
                        <option value="Liter">Liter</option>
                        <option value="Kg">Kg</option>
                        <option value="Kaleng">Kaleng</option>
                        <option value="Pack">Pack</option>
                        <option value="Pcs">Pcs</option>
                        <option value="Botol">Botol</option>
                        <option value="Gram">Gram</option>
                      </select>
                      <div className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-[#737373] text-[10px]">
                        ▼
                      </div>
                    </div>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div className="px-6 py-4 border-t border-[#F1F1EF] bg-white flex items-center justify-end gap-3 shrink-0">
                <button
                  type="button"
                  onClick={() => setIsUpdateFormOpen(false)}
                  className="px-5 py-2.5 bg-white hover:bg-stone-50 border border-[#D1D5DB] text-[#525252] font-semibold text-xs rounded-[8px] transition-all cursor-pointer"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2.5 bg-[#F47C0B] hover:bg-[#EA580C] text-white font-bold text-xs rounded-[8px] flex items-center gap-2 shadow-2xs transition-all cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
                >
                  <Save className="w-4 h-4 text-white" />
                  <span>{isSaving ? 'Menyimpan...' : 'Simpan Stok'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};
