// Test-only stand-in for @monaco-editor/loader. Tests override it with vi.mock
// when they need a configured Monaco instance.

export const config = (_options: unknown) => {};
export const init = async () => ({});
export default { config, init };
