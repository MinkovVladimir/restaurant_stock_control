const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) ?? '';

export type ApiProduct = {
  id: number;
  name: string;
  unit: string;
  min_stock_threshold: number;
};

export type ApiBatch = {
  id: number;
  supply_id: number;
  supply_number: string;
  product_id: number;
  product_name: string;
  unit: string;
  initial_quantity: number;
  remaining_quantity: number;
  shelf_life_hours: number;
  expires_at: string;
  remaining_hours: number;
  status: string;
  is_written_off: boolean;
  created_at: string;
};

export type ApiSupply = {
  id: number;
  supply_number: string;
  created_at: string;
  batches: ApiBatch[];
};

export type ApiProductStock = {
  product_id: number;
  product_name: string;
  unit: string;
  min_stock_threshold: number;
  available_quantity: number;
  expiring_soon_quantity: number;
  expired_quantity: number;
  active_batches_count: number;
  needs_restock: boolean;
  recommended_order_quantity: number;
};

export type ApiDishIngredient = {
  product_id: number;
  product_name: string;
  unit: string;
  quantity_required: number;
  available_quantity: number;
  is_enough: boolean;
};

export type ApiDish = {
  id: number;
  name: string;
  price: number;
  is_available: boolean;
  max_portions: number;
  missing_ingredients: string[];
  ingredients: ApiDishIngredient[];
};

export type ApiOrderItem = {
  dish_id: number;
  dish_name: string;
  quantity: number;
  price_per_unit: number;
  subtotal: number;
};

export type ApiOrder = {
  id: number;
  order_number: string;
  status: string;
  total_price: number;
  created_at: string;
  items: ApiOrderItem[];
};

export type ApiHotOfferIngredient = {
  product_id: number;
  product_name: string;
  unit: string;
  batch_id: number;
  supply_number: string;
  batch_remaining_quantity: number;
  quantity_required: number;
  portions_to_clear_batch: number;
  remaining_hours: number;
  dishes_using_product_count: number;
  ingredient_score: number;
};

export type ApiHotOffer = {
  dish_id: number;
  dish_name: string;
  price: number;
  max_portions: number;
  priority_score: number;
  priority_level: string;
  recommendation_reason: string;
  reasons: string[];
  expiring_ingredients: ApiHotOfferIngredient[];
};

export type ApiProductWriteOffStat = {
  product_id: number;
  product_name: string;
  unit: string;
  written_off_batches_count: number;
  total_written_off_quantity: number;
  total_supplied_quantity: number;
  loss_percentage: number;
};

export type ApiWriteOffEvent = {
  movement_id: number;
  batch_id: number;
  supply_number: string;
  product_name: string;
  quantity: number;
  unit: string;
  created_at: string;
};

export type ApiWriteOffAnalytics = {
  total_written_off_batches: number;
  total_written_off_events: number;
  by_product: ApiProductWriteOffStat[];
  recent_write_offs: ApiWriteOffEvent[];
};

export type ApiSimulatorAction = {
  action: string;
  details: string;
  created_entities: Record<string, number | string>;
};

async function extractErrorMessage(res: Response): Promise<string> {
  try {
    const data = await res.json();
    if (typeof data?.detail === 'string') {
      return data.detail;
    }
    if (data?.detail && typeof data.detail === 'object') {
      const msg = data.detail.message ? String(data.detail.message) : '';
      const shortages = Array.isArray(data.detail.shortages)
        ? data.detail.shortages.join('; ')
        : '';
      if (msg && shortages) return `${msg}: ${shortages}`;
      if (msg) return msg;
    }
  } catch {
    // ignore JSON parse errors
  }
  return `Ошибка сервера (${res.status})`;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
    ...init,
  });

  if (!res.ok) {
    throw new Error(await extractErrorMessage(res));
  }

  return res.json() as Promise<T>;
}

export function fetchProducts(): Promise<ApiProduct[]> {
  return request<ApiProduct[]>('/api/products');
}

export function createProduct(payload: {
  name: string;
  unit: string;
  min_stock_threshold?: number;
}): Promise<ApiProduct> {
  return request<ApiProduct>('/api/products', {
    method: 'POST',
    body: JSON.stringify({
      name: payload.name,
      unit: payload.unit,
      min_stock_threshold: payload.min_stock_threshold ?? 0,
    }),
  });
}

export function fetchSupplies(): Promise<ApiSupply[]> {
  return request<ApiSupply[]>('/api/supplies');
}

export function createSupply(payload: {
  supply_number: string;
  items: { product_id: number; quantity: number; shelf_life_hours: number }[];
}): Promise<ApiSupply> {
  return request<ApiSupply>('/api/supplies', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchBatches(): Promise<ApiBatch[]> {
  return request<ApiBatch[]>('/api/stock/batches');
}

export function fetchDishes(): Promise<ApiDish[]> {
  return request<ApiDish[]>('/api/dishes');
}

export function fetchHotOffers(hours = 96): Promise<ApiHotOffer[]> {
  return request<ApiHotOffer[]>(`/api/dishes/hot-offers?hours=${hours}`);
}

export function fetchOrders(): Promise<ApiOrder[]> {
  return request<ApiOrder[]>('/api/orders');
}

export function createOrder(payload: {
  order_number: string;
  items: { dish_id: number; quantity: number }[];
}): Promise<ApiOrder> {
  return request<ApiOrder>('/api/orders', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function fetchWriteOffAnalytics(): Promise<ApiWriteOffAnalytics> {
  return request<ApiWriteOffAnalytics>('/api/analytics/write-offs');
}

export function seedDemoData(): Promise<ApiSimulatorAction> {
  return request<ApiSimulatorAction>('/api/simulator/seed', {
    method: 'POST',
  });
}
