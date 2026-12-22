export function unexpectedApi() {
  return new Proxy(
    {},
    {
      get(_target, key) {
        if (key === 'then') return undefined;
        throw new Error('Unexpected editor access: ' + String(key));
      },
    },
  );
}
