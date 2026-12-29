import React, { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { applyTheme, getInitialTheme, type ThemeMode } from './lib/theme';
import { AdminPage } from './pages/AdminPage';
import { OrderConfirmedPage } from './pages/OrderConfirmedPage';
import { PrivacyPage } from './pages/PrivacyPage';
import { ShopPage } from './pages/ShopPage';
import { StaffLoginPage } from './pages/StaffLoginPage';
import { StorefrontPage } from './pages/StorefrontPage';
import { TermsPage } from './pages/TermsPage';

export const App: React.FC = () => {
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const toggleTheme = () => setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));

  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route
            path="/"
            element={<StorefrontPage theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route
            path="/order-confirmed"
            element={<OrderConfirmedPage theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route
            path="/privacy"
            element={<PrivacyPage theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route
            path="/terms"
            element={<TermsPage theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route
            path="/shop/login"
            element={<StaffLoginPage area="shop" theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route
            path="/shop"
            element={<ShopPage theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route
            path="/admin/login"
            element={<StaffLoginPage area="admin" theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route
            path="/admin"
            element={<AdminPage theme={theme} onToggleTheme={toggleTheme} />}
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  );
};

export default App;
