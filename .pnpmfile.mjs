// TypeScript 7 only ships the compiler, without the JavaScript API that the
// packages peer-depending on TypeScript use (typescript-eslint, through the
// oxlint JS plugins): they get TypeScript 6 instead of the project's version.
export const hooks = {
  /**
   * @param {{
   *   dependencies?: Record<string, string>;
   *   peerDependencies?: Record<string, string>;
   * }} pkg
   */
  readPackage(pkg) {
    if (pkg.peerDependencies?.typescript !== undefined) {
      delete pkg.peerDependencies.typescript;
      pkg.dependencies = { ...pkg.dependencies, typescript: '6.0.3' };
    }
    return pkg;
  },
};
