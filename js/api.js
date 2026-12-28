import { apiUrl } from './config.js';

export class ApiError extends Error {
  constructor(code, message) {
    super(message);
    this.code = code;
  }
}

export function invitationToken() {
  const url = new URL(location.href);
  const hasToken = url.searchParams.has('token');
  const token = url.searchParams.get('token');
  const storageKey = 'invitation-token:' + url.pathname;
  try {
    if (hasToken) {
      if (/^[a-f0-9]{64}$/.test(token)) sessionStorage.setItem(storageKey, token);
      else sessionStorage.removeItem(storageKey);
      url.searchParams.delete('token');
      history.replaceState(null, '', url);
      return token;
    }
    return sessionStorage.getItem(storageKey);
  } catch {
    return token;
  }
}

export async function callApi(token, action, fields = {}) {
  if (!apiUrl) throw new ApiError('CONFIG', 'La invitación todavía no está disponible.');
  let result;
  try {
    const response = await fetch(apiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ ...fields, token, action }),
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      signal: AbortSignal.timeout(35000)
    });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    result = await response.json();
  } catch {
    throw new ApiError('NETWORK', 'No pudimos conectarnos. Probá de nuevo.');
  }
  if (!result.ok) throw new ApiError(result.code, result.message);
  return result.data;
}
