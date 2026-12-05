# portfolio

My portfolio :)

[Visit](https://josselinbuils.dev)

![Preview](https://raw.githubusercontent.com/josselinbuils/portfolio/master/preview.jpg)

## Development

Requirements: Node.js 26 (see `.nvmrc`) and pnpm (version pinned in `package.json`'s `packageManager`).

```sh
nvm use
npm install --global pnpm@12  # Node 26 does not ship corepack
pnpm install
```

The server reads a `config.json` file at the repository root (validated against
`src/platform/api/config.schema.json`):

```json
{
  "jamendo": { "clientId": "…" },
  "reddit": {
    "clientId": "…",
    "clientSecret": "…",
    "password": "…",
    "username": "…"
  }
}
```

The Reddit credentials are those of a "script" app (password grant).

| Command         | Description                                            |
| --------------- | ------------------------------------------------------ |
| `pnpm dev`      | Start the development server with Vite HMR             |
| `pnpm build`    | Build the client into `dist`                           |
| `pnpm start`    | Start the production server (requires `pnpm build`)    |
| `pnpm lint`     | Run oxlint, ESLint and the TypeScript compiler         |
| `pnpm lint:fix` | Fix what the linters can fix automatically             |
| `pnpm test`     | Run the Vitest tests once (`pnpm test:watch` to watch) |
| `pnpm analyse`  | Build and open a bundle size report                    |

The server listens on port 3000 by default; set `PORT` to change it.

### Docker

```sh
docker build -t portfolio .
docker run -p 3000:3000 -v "$PWD/config.json:/portfolio/config.json:ro" portfolio
```

The CodeEditor app saves shared files to `/portfolio/persistentState.json`. To keep them
across container restarts, create the file on the host (`echo '{}' > persistentState.json`)
and bind-mount it too (`-v "$PWD/persistentState.json:/portfolio/persistentState.json"`).

## Contributing

Group and compress DICOM files:

```
export DIRNAME=dirname
COPYFILE_DISABLE=1 tar --exclude='.DS_Store' -cf $DIRNAME.tar $DIRNAME && COPYFILE_DISABLE=1 tar --exclude='.DS_Store' -czf $DIRNAME.tar.gz $DIRNAME
```
