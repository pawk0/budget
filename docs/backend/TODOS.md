High priority — core functionality gaps
- [] The API has no token refresh or logout endpoint. With JWT-based auth, a /api/token/refresh is essential to maintain sessions without forcing re-login, and a logout endpoint is needed to revoke tokens.
- [] There's also no pagination visible on any list endpoint (GET /api/currencies, /api/account-groups, etc.). As data grows, returning everything in one response will become a performance problem. Standard ?page=, limit=, sort=, and order= query params should be added across all list routes.

- Lower priority — quality of life 
- [] A /api/health endpoint is a small addition that makes deployment monitoring and CI/CD pipelines much simpler.