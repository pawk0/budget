import '@testing-library/jest-dom/vitest';

import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, beforeEach, expect, type MockInstance, vi } from 'vitest';

import { client } from '@/api/client.gen';
import { endSession } from '@/lib/session';
import { server } from '@/test/server';

// Outside a browser, fetch needs absolute URLs: resolve the API's paths against jsdom's location.
client.setConfig({ baseUrl: window.location.origin });

// The router restores the scroll position on navigation, which jsdom does not implement.
window.scrollTo = () => undefined;

// Radix's checkboxes and radio buttons watch their size, which jsdom does not lay out or observe.
window.ResizeObserver = class {
  observe(): void {
    // Nothing is laid out, so no size ever changes.
  }
  unobserve(): void {
    // As above.
  }
  disconnect(): void {
    // As above.
  }
};

let consoleProblems: MockInstance[] = [];

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' });
});

beforeEach(() => {
  // As in the backend's tests, a warning fails the test that caused it: React reports problems,
  // such as an update outside act() or a missing key, on the console.
  consoleProblems = [vi.spyOn(console, 'error'), vi.spyOn(console, 'warn')];
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  endSession();
  for (const spy of consoleProblems) {
    expect(spy.mock.calls).toEqual([]);
  }
  vi.restoreAllMocks();
});

afterAll(() => {
  server.close();
});
