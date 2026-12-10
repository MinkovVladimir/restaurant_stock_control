import type { DeliveryRecord } from '../types/inventory';

function daysFromNowIso(days: number): string {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString().slice(0, 10);
}

const todayIso = new Date().toISOString().slice(0, 10);

export const initialDeliveries: DeliveryRecord[] = [
  {
    id: 'del-101',
    deliveryNumber: 'SUP-2026-041',
    createdAt: todayIso,
    items: [
      {
        productId: 'prod-salmon',
        productName: 'Филе лосося охлаждённое (кг)',
        quantity: 12,
        shelfLifeDays: 2,
        expiresAt: daysFromNowIso(2),
      },
      {
        productId: 'prod-mozzarella',
        productName: 'Сыр моцарелла (кг)',
        quantity: 8,
        shelfLifeDays: 6,
        expiresAt: daysFromNowIso(6),
      },
    ],
  },
  {
    id: 'del-102',
    deliveryNumber: 'SUP-2026-045',
    createdAt: todayIso,
    items: [
      {
        productId: 'prod-salmon',
        productName: 'Филе лосося охлаждённое (кг)',
        quantity: 15,
        shelfLifeDays: 7,
        expiresAt: daysFromNowIso(7),
      },
      {
        productId: 'prod-tomato',
        productName: 'Томаты черри (кг)',
        quantity: 10,
        shelfLifeDays: 4,
        expiresAt: daysFromNowIso(4),
      },
    ],
  },
];