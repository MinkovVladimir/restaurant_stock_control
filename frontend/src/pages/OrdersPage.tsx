import React, { useState } from 'react';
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
import type { OrderItem } from '../types/inventory';

export function OrdersPage() {
  const { menuAvailability, orders, placeOrder } = useInventory();

  const [tableNumber, setTableNumber] = useState('Зал • Стол №4');
  const [cart, setCart] = useState<OrderItem[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  const stopListCount = menuAvailability.filter((m) => !m.isAvailable).length;

  const handleAddToCart = (dishId: string) => {
    const entry = menuAvailability.find((m) => m.dish.id === dishId);
    if (!entry || !entry.isAvailable) return;

    setCart((prev) => {
      const existing = prev.find((item) => item.dishId === dishId);
      if (existing) {
        if (existing.portions + 1 > entry.maxPortions) {
          setFeedback({
            ok: false,
            text: `Для блюда «${entry.dish.name}» на складе хватает ингредиентов максимум на ${entry.maxPortions} порц.`,
          });
          return prev;
        }
        setFeedback(null);
        return prev.map((item) =>
          item.dishId === dishId ? { ...item, portions: item.portions + 1 } : item
        );
      }

      setFeedback(null);
      return [
        ...prev,
        {
          dishId: entry.dish.id,
          dishName: entry.dish.name,
          portions: 1,
          pricePerPortion: entry.dish.price,
        },
      ];
    });
  };

  const handleRemoveFromCart = (dishId: string) => {
    setCart((prev) => prev.filter((item) => item.dishId !== dishId));
  };

  const handleConfirmOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const res = await placeOrder(tableNumber, cart);
    setSubmitting(false);
    setFeedback({ ok: res.ok, text: res.message });
    if (res.ok) {
      setCart([]);
    }
  };

  const totalOrderSum = cart.reduce(
    (sum, item) => sum + item.pricePerPortion * item.portions,
    0
  );

  return (
    <VStack gap={6} align="stretch">
      <Box className="panel-card">
        <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
          <Box>
            <Heading size="lg" color="gray.50" mb={1}>
              Заказы и автоматический стоп-лист
            </Heading>
            <Text fontSize="sm" color="gray.400">
              Проверка ингредиентов перед приёмом заказа, списание со склада по принципу FEFO и блокировка блюд без остатков.
            </Text>
          </Box>
          <HStack gap={2}>
            <Badge
              bg="rgba(6, 78, 59, 0.35)"
              color="#6ee7b7"
            >
              Доступно блюд: {menuAvailability.length - stopListCount}
            </Badge>
            <Badge
              bg={stopListCount > 0 ? 'rgba(190, 18, 60, 0.25)' : 'rgba(55, 65, 81, 0.4)'}
              color={stopListCount > 0 ? '#fda4af' : '#d1d5db'}
            >
              В стоп-листе: {stopListCount}
            </Badge>
          </HStack>
        </Flex>
      </Box>

      <SimpleGrid columns={{ base: 1, lg: 12 }} gap={6} alignItems="start">
        {/* Левая колонка: Меню и стоп-лист */}
        <Box gridColumn={{ base: 'span 1', lg: 'span 7' }} className="panel-card">
          <Heading size="md" color="gray.100" mb={4}>
            Меню ресторана и контроль ингредиентов
          </Heading>

          <VStack gap={3} align="stretch">
            {menuAvailability.map(({ dish, isAvailable, maxPortions, missingIngredients }) => (
              <Box
                key={dish.id}
                p={4}
                borderRadius="12px"
                bg={isAvailable ? '#0b111e' : 'rgba(69, 10, 10, 0.2)'}
                borderWidth="1px"
                borderColor={isAvailable ? '#1f2937' : 'rgba(244, 63, 94, 0.35)'}
              >
                <Flex justify="space-between" align="start" gap={3} wrap="wrap">
                  <Box flex="1">
                    <HStack gap={2} mb={1} wrap="wrap">
                      <Text fontWeight="600" color="gray.100">
                        {dish.name}
                      </Text>
                      <Badge
                        bg={
                          isAvailable
                            ? 'rgba(6, 78, 59, 0.35)'
                            : 'rgba(190, 18, 60, 0.3)'
                        }
                        color={isAvailable ? '#6ee7b7' : '#fda4af'}
                      >
                        {isAvailable ? `Доступно (${maxPortions} порц.)` : 'СТОП-ЛИСТ'}
                      </Badge>
                    </HStack>

                    <Text fontSize="xs" color="gray.400" mb={2}>
                      {dish.category} • {dish.price} ₽
                    </Text>

                    <Text fontSize="xs" color="gray.400">
                      Состав на 1 порцию:{' '}
                      {dish.ingredients
                        .map((i) => `${i.productName} — ${i.amountPerPortion}`)
                        .join('; ')}
                    </Text>

                    {!isAvailable && missingIngredients.length > 0 && (
                      <Text fontSize="xs" color="#fda4af" mt={2}>
                        Причина стоп-листа: не хватает {missingIngredients.join(', ')}
                      </Text>
                    )}
                  </Box>

                  <Button
                    size="sm"
                    className={isAvailable ? 'action-primary-btn' : undefined}
                    disabled={!isAvailable}
                    onClick={() => handleAddToCart(dish.id)}
                  >
                    {isAvailable ? '+ В заказ' : 'Недоступно'}
                  </Button>
                </Flex>
              </Box>
            ))}
          </VStack>
        </Box>

        {/* Правая колонка: Оформление заказа и журнал списаний */}
        <VStack gridColumn={{ base: 'span 1', lg: 'span 5' }} gap={6} align="stretch">
          <Box as="form" onSubmit={handleConfirmOrder} className="panel-card">
            <Heading size="md" color="gray.100" mb={4}>
              Оформление заказа гостя
            </Heading>

            <Box mb={4}>
              <Text fontSize="xs" color="gray.400" mb={1}>
                Стол / номер заказа
              </Text>
              <input
                type="text"
                className="dark-input"
                style={{ width: '100%' }}
                value={tableNumber}
                onChange={(e) => setTableNumber(e.target.value)}
              />
            </Box>

            <VStack gap={2} align="stretch" mb={4}>
              <Text fontSize="xs" color="gray.400">
                Позиции в заказе ({cart.length}):
              </Text>
              {cart.length === 0 ? (
                <Text fontSize="sm" color="gray.500">
                  Выберите доступные блюда из меню слева.
                </Text>
              ) : (
                cart.map((item) => (
                  <Flex
                    key={item.dishId}
                    justify="space-between"
                    align="center"
                    p={3}
                    borderRadius="10px"
                    bg="#0e1627"
                    borderWidth="1px"
                    borderColor="#1f2937"
                  >
                    <Box>
                      <Text fontSize="sm" fontWeight="600" color="gray.100">
                        {item.dishName}
                      </Text>
                      <Text fontSize="xs" color="gray.400">
                        {item.portions} порц. × {item.pricePerPortion} ₽ ={' '}
                        {item.portions * item.pricePerPortion} ₽
                      </Text>
                    </Box>
                    <Button
                      type="button"
                      size="xs"
                      variant="ghost"
                      color="red.300"
                      onClick={() => handleRemoveFromCart(item.dishId)}
                    >
                      Убрать
                    </Button>
                  </Flex>
                ))
              )}
            </VStack>

            <Flex justify="space-between" align="center" mb={4}>
              <Text fontSize="sm" color="gray.300">
                Итого по заказу:
              </Text>
              <Text fontSize="lg" fontWeight="700" color="#6ee7b7">
                {totalOrderSum} ₽
              </Text>
            </Flex>

            {feedback && (
              <Text
                fontSize="sm"
                color={feedback.ok ? '#6ee7b7' : '#fda4af'}
                mb={3}
              >
                {feedback.text}
              </Text>
            )}

            <Button type="submit" className="action-primary-btn" width="100%" disabled={submitting}>
              {submitting ? 'Оформление...' : 'Подтвердить заказ и списать продукты'}
            </Button>
          </Box>

          <Box className="panel-card">
            <Heading size="md" color="gray.100" mb={3}>
              Журнал заказов и FEFO-списаний
            </Heading>

            {orders.length === 0 ? (
              <Text fontSize="sm" color="gray.500">
                Пока нет оформленных заказов. Оформите первый заказ выше, чтобы увидеть списание по партиям.
              </Text>
            ) : (
              <VStack gap={3} align="stretch">
                {orders.map((ord) => (
                  <Box
                    key={ord.id}
                    p={3}
                    borderRadius="10px"
                    bg="#0b111e"
                    borderWidth="1px"
                    borderColor="#1f2937"
                  >
                    <Flex justify="space-between" mb={1}>
                      <Text fontSize="sm" fontWeight="600" color="gray.100">
                        {ord.orderNumber} • {ord.tableNumber}
                      </Text>
                      <Text fontSize="xs" color="#6ee7b7">
                        {ord.totalAmount} ₽ ({ord.createdAt})
                      </Text>
                    </Flex>
                    <Text fontSize="xs" color="gray.400" mb={ord.writeOffs.length > 0 ? 2 : 0}>
                      Блюда: {ord.items.map((i) => `${i.dishName} ×${i.portions}`).join(', ')}
                    </Text>
                    {ord.writeOffs.length > 0 && (
                      <Box pl={2} borderLeftWidth="2px" borderColor="#10b981">
                        <Text fontSize="11px" color="gray.400" mb={1}>
                          Списано со склада:
                        </Text>
                        {ord.writeOffs.map((w, idx) => (
                          <Text key={`${w.batchId}-${idx}`} fontSize="11px" color="gray.300">
                            • {w.productName}: −{w.quantityDeducted} (партия {w.deliveryNumber}, годен до {w.expiresAt})
                          </Text>
                        ))}
                      </Box>
                    )}
                  </Box>
                ))}
              </VStack>
            )}
          </Box>
        </VStack>
      </SimpleGrid>
    </VStack>
  );
}