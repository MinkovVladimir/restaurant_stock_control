import React, { useMemo, useState } from 'react';
import {
  Box,
  Heading,
  Text,
  VStack,
  HStack,
  SimpleGrid,
  Button,
  Badge,
  Flex,
} from '@chakra-ui/react';
import { initialDeliveries } from '../data/mockDeliveries';
import type {
  DeliveryItemInput,
  DeliveryRecord,
  ProductBatch,
  StockSummaryRow,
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

function getDaysLeft(expiresAt: string): number {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const exp = new Date(expiresAt);
  exp.setHours(0, 0, 0, 0);
  return Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

export function DeliveriesPage() {
  const todayStr = new Date().toISOString().slice(0, 10);

  const [deliveries, setDeliveries] = useState<DeliveryRecord[]>(initialDeliveries);
  const [deliveryNumber, setDeliveryNumber] = useState('SUP-2026-049');
  const [createdAt, setCreatedAt] = useState(todayStr);

  const [draftItems, setDraftItems] = useState<DeliveryItemInput[]>([
    {
      productId: 'prod-salmon',
      productName: 'Филе лосося охлаждённое (кг)',
      quantity: 6,
      shelfLifeDays: 3,
    },
  ]);

  const [productId, setProductId] = useState('prod-mozzarella');
  const [productName, setProductName] = useState('Сыр моцарелла (кг)');
  const [quantity, setQuantity] = useState(5);
  const [shelfLifeDays, setShelfLifeDays] = useState(5);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const handleAddDraftItem = () => {
    if (!productId.trim() || !productName.trim() || quantity <= 0 || shelfLifeDays <= 0) {
      setStatusMessage('Заполните ID, название, количество (> 0) и срок годности в днях (> 0).');
      return;
    }

    setDraftItems((prev) => [
      ...prev,
      {
        productId: productId.trim(),
        productName: productName.trim(),
        quantity: Number(quantity),
        shelfLifeDays: Number(shelfLifeDays),
      },
    ]);
    setStatusMessage(null);
  };

  const handleRemoveDraftItem = (index: number) => {
    setDraftItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateDelivery = (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryNumber.trim() || draftItems.length === 0) {
      setStatusMessage('Укажите номер поставки и добавьте хотя бы один продукт.');
      return;
    }

    const newDelivery: DeliveryRecord = {
      id: `del-${Date.now()}`,
      deliveryNumber: deliveryNumber.trim(),
      createdAt: createdAt || todayStr,
      items: draftItems.map((item) => ({
        ...item,
        expiresAt: item.expiresAt || calcExpiresAt(createdAt || todayStr, item.shelfLifeDays),
      })),
    };

    setDeliveries((prev) => [newDelivery, ...prev]);
    setDraftItems([]);
    setDeliveryNumber(`SUP-2026-${Math.floor(100 + Math.random() * 899)}`);
    setStatusMessage(`Поставка ${newDelivery.deliveryNumber} принята, партии зарегистрированы.`);
  };

  const batches = useMemo<ProductBatch[]>(() => {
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
          quantity: item.quantity,
          receivedAt: del.createdAt,
          shelfLifeDays: item.shelfLifeDays,
          expiresAt,
        });
      });
    }
    return list.sort((a, b) => a.expiresAt.localeCompare(b.expiresAt));
  }, [deliveries]);

  const stockSummary = useMemo<StockSummaryRow[]>(() => {
    const map = new Map<string, StockSummaryRow>();

    for (const batch of batches) {
      const current = map.get(batch.productId);
      if (!current) {
        map.set(batch.productId, {
          productId: batch.productId,
          productName: batch.productName,
          totalQuantity: batch.quantity,
          batchesCount: 1,
          nearestExpiresAt: batch.expiresAt,
        });
      } else {
        current.totalQuantity += batch.quantity;
        current.batchesCount += 1;
        if (batch.expiresAt < current.nearestExpiresAt) {
          current.nearestExpiresAt = batch.expiresAt;
        }
      }
    }

    return Array.from(map.values());
  }, [batches]);

  return (
    <VStack gap={6} align="stretch">
      <Box className="panel-card">
        <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
          <Box>
            <Heading size="lg" color="gray.50" mb={1}>
              Поставки и складские остатки
            </Heading>
            <Text fontSize="sm" color="gray.400">
              Регистрация входящих поставок, учёт отдельных партий с разными сроками годности и сводка остатков.
            </Text>
          </Box>
          <HStack gap={2}>
            <Badge colorPalette="teal" variant="subtle">
              Поставок: {deliveries.length}
            </Badge>
            <Badge colorPalette="purple" variant="subtle">
              Партий: {batches.length}
            </Badge>
          </HStack>
        </Flex>
      </Box>

      <SimpleGrid columns={{ base: 1, lg: 2 }} gap={6} alignItems="start">
        <Box as="form" onSubmit={handleCreateDelivery} className="panel-card">
          <Heading size="md" color="gray.100" mb={4}>
            Приём новой поставки
          </Heading>

          <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3} mb={4}>
            <Box>
              <Text fontSize="xs" color="gray.400" mb={1}>
                Номер поставки
              </Text>
              <input
                type="text"
                className="dark-input"
                style={{ width: '100%' }}
                value={deliveryNumber}
                onChange={(e) => setDeliveryNumber(e.target.value)}
              />
            </Box>
            <Box>
              <Text fontSize="xs" color="gray.400" mb={1}>
                Дата создания
              </Text>
              <input
                type="date"
                className="dark-input"
                style={{ width: '100%' }}
                value={createdAt}
                onChange={(e) => setCreatedAt(e.target.value)}
              />
            </Box>
          </SimpleGrid>

          <Box
            p={4}
            borderRadius="12px"
            bg="#0b111e"
            borderWidth="1px"
            borderColor="#1f2937"
            mb={4}
          >
            <Text fontSize="xs" fontWeight="600" color="gray.300" mb={3}>
              Добавить продукт в поставку
            </Text>

            <SimpleGrid columns={{ base: 1, sm: 2 }} gap={3} mb={3}>
              <Box>
                <Text fontSize="xs" color="gray.400" mb={1}>
                  ID продукта
                </Text>
                <input
                  type="text"
                  className="dark-input"
                  style={{ width: '100%' }}
                  value={productId}
                  onChange={(e) => setProductId(e.target.value)}
                />
              </Box>
              <Box>
                <Text fontSize="xs" color="gray.400" mb={1}>
                  Название продукта
                </Text>
                <input
                  type="text"
                  className="dark-input"
                  style={{ width: '100%' }}
                  value={productName}
                  onChange={(e) => setProductName(e.target.value)}
                />
              </Box>
              <Box>
                <Text fontSize="xs" color="gray.400" mb={1}>
                  Количество
                </Text>
                <input
                  type="number"
                  min={0.1}
                  step="any"
                  className="dark-input"
                  style={{ width: '100%' }}
                  value={quantity}
                  onChange={(e) => setQuantity(Number(e.target.value))}
                />
              </Box>
              <Box>
                <Text fontSize="xs" color="gray.400" mb={1}>
                  Срок хранения (дней)
                </Text>
                <input
                  type="number"
                  min={1}
                  className="dark-input"
                  style={{ width: '100%' }}
                  value={shelfLifeDays}
                  onChange={(e) => setShelfLifeDays(Number(e.target.value))}
                />
              </Box>
            </SimpleGrid>

            <Button
              type="button"
              size="sm"
              variant="outline"
              className="action-secondary-btn"
              onClick={handleAddDraftItem}
            >
              + Добавить позицию в поставку
            </Button>
          </Box>

          <VStack gap={2} align="stretch" mb={4}>
            <Text fontSize="xs" color="gray.400">
              Позиции в текущей поставке ({draftItems.length}):
            </Text>
            {draftItems.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                Список пуст — добавьте позиции выше.
              </Text>
            ) : (
              draftItems.map((item, index) => (
                <Flex
                  key={`${item.productId}-${index}`}
                  justify="space-between"
                  align="center"
                  p={3}
                  borderRadius="10px"
                  bg="#0e1627"
                  borderWidth="1px"
                  borderColor="#1f2937"
                  gap={2}
                >
                  <Box>
                    <Text fontSize="sm" fontWeight="600" color="gray.100">
                      {item.productName} ({item.productId})
                    </Text>
                    <Text fontSize="xs" color="gray.400">
                      Кол-во: {item.quantity} • Срок: {item.shelfLifeDays} дн. (годен до{' '}
                      {calcExpiresAt(createdAt || todayStr, item.shelfLifeDays)})
                    </Text>
                  </Box>
                  <Button
                    type="button"
                    size="xs"
                    variant="ghost"
                    color="red.300"
                    onClick={() => handleRemoveDraftItem(index)}
                  >
                    Удалить
                  </Button>
                </Flex>
              ))
            )}
          </VStack>

          {statusMessage && (
            <Text fontSize="sm" color="#6ee7b7" mb={3}>
              {statusMessage}
            </Text>
          )}

          <Button type="submit" className="action-primary-btn" width="100%">
            Зарегистрировать поставку
          </Button>
        </Box>

        <VStack gap={6} align="stretch">
          <Box className="panel-card">
            <Heading size="md" color="gray.100" mb={4}>
              Текущие складские остатки
            </Heading>

            <Box className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Продукт</th>
                    <th>Остаток</th>
                    <th>Партий</th>
                    <th>Ближайший срок</th>
                  </tr>
                </thead>
                <tbody>
                  {stockSummary.map((row) => (
                    <tr key={row.productId}>
                      <td>
                        <Text fontWeight="600" color="gray.100">
                          {row.productName}
                        </Text>
                        <Text fontSize="xs" color="gray.500">
                          ID: {row.productId}
                        </Text>
                      </td>
                      <td>
                        <Text fontWeight="600" color="#6ee7b7">
                          {row.totalQuantity}
                        </Text>
                      </td>
                      <td>{row.batchesCount}</td>
                      <td>{row.nearestExpiresAt}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Box>
          </Box>

          <Box className="panel-card">
            <Heading size="md" color="gray.100" mb={4}>
              Партии продуктов по срокам годности
            </Heading>

            <Box className="data-table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Поставка</th>
                    <th>Продукт</th>
                    <th>Кол-во</th>
                    <th>Годен до</th>
                    <th>Осталось</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.map((b) => {
                    const daysLeft = getDaysLeft(b.expiresAt);
                    return (
                      <tr key={b.batchId}>
                        <td>
                          <Text fontSize="xs" color="gray.300">
                            {b.deliveryNumber}
                          </Text>
                          <Text fontSize="11px" color="gray.500">
                            {b.receivedAt}
                          </Text>
                        </td>
                        <td>{b.productName}</td>
                        <td>{b.quantity}</td>
                        <td>{b.expiresAt}</td>
                        <td>
                          <Badge
                            bg={
                              daysLeft <= 2
                                ? 'rgba(190, 18, 60, 0.25)'
                                : daysLeft <= 5
                                  ? 'rgba(180, 83, 9, 0.25)'
                                  : 'rgba(6, 78, 59, 0.35)'
                            }
                            color={
                              daysLeft <= 2
                                ? '#fda4af'
                                : daysLeft <= 5
                                  ? '#fcd34d'
                                  : '#6ee7b7'
                            }
                          >
                            {daysLeft <= 0 ? 'Истёк' : `${daysLeft} дн.`}
                          </Badge>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </Box>
          </Box>
        </VStack>
      </SimpleGrid>
    </VStack>
  );
}