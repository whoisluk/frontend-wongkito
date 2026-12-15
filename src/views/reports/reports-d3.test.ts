import assert from 'node:assert/strict';
import test from 'node:test';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Order } from '@/types';
import {
  HistoryOrderDetailModal,
  toHistoryOrder,
} from '@/views/reports/ReportsView';

const makeCompletedOrder = (
  items: Order['items'],
  overrides: Partial<Order> = {}
): Order => {
  const subtotal = items.reduce(
    (sum, ci) => sum + ci.menuItem.price * ci.quantity,
    0
  );
  return {
    id: 'ord-hist-1',
    orderNumber: 'WK-20261215-010',
    customerName: 'Siti Rahma',
    orderType: 'takeaway',
    items,
    subtotal,
    tax: 0,
    discount: 0,
    total: subtotal,
    paymentMethod: 'qris',
    paymentStatus: 'paid',
    amountPaid: subtotal,
    change: 0,
    status: 'completed',
    createdAt: '2026-12-15T12:00:00.000Z',
    cashierName: 'Kasir Budi',
    ...overrides,
  };
};

const renderModalHtml = (order: Order): string =>
  renderToStaticMarkup(
    React.createElement(HistoryOrderDetailModal, {
      order: toHistoryOrder(order),
      onPrintReceipt: () => {},
      onClose: () => {},
    })
  );

test('1. Quantity 1: item.price menyimpan harga satuan dan subtotal modal bernilai 1x harga satuan', () => {
  const order = makeCompletedOrder([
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
        stock: 10,
      },
      quantity: 1,
    },
  ]);

  const historyOrder = toHistoryOrder(order);
  assert.equal(historyOrder.totalItem, 1);
  assert.equal(historyOrder.items[0].price, 18000);
  assert.equal(historyOrder.items[0].qty, 1);
  assert.equal(historyOrder.totalBayar, 18000);

  const html = renderModalHtml(order);
  assert.match(html, /1x Kopi Susu Wong Kito Aren/);
  assert.match(html, /Rp\s*18\.000/);
});

test('2. Quantity 2: harga satuan Rp18.000 menghasilkan subtotal Rp36.000, bukan Rp72.000', () => {
  const order = makeCompletedOrder([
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
        stock: 10,
      },
      quantity: 2,
    },
  ]);

  const historyOrder = toHistoryOrder(order);
  assert.equal(historyOrder.totalItem, 2);
  assert.equal(historyOrder.items[0].price, 18000);
  assert.equal(historyOrder.items[0].qty, 2);
  assert.equal(historyOrder.items[0].price * historyOrder.items[0].qty, 36000);
  assert.equal(historyOrder.totalBayar, 36000);

  const html = renderModalHtml(order);
  assert.match(html, /2x Kopi Susu Wong Kito Aren/);
  assert.match(html, /@ Rp\s*18\.000/);
  assert.match(html, /Rp\s*36\.000/);
  assert.doesNotMatch(html, /Rp\s*72\.000/);
});

test('3. Quantity > 2 (qty 3 & qty 4) serta pajak/diskon menjaga totalTagihan sama persis dengan order.total backend', () => {
  const order = makeCompletedOrder(
    [
      {
        menuItem: {
          id: 'm-1',
          name: 'Kopi Susu',
          category: 'kopi',
          price: 18000,
          costPrice: 7000,
          description: '',
          image: '',
          isAvailable: true,
          stock: 10,
        },
        quantity: 3,
      },
      {
        menuItem: {
          id: 'm-2',
          name: 'Es Teh Manis',
          category: 'non-kopi',
          price: 12000,
          costPrice: 4000,
          description: '',
          image: '',
          isAvailable: true,
          stock: 10,
        },
        quantity: 4,
      },
    ],
    {
      subtotal: 102000,
      discount: 5000,
      tax: 9700,
      total: 106700,
      amountPaid: 106700,
    }
  );

  const historyOrder = toHistoryOrder(order);
  assert.equal(historyOrder.totalItem, 7);
  assert.equal(historyOrder.items[0].price, 18000);
  assert.equal(historyOrder.items[0].qty, 3);
  assert.equal(historyOrder.items[1].price, 12000);
  assert.equal(historyOrder.items[1].qty, 4);
  assert.equal(historyOrder.totalBayar, 106700);

  const html = renderModalHtml(order);
  // 3 * 18.000 = 54.000 (bukan 162.000)
  assert.match(html, /Rp\s*54\.000/);
  assert.doesNotMatch(html, /Rp\s*162\.000/);
  // 4 * 12.000 = 48.000 (bukan 192.000)
  assert.match(html, /Rp\s*48\.000/);
  assert.doesNotMatch(html, /Rp\s*192\.000/);
  // Total tagihan tetap menggunakan order.total dari backend
  assert.match(html, /Rp\s*106\.700/);
});
