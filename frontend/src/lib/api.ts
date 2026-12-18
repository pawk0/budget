import { client } from '@/api/client.gen';
import { endSession, getAccessToken } from '@/lib/session';

/**
 * Point the generated API client at the session: each request that needs it carries the access token,
 * and a 401 to such a request ends the session (it was ended on the server, e.g. by a password
 * change), after which `onSignedOut` runs. Returns a function that undoes the latter, for tests.
 */
export function configureApiClient(onSignedOut: () => void): () => void {
  client.setConfig({ auth: () => getAccessToken() });
  const interceptor = client.interceptors.response.use((response, request) => {
    if (response.status === 401 && request.headers.has('Authorization')) {
      endSession();
      onSignedOut();
    }
    return response;
  });
  return () => {
    client.interceptors.response.eject(interceptor);
  };
}

/** A message to show for an error the API client threw: the API's own `detail` where it has one. */
export function errorMessage(error: unknown): string {
  if (typeof error === 'object' && error !== null && 'detail' in error) {
    const { detail } = error;
    if (typeof detail === 'string') {
      return detail;
    }
    // A 422: request validation failed, one entry per problem.
    if (Array.isArray(detail)) {
      const messages = detail.flatMap((item: unknown) =>
        typeof item === 'object' && item !== null && 'msg' in item && typeof item.msg === 'string'
          ? [item.msg]
          : [],
      );
      if (messages.length > 0) {
        return messages.join('. ');
      }
    }
  }
  return 'Something went wrong. Try again.';
}
