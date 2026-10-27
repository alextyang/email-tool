const originalFetch = globalThis.fetch;
globalThis.fetch = (input, init) => {
  const url = new URL(String(input));
  if (url.hostname === '127.0.0.1' || url.hostname === 'localhost') return originalFetch(input, init);
  if (!process.env.EMAIL_TEST_PROVIDER) throw Error('Missing fixture provider');
  return originalFetch(process.env.EMAIL_TEST_PROVIDER + url.pathname + url.search, {
    ...init, headers: { 'content-type': 'application/json' }, cache: 'no-store', next: undefined,
  });
};
