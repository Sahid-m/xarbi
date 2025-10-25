import { defineConfig } from "tsup";

export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm"], // ✅ Only ESM, supports top-level await
  target: "es2022", // ✅ matches tsconfig target
  dts: true, // ✅ generate .d.ts files
  clean: true, // clear dist before build
  splitting: false, // single output file
  sourcemap: true, // optional, helps debugging
  minify: false, // optional
});
