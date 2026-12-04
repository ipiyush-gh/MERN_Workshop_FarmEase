import { formatNowIST } from './istTime.js';

export function sendSuccess(res, statusCode, data, extraMeta = {}) {
  const requestId = res.locals.requestId || 'req-unknown';
  return res.status(statusCode).json({
    success: true,
    data,
    meta: {
      requestId,
      refreshedAt: formatNowIST(),
      ...extraMeta,
    },
  });
}
