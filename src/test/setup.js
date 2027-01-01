// Node 25+ defines its own localStorage, which hides the one from jsdom and is
// undefined without a storage file. Tests must use the browser one.
if (globalThis.jsdom) {
  for (const name of ['localStorage', 'sessionStorage']) {
    Object.defineProperty(globalThis, name, { configurable: true, writable: true, value: globalThis.jsdom.window[name] });
  }
}
