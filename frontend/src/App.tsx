import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import { DeliveriesPage } from './pages/DeliveriesPage';
import { OrdersPage } from './pages/OrdersPage';
import { MonitoringPage } from './pages/MonitoringPage';
import { HotOffersPage } from './pages/HotOffersPage';
import { AnalyticsPage } from './pages/AnalyticsPage';
import { InventoryProvider } from './context/InventoryContext';

export function App() {
  return (
    <InventoryProvider>
      <BrowserRouter>
        <Layout>
          <Routes>
            <Route path="/" element={<OverviewPage />} />
            <Route path="/deliveries" element={<DeliveriesPage />} />
            <Route path="/orders" element={<OrdersPage />} />
            <Route path="/monitoring" element={<MonitoringPage />} />
            <Route path="/hot-offers" element={<HotOffersPage />} />
            <Route path="/analytics" element={<AnalyticsPage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Layout>
      </BrowserRouter>
    </InventoryProvider>
  );
}

export default App;