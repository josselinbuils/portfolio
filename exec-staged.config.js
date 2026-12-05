const config = [
  {
    commands: ['oxlint', 'eslint'],
    regex: /\.(js|tsx?)$/,
  },
  {
    commands: ['eslint'],
    regex: /\.css$/,
  },
  {
    commands: ['prettier --write', 'git add'],
    regex: /\.(css|js|json|md|tsx?|ya?ml)$/,
  },
];

// exec-staged loads its config with require(): this export name makes
// require(esm) return the array itself instead of the module namespace.
export { config as 'module.exports' };
