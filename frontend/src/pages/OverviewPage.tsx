import { Box, Heading, Text, SimpleGrid, Button, HStack, VStack, Badge } from '@chakra-ui/react';
import { Link } from 'react-router-dom';

const modules = [
  {
    title: 'Поставки и складские остатки',
    desc: 'Приёмка поставок на кухню и склад, регистрация партий с разными сроками годности и текущие остатки.',
    to: '/deliveries',
  },
  {
    title: 'Заказы и стоп-лист',
    desc: 'Приём заказов гостей, проверка ингредиентов для блюд, списание со склада и авто-стоп-лист.',
    to: '/orders',
  },
  {
    title: 'Мониторинг сроков годности',
    desc: 'Контроль каждой партии продуктов, сигналы об истечении срока годности и подсказки по закупкам.',
    to: '/monitoring',
  },
  {
    title: 'Горячие предложения',
    desc: 'Рекомендации блюд для зала и официантов, чтобы быстрее пустить в дело скоропортящиеся продукты.',
    to: '/hot-offers',
  },
  {
    title: 'Аналитика и генератор событий',
    desc: 'Учёт списаний, дефицитные ингредиенты, прогноз стоп-листа и эмуляция поставок и заказов.',
    to: '/analytics',
  },
];

export function OverviewPage() {
  return (
    <VStack gap={6} align="stretch">
      <Box className="hero-card">
        <Badge
          bg="rgba(55, 48, 163, 0.35)"
          color="#a5b4fc"
          borderWidth="1px"
          borderColor="rgba(129, 140, 248, 0.25)"
          mb={3}
        >
          ФЛАГМАН • Автоматизация ресторана
        </Badge>
        <Heading size="xl" color="gray.50" mb={3}>
          Мониторинг остатков, сроков годности и стоп-листов
        </Heading>
        <Text color="gray.400" maxW="840px" mb={6} lineHeight="tall">
          Единое рабочее место для ресторана: отслеживаем партии продуктов с разными сроками годности,
          не даём принимать заказы на блюда без нужных ингредиентов, снижаем списания и подсказываем,
          какие блюда выгодно продвигать в первую очередь.
        </Text>
        <HStack gap={3} wrap="wrap">
          <Button asChild className="action-primary-btn">
            <Link to="/deliveries">Принять поставку</Link>
          </Button>
          <Button asChild variant="outline" className="action-secondary-btn">
            <Link to="/orders">Заказы и стоп-лист</Link>
          </Button>
        </HStack>
      </Box>

      <SimpleGrid columns={{ base: 1, md: 2, lg: 3 }} gap={4}>
        {modules.map((mod) => (
          <Box key={mod.to} className="module-card">
            <Heading size="sm" color="gray.100" mb={2}>
              {mod.title}
            </Heading>
            <Text fontSize="sm" color="gray.400" mb={4}>
              {mod.desc}
            </Text>
            <Button asChild size="sm" variant="plain" className="link-emerald-btn">
              <Link to={mod.to}>Открыть раздел →</Link>
            </Button>
          </Box>
        ))}
      </SimpleGrid>
    </VStack>
  );
}