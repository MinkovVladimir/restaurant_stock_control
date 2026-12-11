import { useMemo } from 'react';
import {
  Box,
  Heading,
  Text,
  VStack,
  HStack,
  SimpleGrid,
  Badge,
  Flex,
} from '@chakra-ui/react';
import { useInventory } from '../context/InventoryContext';
import { restaurantMenu } from '../data/mockMenu';

export function AnalyticsPage() {
  const { batches, stockSummary, menuAvailability, orders } = useInventory();

  const totalRevenue = useMemo(
    () => orders.reduce((sum, ord) => sum + ord.totalAmount, 0),
    [orders]
  );

  const totalWriteOffsCount = useMemo(
    () => orders.reduce((sum, ord) => sum + ord.writeOffs.length, 0),
    [orders]
  );

  const activeBatchesCount = useMemo(
    () => batches.filter((b) => b.quantity > 0).length,
    [batches]
  );

  const stopListCount = useMemo(
    () => menuAvailability.filter((m) => !m.isAvailable).length,
    [menuAvailability]
  );

  const dishStats = useMemo(() => {
    const map = new Map<
      string,
      { dishId: string; dishName: string; portionsSold: number; revenue: number }
    >();

    for (const dish of restaurantMenu) {
      map.set(dish.id, {
        dishId: dish.id,
        dishName: dish.name,
        portionsSold: 0,
        revenue: 0,
      });
    }

    for (const ord of orders) {
      for (const item of ord.items) {
        const cur = map.get(item.dishId);
        if (cur) {
          cur.portionsSold += item.portions;
          cur.revenue += item.portions * item.pricePerPortion;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.portionsSold - a.portionsSold);
  }, [orders]);

  const productWriteOffStats = useMemo(() => {
    const map = new Map<
      string,
      { productName: string; totalDeducted: number; operations: number }
    >();

    for (const ord of orders) {
      for (const w of ord.writeOffs) {
        const prev = map.get(w.productName);
        if (!prev) {
          map.set(w.productName, {
            productName: w.productName,
            totalDeducted: Number(w.quantityDeducted.toFixed(3)),
            operations: 1,
          });
        } else {
          prev.totalDeducted = Number((prev.totalDeducted + w.quantityDeducted).toFixed(3));
          prev.operations += 1;
        }
      }
    }

    return Array.from(map.values()).sort((a, b) => b.totalDeducted - a.totalDeducted);
  }, [orders]);

  return (
    <VStack gap={6} align="stretch">
      <Box className="restaurant-hero">
        <Flex justify="space-between" align="start" wrap="wrap" gap={4}>
          <Box>
            <HStack gap={2} mb={2} wrap="wrap">
              <Badge
                bg="rgba(234, 179, 8, 0.16)"
                color="#fef08a"
                borderWidth="1px"
                borderColor="rgba(234, 179, 8, 0.35)"
              >
                АНАЛИТИКА СМЕНЫ
              </Badge>
              <Badge bg="rgba(6, 78, 59, 0.4)" color="#6ee7b7">
                СКЛАД И ПРОДАЖИ
              </Badge>
            </HStack>
            <Heading size="xl" color="gray.50" mb={1} fontFamily="Georgia, 'Times New Roman', serif">
              Аналитика кухни и продаж
            </Heading>
            <Text fontSize="sm" color="gray.300" maxW="760px">
              Показатели смены по заказам, выручке, списаниям ингредиентов по партиям и актуальному состоянию склада.
            </Text>
          </Box>
        </Flex>

        <SimpleGrid columns={{ base: 2, md: 4 }} gap={3} mt={5}>
          <Box className="kpi-tile">
            <Text fontSize="xs" color="gray.300" mb={1}>
              Выручка за смену
            </Text>
            <Heading size="lg" color="#6ee7b7">
              {totalRevenue} ₽
            </Heading>
          </Box>

          <Box className="kpi-tile">
            <Text fontSize="xs" color="gray.300" mb={1}>
              Оформлено заказов
            </Text>
            <Heading size="lg" color="gray.100">
              {orders.length}
            </Heading>
          </Box>

          <Box className="kpi-tile">
            <Text fontSize="xs" color="gray.300" mb={1}>
              Списаний по партиям
            </Text>
            <Heading size="lg" color="#fef08a">
              {totalWriteOffsCount}
            </Heading>
          </Box>

          <Box className="kpi-tile">
            <Text fontSize="xs" color="gray.300" mb={1}>
              Активных партий / Стоп-лист
            </Text>
            <Heading size="lg" color={stopListCount > 0 ? '#fda4af' : '#6ee7b7'}>
              {activeBatchesCount} / {stopListCount}
            </Heading>
          </Box>
        </SimpleGrid>
      </Box>

      <SimpleGrid columns={{ base: 1, lg: 2 }} gap={6} alignItems="start">
        <Box className="panel-card">
          <Heading size="md" color="gray.100" mb={4}>
            Продажи блюд за смену
          </Heading>
          <Box className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Блюдо</th>
                  <th>Порций</th>
                  <th>Выручка</th>
                </tr>
              </thead>
              <tbody>
                {dishStats.map((d) => (
                  <tr key={d.dishId}>
                    <td>
                      <Text fontWeight="600" color="gray.100">
                        {d.dishName}
                      </Text>
                    </td>
                    <td>{d.portionsSold}</td>
                    <td>
                      <Text fontWeight="600" color="#6ee7b7">
                        {d.revenue} ₽
                      </Text>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Box>
        </Box>

        <Box className="panel-card">
          <Heading size="md" color="gray.100" mb={4}>
            Списано ингредиентов со склада
          </Heading>
          <Box className="data-table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Продукт</th>
                  <th>Списано</th>
                  <th>Операций</th>
                </tr>
              </thead>
              <tbody>
                {productWriteOffStats.length === 0 ? (
                  <tr>
                    <td colSpan={3}>
                      <Text fontSize="sm" color="gray.400">
                        Списаний пока не было.
                      </Text>
                    </td>
                  </tr>
                ) : (
                  productWriteOffStats.map((p) => (
                    <tr key={p.productName}>
                      <td>
                        <Text fontWeight="600" color="gray.100">
                          {p.productName}
                        </Text>
                      </td>
                      <td>
                        <Text fontWeight="600" color="#fef08a">
                          {p.totalDeducted}
                        </Text>
                      </td>
                      <td>{p.operations}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </Box>
        </Box>
      </SimpleGrid>

      <Box className="panel-card">
        <Heading size="md" color="gray.100" mb={4}>
          Сводный остаток на складе
        </Heading>
        <Box className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Продукт</th>
                <th>Доступный остаток</th>
                <th>Партий</th>
                <th>Ближайший срок годности</th>
              </tr>
            </thead>
            <tbody>
              {stockSummary.map((row) => (
                <tr key={row.productId}>
                  <td>{row.productName}</td>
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
    </VStack>
  );
}