import { setupServer } from 'msw/node';

/** Answers the API's requests in tests; each test adds the handlers it needs with `server.use`. */
export const server = setupServer();
