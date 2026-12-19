import { randomUUID } from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { log } from '../utils/logger.js';

export function logRequest(req, res, next) {
  const requestId = randomUUID();
  const startedAt = performance.now();
  res.setHeader('X-Request-Id', requestId);

  function writeLog(aborted) {
    const status = aborted && !res.headersSent ? null : res.statusCode;
    const level =
      status >= 500 ? 'error' : aborted || status >= 400 ? 'warn' : 'info';
    const routePath = req.route?.path;
    const route =
      typeof routePath === 'string'
        ? req.baseUrl && routePath === '/'
          ? req.baseUrl
          : `${req.baseUrl || ''}${routePath}`
        : null;

    log(level, aborted ? 'http.request.aborted' : 'http.request.completed', {
      requestId,
      method: req.method,
      route,
      status,
      durationMs: Number((performance.now() - startedAt).toFixed(1)),
    });
  }

  res.once('finish', () => writeLog(false));
  res.once('close', () => {
    if (!res.writableFinished) writeLog(true);
  });

  next();
}
