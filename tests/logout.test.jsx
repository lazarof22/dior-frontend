import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import axiosClient from '@/api/axiosClient';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { readSession, saveSession } from '@/utils/session';

const session = (token) => ({ token, operator: { name: 'operador', username: 'operador' } });
const originalAdapter = axiosClient.defaults.adapter;
let requests;

/** Un backend que responde `status` y anota lo que recibe. */
function answer(status) {
  axiosClient.defaults.adapter = async (config) => {
    requests.push(config);
    const response = { status, data: { token: 'nuevo', operator: 'operador' }, headers: {}, config };
    if (status < 400) return response;
    throw Object.assign(new Error(`HTTP ${status}`), { isAxiosError: true, config, response });
  };
}

beforeEach(() => {
  requests = [];
  saveSession(session('viejo'));
});
afterEach(() => {
  axiosClient.defaults.adapter = originalAdapter;
  localStorage.clear();
});

const open = () => renderHook(() => useAuth(), { wrapper: AuthProvider }).result;

describe('cerrar sesión', () => {
  it('avisa al servidor con el token de esa sesión y la borra del navegador', async () => {
    answer(204);
    const auth = open();
    act(() => auth.current.logout());

    expect(auth.current.isAuthenticated).toBe(false);
    expect(readSession()).toBeNull();
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(requests[0]).toMatchObject({ method: 'post', url: '/api/auth/logout' });
    expect(requests[0].headers.Authorization).toBe('Bearer viejo');
  });

  it.each([401, 404, 500])('sale igual si el servidor responde %i', async (status) => {
    answer(status);
    const auth = open();
    act(() => auth.current.logout());
    await waitFor(() => expect(requests).toHaveLength(1));
    expect(auth.current.isAuthenticated).toBe(false);
  });
});

describe('una respuesta 401', () => {
  it('de una sesión anterior no cierra la nueva', async () => {
    answer(401);
    const auth = open();
    const refuse = axiosClient.defaults.adapter;
    axiosClient.defaults.adapter = (config) => {
      saveSession(session('nuevo')); // se entró de nuevo mientras la petición estaba en camino
      return refuse(config);
    };
    await act(async () => axiosClient.get('/api/bank/summary').catch(() => null));
    expect(requests[0].headers.Authorization).toBe('Bearer viejo');

    expect(readSession()?.token).toBe('nuevo');
    expect(auth.current.isAuthenticated).toBe(true);
  });

  it('de la sesión abierta la cierra', async () => {
    answer(401);
    const auth = open();
    await act(async () => axiosClient.get('/api/bank/summary').catch(() => null));

    expect(readSession()).toBeNull();
    expect(auth.current.isAuthenticated).toBe(false);
  });
});
