import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Toaster } from 'sonner';

import Navbar from './components/layout/Navbar';
import Sidebar from './components/layout/Sidebar';
import Home from './pages/Home';
import Bookings from './pages/Bookings';
import Login from './pages/Login';
import NotFound from './pages/NotFound';
import Profile from './pages/Profile';
import { SettingsProvider } from './context/SettingsContext';
import Settings from './pages/Settings';
import PropertiesDashboard from './pages/PropertiesDashboard';
import PropertyGuard from './components/auth/PropertyGuard';
import Footer from './components/layout/Footer';
import Account from './pages/Account';
import StatementsAutoSync from './features/account/StatementsAutoSync';


// Placeholders temporales para las otras páginas
import Expenses from './pages/Expenses';
import Community from './pages/Community';

const PrivateRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();

  if (loading) return <div className="min-h-screen flex items-center justify-center">Cargando...</div>;

  if (!user) return <Navigate to="/login" replace />;

  return children;
};

import { LanguageProvider } from './context/LanguageContext';
import { NotificationProvider } from './context/NotificationContext';
import { PropertyProvider } from './context/PropertyContext';

/**
 * Todo lo que vive dentro de /property/:propertyId/*.
 * El `key` fuerza un remontaje al cambiar de propiedad: sin él, PropertyGuard
 * (que verifica acceso una sola vez por montaje) no se re-ejecutaría al usar
 * el selector de propiedades y el estado de la propiedad anterior se filtraría.
 */
const PropertyShell = () => {
  const { propertyId } = useParams();

  return (
    <PropertyGuard key={propertyId}>
      <PropertyProvider>
        <SettingsProvider>
          <StatementsAutoSync />
          <Sidebar />
          {/* Desde lg el menú lateral (w-64) ocupa la izquierda: el contenido se corre a su derecha. */}
          <div className="lg:pl-64">
            <Navbar />
            <main className="max-w-6xl mx-auto">
            <Routes>
              <Route path="/" element={<Home />} />
              <Route path="bookings" element={<Bookings />} />
              <Route path="account" element={<Account />} />
              <Route path="expenses" element={<Expenses />} />
              <Route path="community" element={<Community />} />
              {/* Los contactos viven ahora dentro de Comunidad. */}
              <Route path="contacts" element={<Navigate to="../community?tab=contacts" replace />} />
              {/* "Caja de Pagos" (/payments) desactivada por ahora: la página sigue en pages/Payments.tsx. */}
              <Route path="settings" element={
                <PropertyGuard requireAdmin={true}>
                  <Settings />
                </PropertyGuard>
              } />
              {/* Si ponen una ruta loca DENTRO de la propiedad, van al Home de la propiedad */}
              <Route path="*" element={<Navigate to="" replace />} />
            </Routes>
            </main>
          </div>
        </SettingsProvider>
      </PropertyProvider>
    </PropertyGuard>
  );
};

function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <NotificationProvider>
          <BrowserRouter>
            <div className="min-h-screen bg-slate-50 flex flex-col">
              <div className="flex-grow">
                <Routes>
                  {/* 1. Login (Público) */}
                  <Route path="/login" element={<Login />} />

                  {/* 2. Rutas Globales (Protegidas) */}
                  <Route path="/" element={
                    <PrivateRoute>
                      <>
                        <Navbar />
                        <PropertiesDashboard />
                      </>
                    </PrivateRoute>
                  } />

                  <Route path="/profile" element={
                    <PrivateRoute>
                      <>
                        <Navbar />
                        <Profile />
                      </>
                    </PrivateRoute>
                  } />

                  {/* 3. Rutas de Propiedad Específica (Protegidas + Contexto de Configuración) */}
                  <Route path="/property/:propertyId/*" element={
                    <PrivateRoute>
                      <PropertyShell />
                    </PrivateRoute>
                  } />

                  <Route path="*" element={<NotFound />} />

                </Routes>
              </div>
              <Footer />
              <Toaster position="top-center" richColors closeButton />
            </div>
          </BrowserRouter>
        </NotificationProvider>
      </AuthProvider>
    </LanguageProvider>
  );
}

export default App;