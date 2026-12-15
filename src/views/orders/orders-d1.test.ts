import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import {
  executeConfirmCashPayment,
  type PendingCashierOrder,
} from '@/context/AppContext';
import type { Order } from '@/types';
import {
  canConfirmCashPayment,
  canProcessToKitchen,
  OrdersViewContent,
  toCustomOrder,
} from '@/views/orders/OrdersView';

const makeMobileCashOrder = (overrides: Partial<Order> = {}): Order => ({
  id: 'ord-mobile-cash-1',
  orderNumber: 'WK-20261215-001',
  customerName: 'Budi Santoso',
  tableNumber: 'Meja 05',
  orderType: 'dine_in',
  items: [
    {
      menuItem: {
        id: 'm-1',
        name: 'Kopi Susu Wong Kito Aren',
        category: 'kopi',
        price: 18000,
        costPrice: 7000,
        description: '',
        image: '',
        isAvailable: true,
        stock: 15,
      },
      quantity: 2,
      notes: 'Ice (Dingin), Gula: Normal (100%), Extra Shot',
    },
  ],
  subtotal: 36000,
  tax: 0,
  discount: 0,
  total: 36000,
  paymentMethod: 'cash',
  paymentStatus: 'unpaid',
  amountPaid: 0,
  change: 0,
  status: 'pending',
  createdAt: '2026-12-15T10:00:00.000Z',
  cashierName: 'Menunggu Kasir',
  notes: 'Jangan terlalu manis',
  ...overrides,
});

const makePendingCashierOrder = (order: Order): PendingCashierOrder => ({
  id: order.id,
  orderNumber: order.orderNumber,
  customerName: order.customerName,
  tableNumber: order.tableNumber,
  orderType: order.orderType,
  items: order.items,
  subtotal: order.subtotal,
  tax: order.tax,
  discount: order.discount,
  total: order.total,
  paymentMethod: order.paymentMethod,
  paymentStatus: order.paymentStatus,
  status: order.status,
  source: 'mobile',
  notes: order.notes,
  createdAt: order.createdAt,
  paymentId: 'pay-cash-1',
  externalOrderId: 'WKM-WK-20261215-001',
  expiresAt: '2026-12-15T10:30:00.000Z',
  remainingSeconds: 1500,
});

const renderDetailHtml = (order: Order, pending: PendingCashierOrder[] = []): string =>
  renderToStaticMarkup(
    React.createElement(OrdersViewContent, {
      orders: [order],
      pendingCashierOrders: pending,
      confirmCashPayment: async () => ({ ok: true as const, order }),
      updateOrderStatus: async () => true,
      setActiveTab: () => {},
      setLastCompletedOrder: () => {},
      setShowReceiptModal: () => {},
      canCancel: true,
      searchQuery: '',
      setSearchQuery: () => {},
      initialSelectedOrderId: order.id,
    })
  );

test('1. Order Mobile cash Unpaid menampilkan tombol konfirmasi dan memblokir proses dapur', () => {
  const order = makeMobileCashOrder();
  const pending = makePendingCashierOrder(order);
  const custom = toCustomOrder(order, pending);

  assert.equal(custom.isMobileOrder, true);
  assert.equal(custom.isPendingCashier, true);
  assert.equal(canConfirmCashPayment(custom), true);
  assert.equal(canProcessToKitchen(custom), false);

  const listHtml = renderToStaticMarkup(
    React.createElement(OrdersViewContent, {
      orders: [order],
      pendingCashierOrders: [pending],
      confirmCashPayment: async () => ({ ok: true as const, order }),
      updateOrderStatus: async () => true,
      setActiveTab: () => {},
      setLastCompletedOrder: () => {},
      setShowReceiptModal: () => {},
      canCancel: false,
      searchQuery: '',
      setSearchQuery: () => {},
    })
  );
  assert.match(listHtml, /MOBILE/);
  assert.match(listHtml, /Menunggu Konfirmasi Kasir/);

  const detailHtml = renderDetailHtml(order, [pending]);
  assert.match(detailHtml, /Konfirmasi Pembayaran Tunai/);
  assert.match(detailHtml, /id="cash-amount-paid-input"/);
  assert.doesNotMatch(detailHtml, /Proses Pesanan Sekarang/);
});

test('2. Order yang sudah Paid (atau non-cash Unpaid) tidak menampilkan tombol konfirmasi', () => {
  const paidCashOrder = makeMobileCashOrder({
    paymentStatus: 'paid',
    amountPaid: 36000,
    cashierName: 'Kasir Ani',
  });
  const paidCustom = toCustomOrder(paidCashOrder);

  assert.equal(canConfirmCashPayment(paidCustom), false);
  assert.equal(canProcessToKitchen(paidCustom), true);

  const paidHtml = renderDetailHtml(paidCashOrder);
  assert.doesNotMatch(paidHtml, /Konfirmasi Pembayaran Tunai/);
  assert.match(paidHtml, /Proses Pesanan Sekarang/);

  const qrisUnpaidOrder = makeMobileCashOrder({
    id: 'ord-qris-unpaid',
    paymentMethod: 'qris',
    paymentStatus: 'unpaid',
  });
  assert.equal(canConfirmCashPayment(toCustomOrder(qrisUnpaidOrder)), false);
  const qrisUnpaidHtml = renderDetailHtml(qrisUnpaidOrder);
  assert.doesNotMatch(qrisUnpaidHtml, /Konfirmasi Pembayaran Tunai/);
  assert.doesNotMatch(qrisUnpaidHtml, /Proses Pesanan Sekarang/);
});

test('3. Konfirmasi sukses memanggil POST confirm-cash-payment dengan amountPaid, update status Paid, dan refresh data', async () => {
  const order = makeMobileCashOrder();
  const paidOrder: Order = {
    ...order,
    paymentStatus: 'paid',
    amountPaid: 36000,
    change: 0,
    cashierName: 'Kasir Ani',
  };

  const calls: Array<{ path: string; method?: string; body?: unknown }> = [];
  let updatedOrder: Order | undefined;
  let refreshCount = 0;

  const result = await executeConfirmCashPayment(
    {
      apiClient: (async <T,>(path: string, init: { method?: string; body?: unknown } = {}) => {
        calls.push({ path, method: init.method, body: init.body });
        return { order: paidOrder } as T;
      }) as typeof import('@/utils/api').api,
      inFlightIds: new Set<string>(),
      onConfirmedOrder: (confirmed) => {
        updatedOrder = confirmed;
      },
      refreshOrders: async () => {
        refreshCount += 1;
      },
    },
    order.id,
    order.total
  );

  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].path, `/api/orders/${encodeURIComponent(order.id)}/confirm-cash-payment`);
  assert.equal(calls[0].method, 'POST');
  assert.deepEqual(calls[0].body, { amountPaid: 36000 });
  assert.equal((updatedOrder as Order | undefined)?.paymentStatus, 'paid');
  assert.equal(refreshCount, 1);
});

test('4. Konfirmasi gagal mengembalikan pesan error dari backend dan memicu refresh sinkronisasi', async () => {
  const order = makeMobileCashOrder();
  let refreshed = false;
  let alerted = false;

  const result = await executeConfirmCashPayment(
    {
      apiClient: (async () => {
        throw new Error('Batas waktu pembayaran di kasir (30 menit) telah habis dan stok telah dikembalikan.');
      }) as typeof import('@/utils/api').api,
      inFlightIds: new Set<string>(),
      onConfirmedOrder: () => {
        assert.fail('onConfirmedOrder tidak boleh dipanggil saat request gagal');
      },
      refreshOrders: async () => {
        refreshed = true;
      },
      onErrorAlert: () => {
        alerted = true;
      },
    },
    order.id,
    order.total
  );

  assert.equal(result.ok, false);
  if (!result.ok) {
    assert.match(result.error, /Batas waktu pembayaran di kasir/);
  }
  assert.equal(refreshed, true);
  assert.equal(alerted, true);
});

test('5. Double submission dicegah saat konfirmasi untuk order yang sama masih berjalan', async () => {
  const order = makeMobileCashOrder();
  const inFlightIds = new Set<string>();
  let requestCount = 0;
  let releaseRequest!: () => void;

  const firstPromise = executeConfirmCashPayment(
    {
      apiClient: (async <T,>() => {
        requestCount += 1;
        await new Promise<void>((resolve) => {
          releaseRequest = resolve;
        });
        return { order: { ...order, paymentStatus: 'paid' as const } } as T;
      }) as typeof import('@/utils/api').api,
      inFlightIds,
      onConfirmedOrder: () => {},
      refreshOrders: async () => {},
    },
    order.id,
    order.total
  );

  const secondResult = await executeConfirmCashPayment(
    {
      apiClient: (async () => {
        requestCount += 1;
        throw new Error('Should not execute second request');
      }) as typeof import('@/utils/api').api,
      inFlightIds,
      onConfirmedOrder: () => {},
      refreshOrders: async () => {},
    },
    order.id,
    order.total
  );

  assert.equal(requestCount, 1);
  assert.equal(secondResult.ok, false);
  if (!secondResult.ok) {
    assert.match(secondResult.error, /sedang diproses/i);
  }

  releaseRequest();
  const firstResult = await firstPromise;
  assert.equal(firstResult.ok, true);
  assert.equal(inFlightIds.has(order.id), false);
});

test('6. Harga item qty 2 tidak dikalikan dua kali (18.000 x 2 = 36.000, bukan 72.000)', () => {
  const order = makeMobileCashOrder();
  const custom = toCustomOrder(order);

  assert.equal(custom.items.length, 1);
  assert.equal(custom.items[0].price, 18000);
  assert.equal(custom.items[0].qty, 2);
  assert.equal(custom.items[0].price * custom.items[0].qty, 36000);
  assert.equal(custom.total, 36000);

  const html = renderDetailHtml(order);
  assert.match(html, /Rp\s*18\.000/);
  assert.match(html, /Rp\s*36\.000/);
  assert.doesNotMatch(html, /Rp\s*72\.000/);
});
