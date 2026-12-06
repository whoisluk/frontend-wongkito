'use client';

import React, { useId, useState } from 'react';

interface PageJumpProps {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
  disabled?: boolean;
}

// "Ke halaman [__] PERGI": type a page number and press Enter (or PERGI) to jump straight there.
// It sits next to the existing SEBELUMNYA / SELANJUTNYA buttons and does not replace them.
// A number outside the range is moved to the nearest valid page (0 → 1, 5000 → last page).
export const PageJump: React.FC<PageJumpProps> = ({ page, totalPages, onChange, disabled = false }) => {
  const inputId = useId();
  const [draft, setDraft] = useState('');

  // With one page there is nowhere to jump to.
  if (totalPages <= 1) return null;

  const submit = () => {
    const typed = Number.parseInt(draft, 10);
    setDraft('');
    if (!Number.isFinite(typed)) return;
    const target = Math.min(Math.max(typed, 1), totalPages);
    if (target !== page) onChange(target);
  };

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        submit();
      }}
      className="flex items-center gap-1.5 ml-1"
    >
      <label htmlFor={inputId} className="text-[11px] text-[#737373] whitespace-nowrap">
        Ke halaman
      </label>
      <input
        id={inputId}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        value={draft}
        disabled={disabled}
        onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, String(totalPages).length))}
        placeholder={String(page)}
        aria-label={`Ketik nomor halaman, 1 sampai ${totalPages}`}
        className="w-14 px-2 py-1 text-center text-xs font-semibold text-[#242424] bg-white border border-[#D1D5DB] rounded-[4px] placeholder:text-[#9CA3AF] focus:outline-none focus:border-[#F47C0B] disabled:opacity-50"
      />
      <button
        type="submit"
        disabled={disabled || draft === ''}
        className="px-2.5 py-1 text-[10px] font-bold uppercase border border-[#D1D5DB] rounded-[4px] text-[#525252] hover:bg-stone-50 disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
      >
        PERGI
      </button>
    </form>
  );
};
