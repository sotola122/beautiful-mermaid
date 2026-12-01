import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    "swimlane/index": "src/swimlane/index.ts",
  },
  format: ["esm"],
  // Declarations come from `tsc -p tsconfig.build.json` (see the build
  // script): tsup's dts step needs the TypeScript compiler API, which
  // TypeScript 7 no longer ships.
  dts: false,
  splitting: false,
  sourcemap: true,
  clean: true,
  target: "es2022",
  outDir: "dist",
  external: ["elkjs", "entities"],
});
