import axiosClient from './axiosClient';

/**
 * POST /api/auth/operator-login   (Readme §3.1 / §4)
 * Body: { username, password }
 * Respuesta esperada: { token, operator?: { name, username } }
 * (también se aceptan accessToken / access_token y `user` en lugar de `operator`)
 */
export async function operatorLogin({ username, password }) {
  const { data } = await axiosClient.post('/api/auth/operator-login', { user: username, password });
  const body = data?.data ?? data ?? {};

  const token = body.token ?? body.accessToken ?? body.access_token;
  if (!token) throw new Error('La respuesta del servidor no incluye un token de acceso.');

  const operator = body.operator ?? body.user ?? {};
  return {
    token,
    operator: {
      name: operator.name ?? operator.nombre ?? username,
      username: operator.username ?? username,
    },
  };
}
