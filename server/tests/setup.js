// The suite hits the auth limiter from a single IP, so the cap is raised here.
// tests/rate-limit.test.js sets its own low cap.
process.env.AUTH_RATE_LIMIT_MAX ??= '1000';
process.env.AI_PROVIDER ??= 'stub'; // keep tests on the deterministic provider even if server/.env has a live one
process.env.NODE_ENV ??= 'test';
process.env.JWT_SECRET ??= 'test-secret-that-is-long-enough-for-zod-32';
process.env.MONGODB_URI ??= 'mongodb://127.0.0.1:27017/stm_test';
process.env.MONGODB_URI_TEST ??= 'mongodb://127.0.0.1:27017/stm_test';
