import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env.js';
import { errorHandler, notFoundHandler } from './middlewares/errorHandler.js';
import { apiRateLimiter } from './middlewares/rateLimiters.js';
import { requestContextMiddleware } from './middlewares/requestContext.js';
import { createApiV1Router } from './routes/index.js';

export function createApp({ authLimiter } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  app.use(helmet());
  app.use(
    cors({
      origin(origin, callback) {
        if (!origin || env.corsOrigins.includes(origin)) {
          return callback(null, true);
        }
        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(requestContextMiddleware);
  app.use(express.json({ limit: '100kb' }));
  app.use(cookieParser());
  app.use('/api/v1', apiRateLimiter);

  app.use('/api/v1', createApiV1Router({ authLimiter }));

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
