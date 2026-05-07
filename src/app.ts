import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { limiter } from './middlewares/rateLimit';
import { requestLogger } from './middlewares/requestLogger';
import { errorHandler } from './middlewares/errorHandler';
import healthRoute from './routes/health.route';
import documentRoute from './routes/document.route';
import searchRoute from './routes/search.route';
import tenantRoute from './routes/tenant.route';
import filesRoute from './routes/files.route';
import { ApiError } from './utils/ApiError';
import { StatusCodes } from 'http-status-codes';

const app = express();

// Security Middlewares
app.use(helmet());
app.use(cors());

// Global rate limiting
app.use(limiter);

// Parse JSON payload
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Request logging
app.use(requestLogger);

// API Routes
app.use('/health', healthRoute);
app.use('/tenants', tenantRoute);
app.use('/documents', documentRoute);
app.use('/search', searchRoute);
app.use('/files', filesRoute);

// Handle unknown routes
app.use((req, res, next) => {
  next(new ApiError(StatusCodes.NOT_FOUND, 'Not found'));
});

// Centralized error handling
app.use(errorHandler);

export default app;
