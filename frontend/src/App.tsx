import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { Layout } from './components/Layout';
import { OverviewPage } from './pages/OverviewPage';
import { DeliveriesPage } from './pages/DeliveriesPage';

function StubPage({ title }: { title: string }) {
  return (
    <div className="hero-card">
      <h2>{title}</h2>
      <p>Раздел будет собран на следующем шаге.</p>
    </div>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <Layout>
        <Routes>
          <Route path="/" element={<OverviewPage />} />
          <Route path="/deliveries" element={<DeliveriesPage />} />
          <Route path="/orders" element={<StubPage title="Заказы и стоп-лист" />} />
          <Route path="/monitoring" element={<StubPage title="Мониторинг сроков годности" />} />
          <Route path="/hot-offers" element={<StubPage title="Горячие предложения" />} />
          <Route path="/analytics" element={<StubPage title="Аналитика и события" />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </Layout>
    </BrowserRouter>
  );
}

export default App;