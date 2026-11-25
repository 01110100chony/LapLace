import { lstatSync, realpathSync } from "node:fs";
import { isAbsolute, relative, resolve, sep } from "node:path";

/**
 * Resolves `relPath` strictly inside `baseDir`, rejecting any lexical traversal,
 * symlink/junction on any existing intermediate path segment or the leaf itself
 * (including dangling symlinks), and canonical realpath escape.
 */
export function resolveContainmentPath(
  baseDir: string,
  relPath: string,
  errorFactory: () => Error,
): string {
  if (
    !relPath ||
    isAbsolute(relPath) ||
    relPath.includes("\0") ||
    relPath.includes(":")
  ) {
    throw errorFactory();
  }
  const normalizedRel = relPath === "." ? "" : relPath;
  const resolvedBase = resolve(baseDir);
  const target =
    normalizedRel === "" ? resolvedBase : resolve(resolvedBase, normalizedRel);
  const diff = relative(resolvedBase, target);
  if (diff.startsWith("..") || isAbsolute(diff)) {
    throw errorFactory();
  }

  let canonicalBase: string;
  try {
    const baseStat = lstatSync(resolvedBase);
    if (baseStat.isSymbolicLink()) throw errorFactory();
    canonicalBase = realpathSync.native(resolvedBase);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") {
      return target;
    }
    throw errorFactory();
  }

  const segments = diff ? diff.split(sep).filter(Boolean) : [];
  let walk = resolvedBase;
  for (const segment of segments) {
    if (segment === "." || segment === "..") throw errorFactory();
    walk = resolve(walk, segment);
    try {
      const st = lstatSync(walk);
      if (st.isSymbolicLink()) {
        throw errorFactory();
      }
      if (st.isDirectory()) {
        const realWalk = realpathSync.native(walk);
        const walkDiff = relative(canonicalBase, realWalk);
        if (walkDiff.startsWith("..") || isAbsolute(walkDiff)) {
          throw errorFactory();
        }
      }
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") {
        break;
      }
      throw errorFactory();
    }
  }
  return target;
}
