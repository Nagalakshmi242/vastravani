import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const rootDir = process.cwd();

function findTsFile(basePath) {
  for (const candidate of [
    `${basePath}.ts`,
    `${basePath}.tsx`,
    path.join(basePath, "index.ts"),
    path.join(basePath, "index.tsx"),
    basePath,
  ]) {
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "next/server") {
      return nextResolve("next/server.js", context);
    }
    if (specifier === "next/navigation") {
      return nextResolve("next/navigation.js", context);
    }
    if (specifier === "next/headers") {
      return nextResolve("next/headers.js", context);
    }
    if (specifier === "next/cache") {
      return nextResolve("next/cache.js", context);
    }
    if (specifier.startsWith("@/")) {
      const target = findTsFile(path.join(rootDir, specifier.slice(2)));
      if (target) {
        return nextResolve(pathToFileURL(target).href, context);
      }
    }
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !path.extname(specifier) &&
      !context.parentURL?.includes("node_modules")
    ) {
      const parentDir = context.parentURL ? path.dirname(fileURLToPath(context.parentURL)) : rootDir;
      const target = findTsFile(path.resolve(parentDir, specifier));
      if (target) {
        return nextResolve(pathToFileURL(target).href, context);
      }
    }
    return nextResolve(specifier, context);
  },
});
