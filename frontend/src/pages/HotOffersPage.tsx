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

export function HotOffersPage() {
  const { hotOffers } = useInventory();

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
            Активных предложений: {hotOffers.length}
          </Badge>
        </Flex>
      </Box>

      {hotOffers.length === 0 ? (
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
          {hotOffers.map((offer) => {
            const isCritical = offer.priority_level === 'high';
            const minHours =
              offer.expiring_ingredients.length > 0
                ? Math.min(...offer.expiring_ingredients.map((i) => i.remaining_hours))
                : null;
            return (
              <Box key={offer.dish_id} className="panel-card">
                <Flex justify="space-between" align="start" gap={3} mb={2}>
                  <Box>
                    <Text fontSize="xs" color="gray.400">
                      Приоритет: {offer.priority_score} • {offer.price} ₽
                    </Text>
                    <Heading size="md" color="gray.100">
                      {offer.dish_name}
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
                    {minHours !== null
                      ? `Срок через ${Math.max(1, Math.round(minHours))} ч`
                      : offer.priority_level}
                  </Badge>
                </Flex>

                <Text fontSize="sm" color="gray.300" mb={3}>
                  Доступно к приготовлению:{' '}
                  <strong style={{ color: '#6ee7b7' }}>{offer.max_portions} порц.</strong>
                </Text>

                <VStack gap={1.5} align="stretch" mb={4}>
                  {offer.expiring_ingredients.map((m) => (
                    <Text key={`${m.batch_id}-${m.product_id}`} fontSize="xs" color="gray.400">
                      • {m.product_name} (партия {m.supply_number}, остаток{' '}
                      {m.batch_remaining_quantity} {m.unit}) — осталось{' '}
                      {Math.max(0, Math.round(m.remaining_hours))} ч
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
                    {offer.reasons[0] ||
                      `Подсказка официанту: предложите гостю «${offer.dish_name}» как спецпредложение дня.`}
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
