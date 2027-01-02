# portfolio

[![CI](https://github.com/josselinbuils/portfolio/actions/workflows/ci.yml/badge.svg)](https://github.com/josselinbuils/portfolio/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

My portfolio, built as a small desktop in the browser: windows you can move, resize, minimize and maximize, a
taskbar, and a set of apps written from scratch.

**[josselinbuils.dev](https://josselinbuils.dev)**

![The portfolio desktop with the Terminal, CAD, DICOM and Minitel apps open](preview.webp)

## Apps

| App      | What it does                                                                                     |
| -------- | ------------------------------------------------------------------------------------------------ |
| Terminal | A command line that introduces me, opens the other apps and drives build-manager (builds, logs)  |
| CAD      | A parametric 3D CAD editor: sketches, timeline, parts library, print check, renders, STEP, 3MF   |
| Sheet    | A spreadsheet editor for Excel files and csv: formulas, charts, pivot tables, filters, printing  |
| PDF      | A PDF editor: text, pictures, notes, forms, signatures, redaction, pages to move and merge       |
| Code     | A collaborative editor with TypeScript type info, and games where your code plays the computer   |
| DICOM    | A medical image viewer: slices, a tilted cut linked to 3 planes, 3D views from skin to bones     |
| Music    | A royalty-free music player backed by the Jamendo API, with 16 Winamp-inspired themes            |
| Paint    | A raster image editor: shapes, lasso, text, and in-browser AI to erase objects or enlarge images |
| Video    | A video editor: cut, move, speed, zoom, fades, texts, music, and MP4 up to 4K, in the browser    |
| Minitel  | Reddit in pictures and Hacker News on a Minitel, the French terminal of the 1980s                |

The DICOM app needs WebGPU: without it, a message replaces its content.

## Stack

- **Client**: [Preact](https://preactjs.com) with [Zustand](https://zustand.docs.pmnd.rs), CSS modules, bundled by
  [Vite](https://vite.dev)
- **Server**: [Express](https://expressjs.com) and [ws](https://github.com/websockets/ws), run with
  [tsx](https://tsx.is); each app exposes its own routes from a `*.api.ts` file
- **Tooling**: TypeScript, [oxlint](https://oxc.rs/docs/guide/usage/linter) (lint rules and type checking),
  [Prettier](https://prettier.io), [Vitest](https://vitest.dev)

## Getting started

Requirements: Node.js 26 (see `.nvmrc`) and pnpm (version pinned in `package.json`'s `packageManager`).

```sh
nvm use
npm install --global pnpm@12  # Node 26 does not ship corepack
pnpm install
pnpm dev                      # http://localhost:3000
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

The Reddit credentials are those of a "script" app (password grant). With placeholder values the desktop still runs;
only the Music app and the Reddit part of Minitel fail to load their content.

### Commands

| Command           | Description                                         |
| ----------------- | --------------------------------------------------- |
| `pnpm dev`        | Start the development server with Vite HMR          |
| `pnpm build`      | Build the client into `dist`                        |
| `pnpm start`      | Start the production server (requires `pnpm build`) |
| `pnpm lint`       | Run oxlint (lint rules and type checking)           |
| `pnpm lint:fix`   | Fix what the linter can fix automatically           |
| `pnpm test`       | Run the Vitest tests once                           |
| `pnpm test:watch` | Run the Vitest tests in watch mode                  |
| `pnpm analyse`    | Build and open a bundle size report                 |

The server listens on port 3000 by default; set `PORT` to change it.

## Docker

```sh
docker build -t portfolio .
docker run -p 3000:3000 -v "$PWD/config.json:/portfolio/config.json:ro" portfolio
```

The Code app saves shared files to `/portfolio/persistentState.json`. To keep them across container restarts,
create the file on the host (`echo '{}' > persistentState.json`) and bind-mount it too
(`-v "$PWD/persistentState.json:/portfolio/persistentState.json"`).

The CAD app saves the projects of its owner online, with their versions, in `/portfolio/data`. Bind-mount that
folder too (`-v "$PWD/data:/portfolio/data"`), then choose the password of the owner. It is the one of the whole site:
`login` asks for it in the Terminal, then `logout` signs out. The links kept in Sheet and the files of Code are saved
there too while the owner is signed in.

```sh
docker exec -it <container> node --import tsx src/platform/api/auth/setPassword.ts
```

The server only keeps a hash of it, and running the command again signs out every computer. The visitors only see the
projects used as samples, which are the ones of `src/apps/CAD/samples` the first time that the server starts.

## DICOM datasets

The datasets are not in the repository: the DICOM app lists the files of `public/assets/dicom/datasets`, with as
preview the image of `public/assets/dicom/previews` whose name contains the dataset's. A dataset is a DICOM file, or a
`.tar` of DICOM files for a series. When a `.gz` copy sits next to it, the server sends that one gzip-encoded.

When the terms of use of a dataset ask for a credit, add it to `DATASET_CREDITS`, in
`src/apps/DICOM/constants.ts`: the app shows it with the open dataset. It is in the repository, unlike the datasets, so
that no deployment can miss it. `VHMCT1mm_Hip` and `Visible-Human-Female-Head` come from the Visible Human Project,
under the
[terms of the National Library of Medicine](https://www.nlm.nih.gov/databases/download/terms_and_conditions.html).

To pack a series directory:

```sh
export DIRNAME=dirname
COPYFILE_DISABLE=1 tar --exclude='.DS_Store' -cf $DIRNAME.tar $DIRNAME && COPYFILE_DISABLE=1 tar --exclude='.DS_Store' -czf $DIRNAME.tar.gz $DIRNAME
```

## License

[MIT](LICENSE)

The CAD app uses [Open CASCADE Technology](https://github.com/Open-Cascade-SAS/OCCT), under LGPL 2.1 with the Open CASCADE
exception: the [notice](src/apps/CAD/licenses.txt) links to its source code.

The PDF app uses [PDFium](https://pdfium.googlesource.com/pdfium/), built by [EmbedPDF](https://github.com/embedpdf/runtime),
under [Apache 2.0](src/apps/PDF/licenses.txt), and the [Liberation fonts](https://github.com/liberationfonts/liberation-fonts),
under the [SIL Open Font License 1.1](src/apps/PDF/engine/edit/fonts/files/LICENSE.txt). The text of the scanned pages is
recognized by [Tesseract](https://github.com/tesseract-ocr/tesseract), under [Apache 2.0](src/apps/PDF/licenses.txt).

The Video app uses [Mediabunny](https://github.com/Vanilagy/mediabunny), under [MPL 2.0](src/apps/Video/licenses.txt).
