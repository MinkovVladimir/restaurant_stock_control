import { useMemo } from 'react';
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
import { Link } from 'react-router-dom';
import { useInventory } from '../context/InventoryContext';

function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split('-').map(Number);
  if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
    return new Date(parts[0], parts[1] - 1, parts[2]);
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function getDaysLeft(expiresAt: string): number {
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const exp = parseLocalDate(expiresAt);
  return Math.round((exp.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export function HotOffersPage() {
  const { batches, menuAvailability } = useInventory();

  const urgentIngredients = useMemo(() => {
    const map = new Map<
      string,
      { productName: string; minDaysLeft: number; nearestExpiresAt: string; qty: number }
    >();

    for (const batch of batches) {
      if (batch.quantity <= 0) continue;
      const daysLeft = getDaysLeft(batch.expiresAt);
      if (daysLeft < 0 || daysLeft > 4) continue;

      const current = map.get(batch.productId);
      if (!current) {
        map.set(batch.productId, {
          productName: batch.productName,
          minDaysLeft: daysLeft,
          nearestExpiresAt: batch.expiresAt,
          qty: batch.quantity,
        });
      } else {
        current.qty = Number((current.qty + batch.quantity).toFixed(3));
        if (daysLeft < current.minDaysLeft) {
          current.minDaysLeft = daysLeft;
          current.nearestExpiresAt = batch.expiresAt;
        }
      }
    }

    return map;
  }, [batches]);

  const hotDishes = useMemo(() => {
    return menuAvailability
      .filter((entry) => entry.isAvailable)
      .map((entry) => {
        const matched = entry.dish.ingredients
          .map((ing) => {
            const info = urgentIngredients.get(ing.productId);
            if (!info) return null;
            return {
              productName: info.productName,
              daysLeft: info.minDaysLeft,
              expiresAt: info.nearestExpiresAt,
            };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null)
          .sort((a, b) => a.daysLeft - b.daysLeft);

        return {
          ...entry,
          matchedIngredients: matched,
          priorityDaysLeft: matched.length > 0 ? matched[0].daysLeft : null,
        };
      })
      .filter((item) => item.matchedIngredients.length > 0)
      .sort((a, b) => (a.priorityDaysLeft ?? 99) - (b.priorityDaysLeft ?? 99));
  }, [menuAvailability, urgentIngredients]);

  return (
    <VStack gap={6} align="stretch">
      <Box className="panel-card">
        <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
          <Box>
            <Heading size="lg" color="gray.50" mb={1}>
              Горячие предложения для зала
            </Heading>
            <Text fontSize="sm" color="gray.400">
              Блюда, которые доступны к заказу прямо сейчас и помогают вовремя реализовать ингредиенты с ближайшим сроком годности.
            </Text>
          </Box>
          <Badge bg="rgba(6, 78, 59, 0.35)" color="#6ee7b7">
            Активных предложений: {hotDishes.length}
          </Badge>
        </Flex>
      </Box>

      {hotDishes.length === 0 ? (
        <Box className="panel-card">
          <Text fontSize="sm" color="gray.400" mb={3}>
            Сейчас нет доступных блюд с ингредиентами со сроком годности до 4 дней. Примите новую поставку или проверьте раздел «Заказы и стоп-лист».
          </Text>
          <Button asChild size="sm" variant="outline" className="action-secondary-btn">
            <Link to="/orders">Перейти к заказам</Link>
          </Button>
        </Box>
      ) : (
        <SimpleGrid columns={{ base: 1, md: 2 }} gap={5}>
          {hotDishes.map(({ dish, maxPortions, matchedIngredients, priorityDaysLeft }) => {
            const isCritical = (priorityDaysLeft ?? 99) <= 2;
            return (
              <Box key={dish.id} className="panel-card">
                <Flex justify="space-between" align="start" gap={3} mb={2}>
                  <Box>
                    <Text fontSize="xs" color="gray.400">
                      {dish.category} • {dish.price} ₽
                    </Text>
                    <Heading size="md" color="gray.100">
                      {dish.name}
                    </Heading>
                  </Box>
                  <Badge
                    bg={
                      isCritical
                        ? 'rgba(190, 18, 60, 0.25)'
                        : 'rgba(180, 83, 9, 0.25)'
                    }
                    color={isCritical ? '#fda4af' : '#fcd34d'}
                  >
                    {priorityDaysLeft === 0
                      ? 'Срок сегодня'
                      : `Срок через ${priorityDaysLeft} дн.`}
                  </Badge>
                </Flex>

                <Text fontSize="sm" color="gray.300" mb={3}>
                  Доступно к приготовлению: <strong style={{ color: '#6ee7b7' }}>{maxPortions} порц.</strong>
                </Text>

                <VStack gap={1.5} align="stretch" mb={4}>
                  {matchedIngredients.map((m, idx) => (
                    <Text key={`${m.productName}-${idx}`} fontSize="xs" color="gray.400">
                      • {m.productName} — годен до {m.expiresAt} ({m.daysLeft} дн.)
                    </Text>
                  ))}
                </VStack>

                <Box
                  p={3}
                  borderRadius="10px"
                  bg="#0b111e"
                  borderWidth="1px"
                  borderColor="#1f2937"
                  mb={4}
                >
                  <Text fontSize="xs" color="gray.300">
                    Подсказка официанту: предложите гостю «{dish.name}» как спецпредложение дня — ингредиенты свежие и готовы к подаче в приоритете.
                  </Text>
                </Box>

                <HStack justify="space-between">
                  <Button asChild size="sm" className="action-primary-btn">
                    <Link to="/orders">Оформить заказ</Link>
                  </Button>
                  <Button asChild size="sm" variant="plain" className="link-emerald-btn">
                    <Link to="/monitoring">Все партии →</Link>
                  </Button>
                </HStack>
              </Box>
            );
          })}
        </SimpleGrid>
      )}
    </VStack>
  );
}