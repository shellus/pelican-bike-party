export function sendJson(response, status, value) {
  if (response.writableEnded || response.destroyed) return;
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  response.end(JSON.stringify(value));
}

export function requestPath(request) {
  const pathname = new URL(request.url, 'http://localhost').pathname;
  // Reject invalid URI escapes before passing a request to the static handler.
  decodeURIComponent(pathname);
  return pathname;
}

export function createHttpHandler({ health, world, webHandler, onError }) {
  return async (request, response) => {
    let pathname;
    try { pathname = requestPath(request); }
    catch { sendJson(response, 400, { error: 'INVALID_URL' }); return; }
    if (pathname === '/api/health' || pathname === '/api/world') {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        response.setHeader('Allow', 'GET, HEAD');
        sendJson(response, 405, { error: 'METHOD_NOT_ALLOWED' });
        return;
      }
      sendJson(response, 200, pathname === '/api/health' ? health() : world());
      return;
    }
    if (pathname.startsWith('/api/')) {
      sendJson(response, 404, { error: 'NOT_FOUND' });
      return;
    }
    try {
      if (webHandler) await webHandler(request, response);
      else sendJson(response, 404, { error: 'NOT_FOUND' });
    } catch (error) {
      onError(error);
      if (response.headersSent) response.destroy();
      else sendJson(response, 500, { error: 'INTERNAL_ERROR' });
    }
  };
}
