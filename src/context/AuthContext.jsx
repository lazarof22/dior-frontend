import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { operatorLogin } from '@/api/auth.api';
import { abandonAttempt, clearDraft } from '@/utils/fightDraft';
import { REGION_LIST } from '@/utils/regions';
import { clearSession, readSession, saveSession, UNAUTHORIZED_EVENT } from '@/utils/session';

const AuthContext = createContext(null);

/** Sesión del operador (acceso único, Readme §3.1). El token vive en localStorage. */
export function AuthProvider({ children }) {
  const [session, setSession] = useState(() => readSession());

  // axiosClient avisa cuando el backend responde 401 (token vencido)
  useEffect(() => {
    const onUnauthorized = () => setSession(null);
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, []);

  const login = useCallback(async (credentials) => {
    const next = await operatorLogin(credentials);
    saveSession(next);
    setSession(next);
    return next;
  }, []);

  const logout = useCallback(() => {
    // Salir a propósito descarta la pelea a medio cargar; si la sesión solo vence, se conserva para retomarla
    REGION_LIST.forEach(({ code }) => clearDraft(code));
    abandonAttempt();
    clearSession();
    setSession(null);
  }, []);

  const value = useMemo(
    () => ({
      operator: session?.operator ?? null,
      isAuthenticated: Boolean(session?.token),
      login,
      logout,
    }),
    [session, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth debe usarse dentro de <AuthProvider>.');
  return ctx;
}
