import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './auth/AuthContext';
import { ProtectedRoute } from './auth/ProtectedRoute';
import { Navbar } from './components/Navbar';

// Auth Pages
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';

// Customer Pages
import { NewOrderPage } from './pages/customer/NewOrderPage';
import { CustomerOrdersPage } from './pages/customer/CustomerOrdersPage';
import { CustomerOrderDetailPage } from './pages/customer/CustomerOrderDetailPage';

// Agent Pages
import { AgentDashboardPage } from './pages/agent/AgentDashboardPage';
import { AgentOrderDetailPage } from './pages/agent/AgentOrderDetailPage';

// Admin Pages
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminOrdersPage } from './pages/admin/AdminOrdersPage';
import { AdminNewOrderPage } from './pages/admin/AdminNewOrderPage';
import { AdminZonesPage } from './pages/admin/AdminZonesPage';
import { AdminRateCardsPage } from './pages/admin/AdminRateCardsPage';
import { AdminCODRulesPage } from './pages/admin/AdminCODRulesPage';
import { AdminAgentsPage } from './pages/admin/AdminAgentsPage';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [pathname]);
  return null;
};

const RootRedirect: React.FC = () => {
  const { user, isAuthenticated, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-900 text-white">
        <div className="w-8 h-8 border-2 border-indigo-500 border-t-transparent rounded-full animate-spin" />
      </div>
    );
  }

  if (!isAuthenticated || !user) return <Navigate to="/login" replace />;

  if (user.role === 'ADMIN') return <Navigate to="/admin/dashboard" replace />;
  if (user.role === 'AGENT') return <Navigate to="/agent/dashboard" replace />;
  return <Navigate to="/customer/orders" replace />;
};

export const App: React.FC = () => {
  return (
    <AuthProvider>
      <BrowserRouter>
        <ScrollToTop />
        <div className="app-container">
          <Navbar />
          <main className="main-content">
            <Routes>
              <Route path="/" element={<RootRedirect />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              <Route path="/customer/new-order" element={<ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}><NewOrderPage /></ProtectedRoute>} />
              <Route path="/customer/orders" element={<ProtectedRoute allowedRoles={['CUSTOMER', 'ADMIN']}><CustomerOrdersPage /></ProtectedRoute>} />
              <Route path="/customer/orders/:id" element={<ProtectedRoute allowedRoles={['CUSTOMER', 'AGENT', 'ADMIN']}><CustomerOrderDetailPage /></ProtectedRoute>} />

              <Route path="/agent/dashboard" element={<ProtectedRoute allowedRoles={['AGENT', 'ADMIN']}><AgentDashboardPage /></ProtectedRoute>} />
              <Route path="/agent/orders/:id" element={<ProtectedRoute allowedRoles={['AGENT', 'ADMIN']}><AgentOrderDetailPage /></ProtectedRoute>} />

              <Route path="/admin/dashboard" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminDashboardPage /></ProtectedRoute>} />
              <Route path="/admin/orders" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminOrdersPage /></ProtectedRoute>} />
              <Route path="/admin/orders/new" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminNewOrderPage /></ProtectedRoute>} />
              <Route path="/admin/zones" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminZonesPage /></ProtectedRoute>} />
              <Route path="/admin/rate-cards" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminRateCardsPage /></ProtectedRoute>} />
              <Route path="/admin/cod-rules" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminCODRulesPage /></ProtectedRoute>} />
              <Route path="/admin/agents" element={<ProtectedRoute allowedRoles={['ADMIN']}><AdminAgentsPage /></ProtectedRoute>} />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </main>
        </div>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;