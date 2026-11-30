import { defineConfig } from "tsup";

export default defineConfig({
  entry: {
    index: "src/index.ts",
    remark: "src/remark.ts",
    rehype: "src/rehype.ts",
    react: "src/react.ts",
  },
  format: ["esm", "cjs"],
  dts: true,
  target: "es2022",
  platform: "neutral",
  external: ["react"],
  clean: true,
});
