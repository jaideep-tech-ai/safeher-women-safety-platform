const TOKEN_KEY = 'safeher_auth_token';

export function getStoredToken() {
  return localStorage.getItem(TOKEN_KEY);
}

export function setStoredToken(token) {
  if (token) {
    localStorage.setItem(TOKEN_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_KEY);
  }
}

export async function apiRequest(path, { method = 'GET', body = null, token = getStoredToken() } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  const response = await fetch(`/api${path}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined
  });

  const text = await response.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = text;
  }

  if (!response.ok) {
    const message = data?.error || `Request failed with status ${response.status}`;
    const err = new Error(message);
    err.status = response.status;
    err.data = data;
    throw err;
  }
  return data;
}

export function subscribeToEvents(token, handlers) {
  if (!token) return () => {};
  const source = new EventSource(`/api/events/stream?token=${encodeURIComponent(token)}`);

  const bind = (eventName, fn) => {
    if (!fn) return;
    source.addEventListener(eventName, (ev) => {
      try {
        fn(JSON.parse(ev.data));
      } catch {
        // ignore malformed frames
      }
    });
  };

  bind('connected', handlers.onConnected);
  bind('sos_created', handlers.onSosCreated);
  bind('alert_updated', handlers.onAlertUpdated);
  bind('volunteer_updated', handlers.onVolunteerUpdated);

  source.onerror = () => {
    handlers.onError?.();
  };

  return () => {
    source.close();
  };
}

export async function downloadReport(format = 'csv') {
  const token = getStoredToken();
  const res = await fetch(`/api/admin/reports/export?format=${encodeURIComponent(format)}`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  if (!res.ok) throw new Error('Failed to export report');
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `safeher-incident-report.${format}`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
