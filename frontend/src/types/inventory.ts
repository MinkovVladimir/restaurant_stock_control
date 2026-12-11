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