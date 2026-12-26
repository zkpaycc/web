const THIS_MACHINE = ['localhost', '127.0.0.1', '[::1]'];
const realFetch = globalThis.fetch;

/** A unit test has to say what a server answers. One that forgets must not reach the real server. */
globalThis.fetch = async (input, init) => {
  const { hostname } = new URL(input instanceof Request ? input.url : input);
  if (THIS_MACHINE.includes(hostname)) return realFetch(input, init);
  throw new TypeError(`Unit tests have no network, so ${hostname} gives no answer`);
};
