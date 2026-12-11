export type DeliveryItemInput = {
  productId: string;
  productName: string;
  quantity: number;
  shelfLifeDays: number;
  expiresAt?: string;
};

export type DeliveryRecord = {
  id: string;
  deliveryNumber: string;
  createdAt: string;
  items: DeliveryItemInput[];
};

export type ProductBatch = {
  batchId: string;
  deliveryId: string;
  deliveryNumber: string;
  productId: string;
  productName: string;
  quantity: number;
  receivedAt: string;
  shelfLifeDays: number;
  expiresAt: string;
};

export type StockSummaryRow = {
  productId: string;
  productName: string;
  totalQuantity: number;
  batchesCount: number;
  nearestExpiresAt: string;
};

export type DishIngredient = {
  productId: string;
  productName: string;
  amountPerPortion: number;
};

export type Dish = {
  id: string;
  name: string;
  category: string;
  price: number;
  ingredients: DishIngredient[];
};

export type OrderItem = {
  dishId: string;
  dishName: string;
  portions: number;
  pricePerPortion: number;
};

export type WriteOffLog = {
  batchId: string;
  deliveryNumber: string;
  productName: string;
  quantityDeducted: number;
  expiresAt: string;
};

export type OrderRecord = {
  id: string;
  orderNumber: string;
  tableNumber: string;
  createdAt: string;
  items: OrderItem[];
  totalAmount: number;
  writeOffs: WriteOffLog[];
};