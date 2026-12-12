import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import {
  createOrder,
  createProduct,
  createSupply,
  fetchBatches,
  fetchDishes,
  fetchHotOffers,
  fetchOrders,
  fetchProducts,
  fetchSupplies,
  fetchWriteOffAnalytics,
  seedDemoData,
  type ApiBatch,
  type ApiDish,
  type ApiHotOffer,
  type ApiOrder,
  type ApiSupply,
  type ApiWriteOffAnalytics,
} from '../api/client';
import type {
  DeliveryItemInput,
  DeliveryRecord,
  Dish,
  OrderItem,
  OrderRecord,
  ProductBatch,
  ProductOption,
  StockSummaryRow,
} from '../types/inventory';

export type DishAvailability = {
  dish: Dish;
  isAvailable: boolean;
  maxPortions: number;
  missingIngredients: string[];
};

type InventoryContextValue = {
  products: ProductOption[];
  deliveries: DeliveryRecord[];
  batches: ProductBatch[];
  stockSummary: StockSummaryRow[];
  menuAvailability: DishAvailability[];
  orders: OrderRecord[];
  hotOffers: ApiHotOffer[];
  writeOffAnalytics: ApiWriteOffAnalytics | null;
  loading: boolean;
  error: string | null;
  refreshAll: () => Promise<void>;
  seedDemo: () => Promise<{ ok: boolean; message: string }>;
  addDelivery: (
    deliveryNumber: string,
    createdAt: string,
    items: DeliveryItemInput[]
  ) => Promise<{ ok: boolean; message: string; delivery?: DeliveryRecord }>;
  placeOrder: (
    tableNumber: string,
    items: OrderItem[]
  ) => Promise<{ ok: boolean; message: string }>;
};

const InventoryContext = createContext<InventoryContextValue | null>(null);

function toIsoDate(dateStr: string): string {
  return dateStr ? dateStr.slice(0, 10) : new Date().toISOString().slice(0, 10);
}

function formatTimeRu(isoStr: string): string {
  const dt = new Date(isoStr);
  if (Number.isNaN(dt.getTime())) return isoStr;
  return dt.toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' });
}

function mapBatch(b: ApiBatch): ProductBatch {
  return {
    batchId: String(b.id),
    deliveryId: String(b.supply_id),
    deliveryNumber: b.supply_number,
    productId: String(b.product_id),
    productName: b.product_name,
    unit: b.unit,
    quantity: Number(b.remaining_quantity.toFixed(3)),
    receivedAt: toIsoDate(b.created_at),
    shelfLifeDays: Math.max(1, Math.round(b.shelf_life_hours / 24)),
    expiresAt: toIsoDate(b.expires_at),
    remainingHours: b.remaining_hours,
    status: b.status,
  };
}

function mapSupply(s: ApiSupply): DeliveryRecord {
  return {
    id: String(s.id),
    deliveryNumber: s.supply_number,
    createdAt: toIsoDate(s.created_at),
    items: s.batches.map((b) => ({
      productId: String(b.product_id),
      productName: b.product_name,
      unit: b.unit,
      quantity: Number(b.initial_quantity.toFixed(3)),
      shelfLifeDays: Math.max(1, Math.round(b.shelf_life_hours / 24)),
      expiresAt: toIsoDate(b.expires_at),
    })),
  };
}

function mapDishAvailability(d: ApiDish): DishAvailability {
  return {
    dish: {
      id: String(d.id),
      name: d.name,
      category: 'Основное меню',
      price: d.price,
      ingredients: d.ingredients.map((ing) => ({
        productId: String(ing.product_id),
        productName: `${ing.product_name} (${ing.unit})`,
        unit: ing.unit,
        amountPerPortion: ing.quantity_required,
      })),
    },
    isAvailable: d.is_available,
    maxPortions: d.max_portions,
    missingIngredients: d.missing_ingredients,
  };
}

function mapOrder(ord: ApiOrder): OrderRecord {
  return {
    id: String(ord.id),
    orderNumber: ord.order_number,
    tableNumber: ord.status === 'completed' ? 'Оформлен' : ord.status,
    createdAt: formatTimeRu(ord.created_at),
    items: ord.items.map((item) => ({
      dishId: String(item.dish_id),
      dishName: item.dish_name,
      portions: item.quantity,
      pricePerPortion: item.price_per_unit,
    })),
    totalAmount: ord.total_price,
    writeOffs: [],
  };
}

export function InventoryProvider({ children }: { children: React.ReactNode }) {
  const [products, setProducts] = useState<ProductOption[]>([]);
  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>([]);
  const [batches, setBatches] = useState<ProductBatch[]>([]);
  const [menuAvailability, setMenuAvailability] = useState<DishAvailability[]>([]);
  const [orders, setOrders] = useState<OrderRecord[]>([]);
  const [hotOffers, setHotOffers] = useState<ApiHotOffer[]>([]);
  const [writeOffAnalytics, setWriteOffAnalytics] = useState<ApiWriteOffAnalytics | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const refreshAll = useCallback(async () => {
    try {
      setError(null);
      const [
        apiProducts,
        apiSupplies,
        apiBatches,
        apiDishes,
        apiOrders,
        apiHotOffers,
        apiWriteOffs,
      ] = await Promise.all([
        fetchProducts(),
        fetchSupplies(),
        fetchBatches(),
        fetchDishes(),
        fetchOrders(),
        fetchHotOffers(96),
        fetchWriteOffAnalytics(),
      ]);

      setProducts(
        apiProducts.map((p) => ({
          id: p.id,
          name: p.name,
          unit: p.unit,
          minStockThreshold: p.min_stock_threshold,
        }))
      );
      setDeliveries(apiSupplies.map(mapSupply));
      setBatches(
        apiBatches
          .filter((b) => !b.is_written_off && b.remaining_quantity > 0)
          .map(mapBatch)
          .sort((a, b) => a.expiresAt.localeCompare(b.expiresAt))
      );
      setMenuAvailability(apiDishes.map(mapDishAvailability));
      setOrders(apiOrders.map(mapOrder));
      setHotOffers(apiHotOffers);
      setWriteOffAnalytics(apiWriteOffs);
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'Не удалось загрузить данные с сервера. Проверьте, запущен ли backend.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshAll();
  }, [refreshAll]);

  const stockSummary = useMemo<StockSummaryRow[]>(() => {
    const map = new Map<string, StockSummaryRow>();

    for (const batch of batches) {
      if (batch.quantity <= 0) continue;
      const current = map.get(batch.productId);
      if (!current) {
        map.set(batch.productId, {
          productId: batch.productId,
          productName: batch.productName,
          unit: batch.unit,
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

  const seedDemo = useCallback(async (): Promise<{ ok: boolean; message: string }> => {
    try {
      const res = await seedDemoData();
      await refreshAll();
      return { ok: true, message: res.details };
    } catch (err) {
      return {
        ok: false,
        message: err instanceof Error ? err.message : 'Не удалось загрузить демо-данные.',
      };
    }
  }, [refreshAll]);

  const addDelivery = useCallback(
    async (
      deliveryNumber: string,
      _createdAt: string,
      items: DeliveryItemInput[]
    ): Promise<{ ok: boolean; message: string; delivery?: DeliveryRecord }> => {
      try {
        const knownById = new Map(products.map((p) => [p.id, p]));
        const knownByName = new Map(
          products.map((p) => [p.name.trim().toLowerCase(), p])
        );

        const resolvedItems: {
          product_id: number;
          quantity: number;
          shelf_life_hours: number;
        }[] = [];

        for (const item of items) {
          const parsedId = Number(item.productId);
          let targetProductId: number | null =
            Number.isInteger(parsedId) && knownById.has(parsedId) ? parsedId : null;

          if (targetProductId === null) {
            const byName = knownByName.get(item.productName.trim().toLowerCase());
            if (byName) {
              targetProductId = byName.id;
            } else {
              const created = await createProduct({
                name: item.productName.trim(),
                unit: (item.unit ?? 'г').trim() || 'г',
                min_stock_threshold: 0,
              });
              targetProductId = created.id;
              knownById.set(created.id, {
                id: created.id,
                name: created.name,
                unit: created.unit,
                minStockThreshold: created.min_stock_threshold,
              });
              knownByName.set(created.name.trim().toLowerCase(), {
                id: created.id,
                name: created.name,
                unit: created.unit,
                minStockThreshold: created.min_stock_threshold,
              });
            }
          }

          resolvedItems.push({
            product_id: targetProductId,
            quantity: Number(item.quantity),
            shelf_life_hours: Math.max(1, Math.round(item.shelfLifeDays * 24)),
          });
        }

        const createdSupply = await createSupply({
          supply_number: deliveryNumber,
          items: resolvedItems,
        });

        await refreshAll();

        const mapped = mapSupply(createdSupply);
        return {
          ok: true,
          message: `Поставка ${mapped.deliveryNumber} принята, партии зарегистрированы.`,
          delivery: mapped,
        };
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error ? err.message : 'Не удалось зарегистрировать поставку.',
        };
      }
    },
    [products, refreshAll]
  );

  const placeOrder = useCallback(
    async (
      tableNumber: string,
      items: OrderItem[]
    ): Promise<{ ok: boolean; message: string }> => {
      if (items.length === 0) {
        return { ok: false, message: 'Добавьте хотя бы одно блюдо в заказ.' };
      }

      const suffix = tableNumber.trim() ? ` • ${tableNumber.trim()}` : '';
      const orderNumber = `ORD-${Math.floor(1000 + Math.random() * 9000)}${suffix}`;

      try {
        const created = await createOrder({
          order_number: orderNumber,
          items: items.map((item) => ({
            dish_id: Number(item.dishId),
            quantity: item.portions,
          })),
        });

        await refreshAll();

        return {
          ok: true,
          message: `Заказ ${created.order_number} оформлен! Продукты списаны по партиям с ближайшим сроком годности.`,
        };
      } catch (err) {
        return {
          ok: false,
          message: err instanceof Error ? err.message : 'Не удалось оформить заказ.',
        };
      }
    },
    [refreshAll]
  );

  return (
    <InventoryContext.Provider
      value={{
        products,
        deliveries,
        batches,
        stockSummary,
        menuAvailability,
        orders,
        hotOffers,
        writeOffAnalytics,
        loading,
        error,
        refreshAll,
        seedDemo,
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
