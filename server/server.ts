import express, { type Response } from 'express';
import { glob } from 'node:fs/promises';
import path from 'node:path';

import {
  ASSETS_MAX_AGE_MS,
  ASSETS_URL_PATH,
  DIST_ASSETS_DIR,
  DIST_DIR,
  HTTP_NOT_FOUND,
  PUBLIC_DIR,
} from './constants';
import { startServer } from './startServer';

const DIST_ASSETS_PATH = path.join(process.cwd(), DIST_ASSETS_DIR);
const DIST_PATH = path.join(process.cwd(), DIST_DIR);
const PUBLIC_PATH = path.join(process.cwd(), PUBLIC_DIR);

void startServer(async (router) => {
  const options = {
    maxAge: ASSETS_MAX_AGE_MS,
    // Browsers only compile a file while they download it if it has this type
    setHeaders: (res: Response, filePath: string) => {
      if (/\.wasm\.bin(\.br)?$/.test(filePath)) {
        res.type('application/wasm');
      }
    },
  };

  const pagePaths = await Array.fromAsync(
    glob('**/*.html', { cwd: DIST_PATH }),
  );
  // The pages with a parameter come last, as it takes any name
  pagePaths.sort((a, b) => Number(a.includes(':')) - Number(b.includes(':')));

  for (const pagePath of pagePaths) {
    const route = `/${pagePath.replace(/\.html$/, '').replace(/index$/, '')}`;

    router.get(route, (_, res) => {
      res.sendFile(path.join(DIST_PATH, pagePath));
    });
  }

  const compressedPaths = new Set(
    await Array.fromAsync(
      glob('*.br', { cwd: DIST_ASSETS_PATH }),
      (filePath) => `/${path.basename(filePath, '.br')}`,
    ),
  );

  router.use(
    ASSETS_URL_PATH,
    (req, res, next) => {
      if (compressedPaths.has(req.path)) {
        res.vary('Accept-Encoding');

        if (req.acceptsEncodings('br')) {
          res.set('Content-Encoding', 'br');
          req.url = `${req.path}.br`;
        }
      }
      next();
    },
    express.static(DIST_ASSETS_PATH, options),
  );
  router.use(express.static(DIST_PATH));
  // cv.pdf, robots.txt, sitemap.xml...: fixed names, so no long-term caching
  router.use(express.static(PUBLIC_PATH));

  router.use((_, res) => {
    res.status(HTTP_NOT_FOUND).sendFile(path.join(DIST_PATH, '404.html'));
  });
});
