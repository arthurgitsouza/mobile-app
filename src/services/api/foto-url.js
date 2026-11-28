export function fonteDaFoto(uri, token, apiUrl) {
  if (!uri) return null;
  const privada = uri.startsWith('/api/v1/rdos/');
  let absoluta = uri;
  if (privada && apiUrl && uri.startsWith('/')) {
    const origem = apiUrl.replace(/\/api\/v1\/?$/, '').replace(/\/$/, '');
    absoluta = `${origem}${uri}`;
  }
  return {
    uri: absoluta,
    ...(privada && token ? { headers: { Authorization: `Bearer ${token}` } } : {}),
  };
}
