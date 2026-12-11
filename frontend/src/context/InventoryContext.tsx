import React, { createContext, useContext, useMemo, useState } from 'react';
import { initialDeliveries } from '../data/mockDeliveries';
import { restaurantMenu } from '../data/mockMenu';
import type {
  DeliveryItemInput,
  DeliveryRecord,
  Dish,
  OrderItem,
  OrderRecord,
  ProductBatch,
  StockSummaryRow,
  WriteOffLog,
} from '../types/inventory';

function calcExpiresAt(createdAt: string, shelfLifeDays: number): string {
  const base = createdAt ? new Date(createdAt) : new Date();
  if (Number.isNaN(base.getTime())) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + Math.max(1, shelfLifeDays));
    return fallback.toISOString().slice(0, 10);
  }
  base.setDate(base.getDate() + Math.max(1, shelfLifeDays));
  return base.toISOString().slice(0, 10);
}

function buildInitialBatches(deliveries: DeliveryRecord[]): ProductBatch[] {
  const list: ProductBatch[] = [];
  for (const del of deliveries) {
    del.items.forEach((item, idx) => {
      const expiresAt = item.expiresAt || calcExpiresAt(del.createdAt, item.shelfLifeDays);
      list.push({
        batchId: `${del.id}-b${idx + 1}`,
        deliveryId: del.id,
        deliveryNumber: del.deliveryNumber,
        productId: item.productId,
        productName: item.productName,
        quantity: Number(item.quantity.toFixed(3)),
        receivedAt: del.createdAt,
        shelfLifeDays: item.shelfLifeDays,
        expiresAt,
      });
    });
  }
  return list.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
}

export type DishAvailability = {
  dish: Dish;
  isAvailable: boolean;
  maxPortions: number;
  missingIngredients: string[];
};

type InventoryContextValue = {
  deliveries: DeliveryRecord[];
  batches: ProductBatch[];
  stockSummary: StockSummaryRow[];
  menuAvailability: DishAvailability[];
  orders: OrderRecord[];
  addDelivery: (deliveryNumber: string, createdAt: string, items: DeliveryItemInput[]) => DeliveryRecord;
  placeOrder: (tableNumber: string, items: OrderItem[]) => { ok: boolean; message: string };
};

const InventoryContext = createContext<InventoryContextValue | null>(null);

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>(initialDeliveries);
  const [batches, setBatches] = useState<ProductBatch[]>(() =>
    buildInitialBatches(initialDeliveries)
  );
  const [orders, setOrders] = useState<OrderRecord[]>([]);

  const stockSummary = useMemo<StockSummaryRow[]>(() => {
    const map = new Map<string, StockSummaryRow>();

    for (const batch of batches) {
      if (batch.quantity <= 0) continue;
      const current = map.get(batch.productId);
      if (!current) {
        map.set(batch.productId, {
          productId: batch.productId,
          productName: batch.productName,
          totalQuantity: Number(batch.quantity.toFixed(3)),
          batchesCount: 1,
          nearestExpiresAt: batch.expiresAt,
        });
      } else {
        current.totalQuantity = Number((current.totalQuantity + batch.quantity).toFixed(3));
        current.batchesCount += 1;
        if (batch.expiresAt < current.nearestExpiresAt) {
          current.nearestExpiresAt = batch.expiresAt;
        }
      }
    }

    return Array.from(map.values());
  }, [batches]);

  const stockByProduct = useMemo(() => {
    const map = new Map<string, number>();
    for (const row of stockSummary) {
      map.set(row.productId, row.totalQuantity);
    }
    return map;
  }, [stockSummary]);

  const menuAvailability = useMemo<DishAvailability[]>(() => {
    return restaurantMenu.map((dish) => {
      let maxPortions = Infinity;
      const missingIngredients: string[] = [];

      for (const ing of dish.ingredients) {
        const availableQty = stockByProduct.get(ing.productId) ?? 0;
        const possible = Math.floor(availableQty / ing.amountPerPortion);
        if (possible < maxPortions) {
          maxPortions = possible;
        }
        if (availableQty < ing.amountPerPortion) {
          missingIngredients.push(
            `${ing.productName} (нужно ${ing.amountPerPortion}, на складе ${availableQty})`
          );
        }
      }

      const safeMax = Number.isFinite(maxPortions) ? Math.max(0, maxPortions) : 0;
      return {
        dish,
        isAvailable: safeMax > 0,
        maxPortions: safeMax,
        missingIngredients,
      };
    });
  }, [stockByProduct]);

  const addDelivery = (
    deliveryNumber: string,
    createdAt: string,
    items: DeliveryItemInput[]
  ): DeliveryRecord => {
    const id = `del-${Date.now()}`;
    const normalizedItems = items.map((item) => ({
      ...item,
      expiresAt: item.expiresAt || calcExpiresAt(createdAt, item.shelfLifeDays),
    }));

    const newDelivery: DeliveryRecord = {
      id,
      deliveryNumber,
      createdAt,
      items: normalizedItems,
    };

    const newBatches: ProductBatch[] = normalizedItems.map((item, idx) => ({
      batchId: `${id}-b${idx + 1}`,
      deliveryId: id,
      deliveryNumber,
      productId: item.productId,
      productName: item.productName,
      quantity: Number(item.quantity.toFixed(3)),
      receivedAt: createdAt,
      shelfLifeDays: item.shelfLifeDays,
      expiresAt: item.expiresAt!,
    }));

    setDeliveries((prev) => [newDelivery, ...prev]);
    setBatches((prev) =>
      [...prev, ...newBatches].sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
    );

    return newDelivery;
  };

  const placeOrder = (
    tableNumber: string,
    items: OrderItem[]
  ): { ok: boolean; message: string } => {
    if (items.length === 0) {
      return { ok: false, message: 'Добавьте хотя бы одно блюдо в заказ.' };
    }

    // 1. Считаем суммарную потребность по каждому продукту
    const requiredByProduct = new Map<string, { name: string; needed: number }>();
    for (const item of items) {
      const dish = restaurantMenu.find((d) => d.id === item.dishId);
      if (!dish) continue;
      for (const ing of dish.ingredients) {
        const prev = requiredByProduct.get(ing.productId);
        const addQty = ing.amountPerPortion * item.portions;
        if (!prev) {
          requiredByProduct.set(ing.productId, {
            name: ing.productName,
            needed: Number(addQty.toFixed(3)),
          });
        } else {
          prev.needed = Number((prev.needed + addQty).toFixed(3));
        }
      }
    }

    // 2. Проверяем, хватает ли продуктов на складе
    for (const [prodId, req] of requiredByProduct.entries()) {
      const available = stockByProduct.get(prodId) ?? 0;
      if (available + 1e-6 < req.needed) {
        return {
          ok: false,
          message: `Недостаточно продукта «${req.name}»: требуется ${req.needed}, доступно ${available}. Блюдо переведено в стоп-лист.`,
        };
      }
    }

    // 3. Списываем продукты со склада по принципу FEFO (раньше истекает -> списывается первым)
    const writeOffs: WriteOffLog[] = [];
    const updatedBatches = batches.map((b) => ({ ...b }));

    for (const [prodId, req] of requiredByProduct.entries()) {
      let remaining = req.needed;
      for (const batch of updatedBatches) {
        if (remaining <= 1e-6) break;
        if (batch.productId !== prodId || batch.quantity <= 0) continue;

        const deduct = Math.min(batch.quantity, remaining);
        batch.quantity = Number((batch.quantity - deduct).toFixed(3));
        remaining = Number((remaining - deduct).toFixed(3));

        writeOffs.push({
          batchId: batch.batchId,
          deliveryNumber: batch.deliveryNumber,
          productName: batch.productName,
          quantityDeducted: Number(deduct.toFixed(3)),
          expiresAt: batch.expiresAt,
        });
      }
    }

    const totalAmount = items.reduce(
      (sum, item) => sum + item.pricePerPortion * item.portions,
      0
    );

    const newOrder: OrderRecord = {
      id: `ord-${Date.now()}`,
      orderNumber: `ORD-${Math.floor(1000 + Math.random() * 9000)}`,
      tableNumber: tableNumber.trim() || 'Зал • Стол №1',
      createdAt: new Date().toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' }),
      items,
      totalAmount,
      writeOffs,
    };

    setBatches(updatedBatches);
    setOrders((prev) => [newOrder, ...prev]);

    return {
      ok: true,
      message: `Заказ ${newOrder.orderNumber} оформлен! Продукты списаны по партиям с ближайшим сроком годности.`,
    };
  };

  return (
    <InventoryContext.Provider
      value={{
        deliveries,
        batches,
        stockSummary,
        menuAvailability,
        orders,
        addDelivery,
        placeOrder,
      }}
    >
      {children}
    </InventoryContext.Provider>
  );
}

export function useInventory() {
  const ctx = useContext(InventoryContext);
  if (!ctx) {
    throw new Error('useInventory must be used inside InventoryProvider');
  }
  return ctx;
}