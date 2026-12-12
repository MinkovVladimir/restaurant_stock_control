import { useState } from 'react';
import { Box, Heading, Text, SimpleGrid, Button, HStack, VStack, Badge, Flex } from '@chakra-ui/react';
import { Link } from 'react-router-dom';
import { useInventory } from '../context/InventoryContext';

const stations = [
  {
    course: 'ХОЛОДНЫЙ И ГОРЯЧИЙ ЦЕХ • СКЛАД',
    title: 'Поставки и складские остатки',
    desc: 'Приёмка продуктов от поставщиков, учёт партий по срокам годности и актуальный остаток на кухне.',
    to: '/deliveries',
    action: 'Открыть приёмку',
  },
  {
    course: 'ЗАЛ И ОТДАЧА БЛЮД',
    title: 'Заказы гостей и стоп-лист',
    desc: 'Проверка наличия ингредиентов по техкартам, списание по FEFO и автоматический стоп-лист.',
    to: '/orders',
    action: 'Перейти к заказам',
  },
  {
    course: 'КОНТРОЛЬ КАЧЕСТВА',
    title: 'Мониторинг сроков годности',
    desc: 'Наглядный контроль свежести партий в холодильниках, чтобы ни один продукт не пропал зря.',
    to: '/monitoring',
    action: 'Проверить свежесть',
  },
  {
    course: 'СПЕЦПРЕДЛОЖЕНИЕ ДНЯ',
    title: 'Горячие предложения',
    desc: 'Блюда из свежих партий с ближайшим сроком — подсказки официантам для приоритетной подачи.',
    to: '/hot-offers',
    action: 'Смотреть предложения',
  },
  {
    course: 'УПРАВЛЕНИЕ РЕСТОРАНОМ',
    title: 'Аналитика и генератор событий',
    desc: 'Отчёты по списаниям, статистика смены и симуляция потока заказов и поставок.',
    to: '/analytics',
    action: 'Открыть аналитику',
  },
];

export function OverviewPage() {
  const { batches, menuAvailability, orders, loading, error, seedDemo } = useInventory();
  const [seedMessage, setSeedMessage] = useState<string | null>(null);
  const [seeding, setSeeding] = useState(false);

  const activeBatchesCount = batches.filter((b) => b.quantity > 0).length;
  const availableDishesCount = menuAvailability.filter((m) => m.isAvailable).length;
  const stopListCount = menuAvailability.filter((m) => !m.isAvailable).length;

  const handleSeedDemo = async () => {
    setSeeding(true);
    const res = await seedDemo();
    setSeeding(false);
    setSeedMessage(res.message);
  };

  return (
    <VStack gap={6} align="stretch">
      <Box className="restaurant-hero">
        <Flex justify="space-between" align="start" wrap="wrap" gap={4}>
          <Box>
            <HStack gap={2} mb={3} wrap="wrap">
              <Badge
                bg="rgba(234, 179, 8, 0.16)"
                color="#fef08a"
                borderWidth="1px"
                borderColor="rgba(234, 179, 8, 0.35)"
              >
                РЕСТОРАН «ФЛАГМАН»
              </Badge>
              <Badge bg="rgba(6, 78, 59, 0.4)" color="#6ee7b7">
                СВЕЖЕСТЬ И FEFO
              </Badge>
            </HStack>

            <Heading size="xl" color="gray.50" mb={2} fontFamily="Georgia, 'Times New Roman', serif">
              Кухня, кладовая и зал под контролем
            </Heading>
            <Text color="gray.300" maxW="760px" lineHeight="tall">
              Единое пространство для работы ресторана: отслеживаем партии продуктов, следим за актуальным меню,
              вовремя ставим блюда в стоп-лист и помогаем залу красиво подавать блюда дня.
            </Text>
          </Box>

          <HStack gap={3} wrap="wrap">
            {!loading && !error && menuAvailability.length === 0 && batches.length === 0 && (
              <Button
                className="action-secondary-btn"
                variant="outline"
                onClick={handleSeedDemo}
                disabled={seeding}
              >
                {seeding ? 'Загрузка...' : 'Загрузить демо-данные'}
              </Button>
            )}
            <Button asChild className="action-primary-btn">
              <Link to="/orders">Принять заказ</Link>
            </Button>
            <Button asChild variant="outline" className="action-secondary-btn">
              <Link to="/deliveries">Принять поставку</Link>
            </Button>
          </HStack>
        </Flex>

        {error && (
          <Text fontSize="sm" color="#fda4af" mt={4}>
            Ошибка подключения к серверу: {error}
          </Text>
        )}
        {seedMessage && (
          <Text fontSize="sm" color="#6ee7b7" mt={4}>
            {seedMessage}
          </Text>
        )}

        <SimpleGrid columns={{ base: 2, md: 4 }} gap={3} mt={6}>
          <Box className="kpi-tile">
            <Text fontSize="xs" color="gray.300" mb={1}>
              Блюд доступно к подаче
            </Text>
            <Heading size="lg" color="#6ee7b7">
              {availableDishesCount} из {menuAvailability.length}
            </Heading>
          </Box>

          <Box className="kpi-tile">
            <Text fontSize="xs" color="gray.300" mb={1}>
              В стоп-листе
            </Text>
            <Heading size="lg" color={stopListCount > 0 ? '#fda4af' : 'gray.100'}>
              {stopListCount}
            </Heading>
          </Box>

          <Box className="kpi-tile">
            <Text fontSize="xs" color="gray.300" mb={1}>
              Партий на складе
            </Text>
            <Heading size="lg" color="#fef08a">
              {activeBatchesCount}
            </Heading>
          </Box>

          <Box className="kpi-tile">
            <Text fontSize="xs" color="gray.300" mb={1}>
              Заказов за смену
            </Text>
            <Heading size="lg" color="gray.100">
              {orders.length}
            </Heading>
          </Box>
        </SimpleGrid>
      </Box>

      <Box className="menu-divider">Разделы работы ресторана</Box>

      <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} gap={5}>
        {stations.map((st) => (
          <Box key={st.to} className="menu-card">
            <Text
              fontSize="11px"
              fontWeight="700"
              color="#fde047"
              letterSpacing="0.1em"
              mb={2}
            >
              {st.course}
            </Text>
            <Heading size="md" color="gray.100" mb={2} fontFamily="Georgia, 'Times New Roman', serif">
              {st.title}
            </Heading>
            <Text fontSize="sm" color="gray.300" mb={4} lineHeight="tall">
              {st.desc}
            </Text>
            <Button asChild size="sm" variant="plain" className="link-emerald-btn">
              <Link to={st.to}>{st.action} →</Link>
            </Button>
          </Box>
        ))}
      </SimpleGrid>
    </VStack>
  );
}