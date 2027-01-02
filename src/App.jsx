import { useState } from 'react';
import { createBrowserRouter, createRoutesFromElements, Navigate, Route, RouterProvider, useParams } from 'react-router-dom';
import CssBaseline from '@mui/material/CssBaseline';
import { ThemeProvider } from '@mui/material/styles';
import AppLayout from '@/components/layout/AppLayout';
import ProtectedRoute from '@/components/layout/ProtectedRoute';
import { AuthProvider } from '@/context/AuthContext';
import BettorPage from '@/pages/BettorPage';
import BettorsPage from '@/pages/BettorsPage';
import DashboardPage from '@/pages/DashboardPage';
import EditRoundPage from '@/pages/EditRoundPage';
import MessagesPage from '@/pages/MessagesPage';
import OperatorLoginPage from '@/pages/OperatorLoginPage';
import WhatsappPage from '@/pages/WhatsappPage';
import diorTheme from '@/theme/diorTheme';

/** /rondas/:id/editar — con `key` para que cada ronda arranque con su propio estado. */
function EditRoundRoute() {
  const { id } = useParams();
  return <EditRoundPage key={id} id={id} />;
}

/** /apostadores/:id — con `key`, por el mismo motivo. */
function BettorRoute() {
  const { id } = useParams();
  return <BettorPage key={id} id={id} />;
}

const routes = createRoutesFromElements(
  <>
    <Route path="/login" element={<OperatorLoginPage />} />

    <Route element={<ProtectedRoute />}>
      <Route element={<AppLayout />}>
        <Route index element={<DashboardPage />} />
        <Route path="rondas/:id/editar" element={<EditRoundRoute />} />
        <Route path="apostadores" element={<BettorsPage />} />
        <Route path="apostadores/:id" element={<BettorRoute />} />
        <Route path="mensajes" element={<MessagesPage />} />
        <Route path="whatsapp" element={<WhatsappPage />} />
      </Route>
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </>,
);

export default function App() {
  // Con «data router»: una pantalla puede preguntar antes de que se salga de ella (useBlocker)
  const [router] = useState(() => createBrowserRouter(routes));

  return (
    <ThemeProvider theme={diorTheme}>
      <CssBaseline />
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
    </ThemeProvider>
  );
}
