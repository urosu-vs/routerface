// Vsi klici na RouterFace API na enem mestu.
// VITE_API_URL nastaviš, kadar frontend in backend tečeta na različnih naslovih (npr. Netlify + Render).
const BASE = (import.meta.env.VITE_API_URL || '') + '/api/v1';

let token = null;
try { token = localStorage.getItem('rf_token'); } catch (e) {}

export function setToken(t) {
  token = t;
  try { t ? localStorage.setItem('rf_token', t) : localStorage.removeItem('rf_token'); } catch (e) {}
}
export const hasToken = () => !!token;

export class ApiError extends Error {
  constructor(message, status) { super(message); this.status = status; }
}

async function request(method, path, body) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method,
      headers: {
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: 'Bearer ' + token } : {})
      },
      body: body ? JSON.stringify(body) : undefined
    });
  } catch (e) {
    throw new ApiError('Strežnik RouterFace ni dosegljiv. Ali backend teče?', 0);
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    let msg = data.detail;
    if (Array.isArray(msg)) msg = msg.map(d => (d.msg || '').replace(/^Value error, /, '')).join(' ');
    throw new ApiError(msg || 'Prišlo je do napake.', res.status);
  }
  return data;
}

export const api = {
  register: (name, email, password) => request('POST', '/auth/register', { name, email, password }),
  login: (email, password) => request('POST', '/auth/login', { email, password }),
  me: () => request('GET', '/auth/me'),
  stats: () => request('GET', '/stats'),
  devices: () => request('GET', '/devices'),
  device: id => request('GET', `/devices/${id}`),
  addDevice: body => request('POST', '/devices', body),
  gateway: () => request('GET', '/network/gateway'),
  removeDevice: id => request('DELETE', `/devices/${id}`),
  reboot: id => request('POST', `/devices/${id}/reboot`),
  refresh: id => request('POST', `/devices/${id}/refresh`),
  block: (id, cid) => request('POST', `/devices/${id}/clients/${cid}/block`),
  unblock: (id, cid) => request('DELETE', `/devices/${id}/clients/${cid}/block`),
  addRule: (id, rule) => request('POST', `/devices/${id}/ports`, rule),
  toggleRule: (id, rid, enabled) => request('PATCH', `/devices/${id}/ports/${rid}`, { enabled }),
  deleteRule: (id, rid) => request('DELETE', `/devices/${id}/ports/${rid}`),
  editDevice: (id, changes) => request('PATCH', `/devices/${id}`, changes),
  renameClient: (id, cid, name) => request('PATCH', `/devices/${id}/clients/${cid}`, { name }),
  events: (deviceId, limit = 50) => request('GET', `/events?limit=${limit}` + (deviceId ? `&device_id=${deviceId}` : ''))
};
