import { Box, Flex, Heading, HStack, Button, Badge } from '@chakra-ui/react';
import { Link, useLocation } from 'react-router-dom';

const navItems = [
  { path: '/', label: 'Обзор' },
  { path: '/deliveries', label: 'Поставки и остатки' },
  { path: '/orders', label: 'Заказы и стоп-лист' },
  { path: '/monitoring', label: 'Сроки годности' },
  { path: '/hot-offers', label: 'Горячие предложения' },
  { path: '/analytics', label: 'Аналитика и события' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();

  return (
    <Box className="app-shell">
      <Box className="app-topbar" px={6} py={3}>
        <Flex maxW="1280px" mx="auto" align="center" justify="space-between" wrap="wrap" gap={4}>
          <HStack gap={3}>
            <Heading size="md" color="gray.100">
              ФЛАГМАН
            </Heading>
            <Badge bg="rgba(6, 78, 59, 0.4)" color="#6ee7b7" borderWidth="1px" borderColor="rgba(16, 185, 129, 0.25)">
              Учёт и стоп-листы
            </Badge>
          </HStack>

          <HStack gap={2} wrap="wrap">
            {navItems.map((item) => {
              const isActive = pathname === item.path;
              return (
                <Button
                  key={item.path}
                  asChild
                  size="sm"
                  variant="ghost"
                  className={isActive ? 'nav-btn nav-btn--active' : 'nav-btn'}
                  color={isActive ? '#eef2ff' : '#cbd5e1'}
                >
                  <Link to={item.path}>{item.label}</Link>
                </Button>
              );
            })}
          </HStack>
        </Flex>
      </Box>

      <Box as="main" className="app-content">
        {children}
      </Box>
    </Box>
  );
}