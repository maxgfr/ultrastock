// Vendored text assets, inlined into the bundle as strings: tsup's
// `loader: { ".txt": "text" }`, and the matching plugin in vitest.config.ts.
declare module "*.txt" {
  const text: string;
  export default text;
}
