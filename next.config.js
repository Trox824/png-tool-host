/**
 * Run `build` or `dev` with `SKIP_ENV_VALIDATION` to skip env validation. This is especially useful
 * for Docker builds.
 */
import "./src/env.js";
import path from "node:path";
import { fileURLToPath } from "node:url";

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

/** @type {import("next").NextConfig} */
const config = {
  output: "standalone",
  // Pin the tracing root to this project so the standalone server.js is emitted
  // flat at .next/standalone/server.js. Without this, Next's workspace-root
  // detection climbs above the project (the repo path contains a trailing
  // space) and nests the output under .next/standalone/Desktop/..., which the
  // Dockerfile's COPY would miss.
  outputFileTracingRoot: projectRoot,
};

export default config;
