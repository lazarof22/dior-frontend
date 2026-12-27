import axiosClient from './axiosClient';

/**
 * POST /api/auth/operator-login   (Readme §3.1 / §4)
 * Body: { username, password }
 * Respuesta del backend: { token, tokenType, expiresIn, operator } — `operator` puede ser un objeto
 * ({ name, username }) o solo el nombre. También se aceptan accessToken / access_token y `user`.
 */
export async function operatorLogin({ username, password }) {
  const { data } = await axiosClient.post('/api/auth/operator-login', { user: username, password });
  const body = data?.data ?? data ?? {};

  const token = body.token ?? body.accessToken ?? body.access_token;
  if (!token) throw new Error('La respuesta del servidor no incluye un token de acceso.');

  const raw = body.operator ?? body.user ?? {};
  const operator = typeof raw === 'string' ? { name: raw } : raw;
  return {
    token,
    operator: {
      name: operator.name ?? operator.nombre ?? username,
      username: operator.username ?? username,
    },
  };
}

/**
 * POST /api/auth/logout: el servidor deja de aceptar `token`.
 * Se pasa a mano porque la sesión ya se borró del navegador.
 */
export async function operatorLogout(token) {
  await axiosClient.post('/api/auth/logout', null, { headers: { Authorization: `Bearer ${token}` } });
}
