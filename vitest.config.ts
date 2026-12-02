import { readFileSync } from "node:fs";
import { configDefaults, defineConfig } from "vitest/config";

export default defineConfig({
  // The bundle inlines vendored `.txt` assets as strings (tsup `loader: { ".txt": "text" }`); the suite reads them the same way.
  plugins: [
    {
      name: "text-loader",
      enforce: "pre",
      load(id) {
        const file = id.split("?")[0]!;
        return file.endsWith(".txt") ? `export default ${JSON.stringify(readFileSync(file, "utf8"))};` : null;
      },
    },
  ],
  test: {
    exclude: [...configDefaults.exclude, "tests/fixtures/**", "evals/**"],
    // Pins ULTRASTOCK_HOME and the cache to throwaway directories: the suite
    // must never read or write a user's profile, ledger or runs.
    setupFiles: ["tests/setup.ts"],
    // Several tests run a whole analyze or scrypt (N=2^16) and sit near the
    // 5 s default on a loaded runner: a slow machine is not a failure.
    testTimeout: 20_000,
    coverage: {
      provider: "v8",
      include: ["src/**"],
      // The vendored webindex bundle is a pinned artifact with its own suite,
      // verified by sha256 — not this repository's code.
      exclude: ["src/vendor/**"],
      reporter: ["text-summary", "text"],
      // A ratchet a couple of points under the measured baseline (statements
      // ~80%, branches ~63%, functions ~83%, lines ~85% with the whole data
      // layer in): raise it when real coverage climbs, never lower it to make a
      // red run pass.
      thresholds: { statements: 78, branches: 61, functions: 81, lines: 82 },
    },
  },
});
