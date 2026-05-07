import rateLimit from 'express-rate-limit';

/**
 * Global rate limiter — applies to all routes.
 */
export const limiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 100, // Limit each IP to 100 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: 'Too many requests from this IP, please try again after 15 minutes',
});

/**
 * Per-tenant rate limiter — applies to tenant-scoped API routes.
 * Uses X-Tenant-ID header as the key to rate limit per tenant.
 */
export const tenantLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 60, // 60 requests per minute per tenant
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (req) => {
    // Use tenant ID as the primary key, avoiding IPv6 validation issue
    return (req.headers['x-tenant-id'] as string) || 'unknown-tenant';
  },
  message: 'Too many requests for this tenant, please try again later',
  validate: false, // Disable validation since we use a custom header-based key
});