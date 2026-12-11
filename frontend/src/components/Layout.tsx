import React from 'react';
import { Box, Flex, HStack, Text, Container } from '@chakra-ui/react';
import { NavLink } from 'react-router-dom';

const navItems = [
  { to: '/', label: 'Обзор смены' },
  { to: '/deliveries', label: 'Поставки и склад' },
  { to: '/orders', label: 'Зал и стоп-лист' },
  { to: '/monitoring', label: 'Сроки годности' },
  { to: '/hot-offers', label: 'Меню дня' },
  { to: '/analytics', label: 'Аналитика' },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <Box minH="100vh" display="flex" flexDirection="column">
      <Box
        as="header"
        bg="rgba(11, 17, 30, 0.92)"
        backdropFilter="blur(10px)"
        borderBottomWidth="1px"
        borderColor="#1f2937"
        position="sticky"
        top={0}
        zIndex={20}
      >
        <Container maxW="1280px" py={3}>
          <Flex justify="space-between" align="center" wrap="wrap" gap={4}>
            <HStack gap={3}>
              <Flex
                w="36px"
                h="36px"
                borderRadius="10px"
                bg="rgba(16, 185, 129, 0.14)"
                borderWidth="1px"
                borderColor="rgba(16, 185, 129, 0.35)"
                align="center"
                justify="center"
                color="#6ee7b7"
                fontWeight="700"
                fontSize="16px"
              >
                Ф
              </Flex>
              <Box>
                <HStack gap={2}>
                  <Text fontWeight="700" fontSize="md" color="gray.50" letterSpacing="0.03em">
                    ФЛАГМАН
                  </Text>
                  <Text
                    fontSize="11px"
                    px={2}
                    py={0.5}
                    borderRadius="6px"
                    bg="rgba(55, 48, 163, 0.35)"
                    color="#a5b4fc"
                    fontWeight="600"
                  >
                    KITCHEN &amp; STOCK
                  </Text>
                </HStack>
                <Text fontSize="xs" color="gray.400">
                  Учёт кухни, склада и стоп-листов ресторана
                </Text>
              </Box>
            </HStack>

            <HStack gap={1.5} wrap="wrap">
              {navItems.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.to === '/'}
                  style={({ isActive }) => ({
                    padding: '7px 13px',
                    borderRadius: '10px',
                    fontSize: '13px',
                    fontWeight: isActive ? 600 : 500,
                    color: isActive ? '#6ee7b7' : '#9ca3af',
                    backgroundColor: isActive ? 'rgba(16, 185, 129, 0.14)' : 'transparent',
                    border: isActive
                      ? '1px solid rgba(16, 185, 129, 0.3)'
                      : '1px solid transparent',
                    transition: 'all 0.2s ease',
                  })}
                >
                  {item.label}
                </NavLink>
              ))}
            </HStack>

            <Box className="shift-pill" display={{ base: 'none', xl: 'inline-flex' }}>
              <span className="live-dot" />
              <span>Кухня открыта • FEFO активен</span>
            </Box>
          </Flex>
        </Container>
      </Box>

      <Container as="main" maxW="1280px" py={7} flex="1">
        {children}
      </Container>
    </Box>
  );
}