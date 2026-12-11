import { useMemo, useState } from 'react';
import {
  Box,
  Heading,
  Text,
  VStack,
  HStack,
  SimpleGrid,
  Badge,
  Flex,
  Button,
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

type FreshnessFilter = 'all' | 'urgent' | 'warning' | 'ok' | 'expired';

export function MonitoringPage() {
  const { batches } = useInventory();
  const [filter, setFilter] = useState<FreshnessFilter>('all');
  const [query, setQuery] = useState('');

  const activeBatches = useMemo(
    () => batches.filter((b) => b.quantity > 0),
    [batches]
  );

  const enrichedBatches = useMemo(() => {
    return activeBatches.map((batch) => {
      const daysLeft = getDaysLeft(batch.expiresAt);
      let status: 'expired' | 'urgent' | 'warning' | 'ok' = 'ok';
      let statusLabel = 'В норме';
      let recommendation = 'Стандартный учёт по FEFO';

      if (daysLeft <= 0) {
        status = 'expired';
        statusLabel = 'Истёк';
        recommendation = 'Снять с кухни и оформить списание';
      } else if (daysLeft <= 2) {
        status = 'urgent';
        statusLabel = 'Критично';
        recommendation = 'Пустить в горячее предложение сегодня';
      } else if (daysLeft <= 5) {
        status = 'warning';
        statusLabel = 'Скоро истекает';
        recommendation = 'Рекомендовать официантам в первую очередь';
      }

      return {
        ...batch,
        daysLeft,
        status,
        statusLabel,
        recommendation,
      };
    });
  }, [activeBatches]);

  const counts = useMemo(() => {
    return {
      expired: enrichedBatches.filter((b) => b.status === 'expired').length,
      urgent: enrichedBatches.filter((b) => b.status === 'urgent').length,
      warning: enrichedBatches.filter((b) => b.status === 'warning').length,
      ok: enrichedBatches.filter((b) => b.status === 'ok').length,
    };
  }, [enrichedBatches]);

  const filteredBatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return enrichedBatches.filter((b) => {
      const matchesFilter = filter === 'all' || b.status === filter;
      const matchesQuery =
        !q ||
        b.productName.toLowerCase().includes(q) ||
        b.productId.toLowerCase().includes(q) ||
        b.deliveryNumber.toLowerCase().includes(q);
      return matchesFilter && matchesQuery;
    });
  }, [enrichedBatches, filter, query]);

  return (
    <VStack gap={6} align="stretch">
      <Box className="panel-card">
        <Flex justify="space-between" align="center" wrap="wrap" gap={3}>
          <Box>
            <Heading size="lg" color="gray.50" mb={1}>
              Мониторинг сроков годности
            </Heading>
            <Text fontSize="sm" color="gray.400">
              Контроль свежести каждой активной партии на складе и кухне с подсказками по действиям.
            </Text>
          </Box>
          <Button asChild size="sm" className="action-primary-btn">
            <Link to="/hot-offers">Перейти к горячим предложениям →</Link>
          </Button>
        </Flex>
      </Box>

      <SimpleGrid columns={{ base: 2, lg: 4 }} gap={4}>
        <Box className="panel-card">
          <Text fontSize="xs" color="gray.400" mb={1}>
            Критично (≤ 2 дней)
          </Text>
          <Heading size="lg" color="#fda4af">
            {counts.urgent}
          </Heading>
          <Text fontSize="xs" color="gray.500" mt={1}>
            Требуют приоритетного использования
          </Text>
        </Box>

        <Box className="panel-card">
          <Text fontSize="xs" color="gray.400" mb={1}>
            Скоро истекает (3–5 дней)
          </Text>
          <Heading size="lg" color="#fcd34d">
            {counts.warning}
          </Heading>
          <Text fontSize="xs" color="gray.500" mt={1}>
            Подходят для рекомендаций зала
          </Text>
        </Box>

        <Box className="panel-card">
          <Text fontSize="xs" color="gray.400" mb={1}>
            В норме (&gt; 5 дней)
          </Text>
          <Heading size="lg" color="#6ee7b7">
            {counts.ok}
          </Heading>
          <Text fontSize="xs" color="gray.500" mt={1}>
            Запас свежести в пределах нормы
          </Text>
        </Box>

        <Box className="panel-card">
          <Text fontSize="xs" color="gray.400" mb={1}>
            Просрочено
          </Text>
          <Heading size="lg" color="gray.300">
            {counts.expired}
          </Heading>
          <Text fontSize="xs" color="gray.500" mt={1}>
            К списанию с остатков
          </Text>
        </Box>
      </SimpleGrid>

      <Box className="panel-card">
        <Flex justify="space-between" align="center" wrap="wrap" gap={3} mb={4}>
          <HStack gap={2} wrap="wrap">
            <Button
              size="xs"
              variant={filter === 'all' ? 'solid' : 'outline'}
              className={filter === 'all' ? 'action-primary-btn' : 'action-secondary-btn'}
              onClick={() => setFilter('all')}
            >
              Все ({enrichedBatches.length})
            </Button>
            <Button
              size="xs"
              variant={filter === 'urgent' ? 'solid' : 'outline'}
              className={filter === 'urgent' ? 'action-primary-btn' : 'action-secondary-btn'}
              onClick={() => setFilter('urgent')}
            >
              Критично ({counts.urgent})
            </Button>
            <Button
              size="xs"
              variant={filter === 'warning' ? 'solid' : 'outline'}
              className={filter === 'warning' ? 'action-primary-btn' : 'action-secondary-btn'}
              onClick={() => setFilter('warning')}
            >
              Скоро истекает ({counts.warning})
            </Button>
            <Button
              size="xs"
              variant={filter === 'ok' ? 'solid' : 'outline'}
              className={filter === 'ok' ? 'action-primary-btn' : 'action-secondary-btn'}
              onClick={() => setFilter('ok')}
            >
              В норме ({counts.ok})
            </Button>
            <Button
              size="xs"
              variant={filter === 'expired' ? 'solid' : 'outline'}
              className={filter === 'expired' ? 'action-primary-btn' : 'action-secondary-btn'}
              onClick={() => setFilter('expired')}
            >
              Истёк ({counts.expired})
            </Button>
          </HStack>

          <Box minW={{ base: '100%', sm: '260px' }}>
            <input
              type="text"
              placeholder="Поиск по продукту или поставке..."
              className="dark-input"
              style={{ width: '100%' }}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </Box>
        </Flex>

        <Box className="data-table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Продукт</th>
                <th>Поставка</th>
                <th>Остаток</th>
                <th>Годен до</th>
                <th>Статус</th>
                <th>Рекомендация</th>
              </tr>
            </thead>
            <tbody>
              {filteredBatches.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    <Text fontSize="sm" color="gray.400">
                      Нет партий, подходящих под выбранный фильтр.
                    </Text>
                  </td>
                </tr>
              ) : (
                filteredBatches.map((b) => (
                  <tr key={b.batchId}>
                    <td>
                      <Text fontWeight="600" color="gray.100">
                        {b.productName}
                      </Text>
                      <Text fontSize="xs" color="gray.500">
                        {b.productId}
                      </Text>
                    </td>
                    <td>
                      <Text fontSize="xs" color="gray.300">
                        {b.deliveryNumber}
                      </Text>
                      <Text fontSize="11px" color="gray.500">
                        от {b.receivedAt}
                      </Text>
                    </td>
                    <td>
                      <Text fontWeight="600" color="gray.100">
                        {b.quantity}
                      </Text>
                    </td>
                    <td>{b.expiresAt}</td>
                    <td>
                      <Badge
                        bg={
                          b.status === 'expired' || b.status === 'urgent'
                            ? 'rgba(190, 18, 60, 0.25)'
                            : b.status === 'warning'
                              ? 'rgba(180, 83, 9, 0.25)'
                              : 'rgba(6, 78, 59, 0.35)'
                        }
                        color={
                          b.status === 'expired' || b.status === 'urgent'
                            ? '#fda4af'
                            : b.status === 'warning'
                              ? '#fcd34d'
                              : '#6ee7b7'
                        }
                      >
                        {b.daysLeft <= 0
                          ? `Истёк (${b.daysLeft} дн.)`
                          : `${b.statusLabel} • ${b.daysLeft} дн.`}
                      </Badge>
                    </td>
                    <td>
                      <Text fontSize="xs" color="gray.300">
                        {b.recommendation}
                      </Text>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </Box>
      </Box>
    </VStack>
  );
}