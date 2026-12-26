import { glob } from 'node:fs/promises';
import path from 'node:path';
import { createServer, type Plugin, type ViteDevServer } from 'vite';

export const VIRTUAL_DOCUMENT_ID = 'virtual:page:document';
export const VIRTUAL_ENTRY_CLIENT_PREFIX = '/virtual:page:entry-client:';
export const VIRTUAL_ENTRY_PAGE_PREFIX = 'virtual:page:entry-page:';
export const VIRTUAL_ENTRY_SERVER_PREFIX = 'virtual:page:entry-server:';

type ServerEntry = { render: () => string };

const APP_PAGE_NAME = 'app/:app';
const appsDirPath = path.join(import.meta.dirname, '../src/apps');
const pagesDirPath = path.join(import.meta.dirname, '../src/pages');
const documentPath = path.join(pagesDirPath, '_document.tsx');

export function vitePluginPage(): Plugin {
  let viteDevServerPromise: Promise<ViteDevServer> | undefined;
  let pageNames: string[];

  return {
    async buildEnd() {
      if (viteDevServerPromise) {
        await (await viteDevServerPromise).close();
      }
    },
    async config(userConfig) {
      if (userConfig.build?.rolldownOptions?.input !== undefined) {
        throw new Error(
          'build.rolldownOptions.input must not be set by user because it will be done by vite-plugin-page.',
        );
      }

      pageNames = await listPages();

      return {
        build: {
          rolldownOptions: {
            input: Object.fromEntries(
              pageNames.map((pageName) => [pageName, `${pageName}.html`]),
            ),
          },
        },
      };
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const { url } = req;

        if (!url) {
          next();
          return;
        }

        const matchingPageName = pageNames.find((pageName) =>
          new RegExp(
            `^/${pageName.replace(/index$/, '').replace(/:[^/]+/, '[^/]+')}$`,
            'i',
          ).test(url),
        );

        if (matchingPageName) {
          (async () => {
            const { render } = (await server.ssrLoadModule(
              `${VIRTUAL_ENTRY_SERVER_PREFIX}${matchingPageName}`,
            )) as ServerEntry;
            res.end(
              await server.transformIndexHtml(
                url,
                withDocType(render()),
                req.originalUrl,
              ),
            );
            // Connect middlewares report errors through next()
            // oxlint-disable-next-line promise/no-callback-in-promise
          })().catch(next);
        } else {
          next();
        }
      });
    },
    enforce: 'pre',
    async load(id) {
      if (id.startsWith(VIRTUAL_ENTRY_CLIENT_PREFIX)) {
        const pageName = id.replace(VIRTUAL_ENTRY_CLIENT_PREFIX, '');
        return `\
import { createElement, hydrate } from 'preact/compat';
import Page from '${VIRTUAL_ENTRY_PAGE_PREFIX}${pageName}';

hydrate(createElement(Page, null), document.getElementById('app'));
`;
      }
      if (id.startsWith(VIRTUAL_ENTRY_SERVER_PREFIX)) {
        const pageName = id.replace(VIRTUAL_ENTRY_SERVER_PREFIX, '');
        const sourceName = pageName.startsWith('app/')
          ? APP_PAGE_NAME
          : pageName;
        return `\
import { createElement } from 'preact/compat';
import { renderToString } from 'preact-render-to-string';
import Document from '${VIRTUAL_DOCUMENT_ID}';
import Page from '${VIRTUAL_ENTRY_PAGE_PREFIX}${sourceName}';

export function render() {
  return renderToString(
   createElement(
     Document,
     {
       entryScriptUrl: '${VIRTUAL_ENTRY_CLIENT_PREFIX}${sourceName}',
       pageName: '${pageName}',
     },
     createElement(Page, null)
   )
  );
}
`;
      }
      if (id.endsWith('.html')) {
        const pageName = id.replace(/\.html$/, '');

        if (viteDevServerPromise === undefined) {
          viteDevServerPromise = createServer({
            server: { middlewareMode: true },
          });
        }
        const viteDevServer = await viteDevServerPromise;

        const { render } = (await viteDevServer.ssrLoadModule(
          `${VIRTUAL_ENTRY_SERVER_PREFIX}${pageName}`,
        )) as ServerEntry;
        return withDocType(render());
      }
    },
    name: 'vite-plugin-page',
    resolveId(source) {
      if (source === VIRTUAL_DOCUMENT_ID) {
        return documentPath;
      }
      if (source.startsWith(VIRTUAL_ENTRY_PAGE_PREFIX)) {
        const pageName = source.replace(VIRTUAL_ENTRY_PAGE_PREFIX, '');
        return path.join(pagesDirPath, `${pageName}.tsx`);
      }
      if (
        source.startsWith(VIRTUAL_ENTRY_CLIENT_PREFIX) ||
        source.startsWith(VIRTUAL_ENTRY_SERVER_PREFIX) ||
        source.endsWith('.html')
      ) {
        return source;
      }
    },
  };
}

/** The page of each app comes before the one that takes any name. */
async function listPages(): Promise<string[]> {
  const appPages = await Array.fromAsync(
    glob('*/*Descriptor.ts', { cwd: appsDirPath }),
    (filePath) => `app/${path.basename(filePath, 'Descriptor.ts')}`,
  );
  const sourcePages = await Array.fromAsync(
    glob('**/[!_]*.tsx', { cwd: pagesDirPath }),
    (filePath) => filePath.replace(/\.tsx$/, ''),
  );
  return [...appPages, ...sourcePages];
}

function withDocType(html: string): string {
  return `<!DOCTYPE html>\n${html}`;
}
