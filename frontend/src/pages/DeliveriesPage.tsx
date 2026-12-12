import React, { useEffect, useState } from 'react';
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
import { useInventory } from '../context/InventoryContext';
import type { DeliveryItemInput } from '../types/inventory';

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
  const { products, deliveries, batches, stockSummary, addDelivery } = useInventory();

  const [deliveryNumber, setDeliveryNumber] = useState(
    () => `SUP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`
  );
  const [createdAt, setCreatedAt] = useState(todayStr);

  const [draftItems, setDraftItems] = useState<DeliveryItemInput[]>([]);

  const [selectedProductId, setSelectedProductId] = useState<string>('');
  const [productName, setProductName] = useState('');
  const [unit, setUnit] = useState('г');
  const [quantity, setQuantity] = useState(500);
  const [shelfLifeDays, setShelfLifeDays] = useState(4);
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ ok: boolean; text: string } | null>(null);

  useEffect(() => {
    if (products.length > 0 && !selectedProductId && !productName) {
      const first = products[0];
      setSelectedProductId(String(first.id));
      setProductName(first.name);
      setUnit(first.unit);
    }
  }, [products, selectedProductId, productName]);

  const handleSelectProduct = (val: string) => {
    setSelectedProductId(val);
    if (val === 'new') {
      setProductName('');
      setUnit('г');
      return;
    }
    const found = products.find((p) => String(p.id) === val);
    if (found) {
      setProductName(found.name);
      setUnit(found.unit);
    }
  };

  const handleAddDraftItem = () => {
    if (!productName.trim() || quantity <= 0 || shelfLifeDays <= 0) {
      setStatusMessage({
        ok: false,
        text: 'Укажите продукт, количество (> 0) и срок годности в днях (> 0).',
      });
      return;
    }

    setDraftItems((prev) => [
      ...prev,
      {
        productId: selectedProductId && selectedProductId !== 'new' ? selectedProductId : '',
        productName: productName.trim(),
        unit: unit.trim() || 'г',
        quantity: Number(quantity),
        shelfLifeDays: Number(shelfLifeDays),
      },
    ]);
    setStatusMessage(null);
  };

  const handleRemoveDraftItem = (index: number) => {
    setDraftItems((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleCreateDelivery = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!deliveryNumber.trim() || draftItems.length === 0) {
      setStatusMessage({
        ok: false,
        text: 'Укажите номер поставки и добавьте хотя бы один продукт.',
      });
      return;
    }

    setSubmitting(true);
    const res = await addDelivery(deliveryNumber.trim(), createdAt || todayStr, draftItems);
    setSubmitting(false);
    setStatusMessage({ ok: res.ok, text: res.message });
    if (res.ok) {
      setDraftItems([]);
      setDeliveryNumber(
        `SUP-${new Date().getFullYear()}-${Math.floor(100 + Math.random() * 899)}`
      );
    }
  };

  const activeBatches = batches.filter((b) => b.quantity > 0);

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
              Активных партий: {activeBatches.length}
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
                  Продукт из каталога
                </Text>
                <select
                  className="dark-input"
                  style={{ width: '100%' }}
                  value={selectedProductId || 'new'}
                  onChange={(e) => handleSelectProduct(e.target.value)}
                >
                  {products.map((p) => (
                    <option key={p.id} value={String(p.id)}>
                      {p.name} ({p.unit})
                    </option>
                  ))}
                  <option value="new">+ Новый продукт</option>
                </select>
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
                  onChange={(e) => {
                    setProductName(e.target.value);
                    const match = products.find(
                      (p) => p.name.trim().toLowerCase() === e.target.value.trim().toLowerCase()
                    );
                    setSelectedProductId(match ? String(match.id) : 'new');
                    if (match) setUnit(match.unit);
                  }}
                  placeholder="Например, Лосось филе"
                />
              </Box>
              <Box>
                <Text fontSize="xs" color="gray.400" mb={1}>
                  Количество ({unit || 'ед.'})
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
                      {item.productName} {item.productId ? `(ID: ${item.productId})` : '(новый)'}
                    </Text>
                    <Text fontSize="xs" color="gray.400">
                      Кол-во: {item.quantity} {item.unit || ''} • Срок: {item.shelfLifeDays} дн. (годен до{' '}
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
            <Text fontSize="sm" color={statusMessage.ok ? '#6ee7b7' : '#fda4af'} mb={3}>
              {statusMessage.text}
            </Text>
          )}

          <Button type="submit" className="action-primary-btn" width="100%" disabled={submitting}>
            {submitting ? 'Регистрация...' : 'Зарегистрировать поставку'}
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
                          {row.totalQuantity} {row.unit}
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
                    <th>Остаток</th>
                    <th>Годен до</th>
                    <th>Осталось</th>
                  </tr>
                </thead>
                <tbody>
                  {activeBatches.map((b) => {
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
                        <td>
                          {b.quantity} {b.unit}
                        </td>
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