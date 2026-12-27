import type { FunctionComponent } from 'preact';

import { PROD_BASE_URL } from '@/platform/constants';
import { getAppDescriptor } from '@/platform/utils/getAppDescriptors';
import { getAppPath } from '@/platform/utils/getAppPath';
import { getPageTitle } from '@/platform/utils/getPageTitle';

type DocumentProps = {
  entryScriptUrl?: string;
  /** Path of the page without extension (index, 404, app/:app, app/Paint). */
  pageName?: string;
};

const DESCRIPTION =
  "Hey, I'm Josselin, a full-stack JavaScript developer :) My portfolio is a desktop in the browser: a terminal, a " +
  '3D CAD editor, a spreadsheet editor, a PDF editor, a collaborative code editor, a 3D medical image viewer, a ' +
  'music player, a paint app, a Minitel and a game.';
// The sites that show the pictures keep them by address: new ones need a new version
const IMAGES_VERSION = 5;
const PERSON_ID = `${PROD_BASE_URL}/#person`;

const STRUCTURED_DATA = {
  '@context': 'https://schema.org',
  '@graph': [
    {
      '@id': PERSON_ID,
      '@type': 'Person',
      image: `${PROD_BASE_URL}/assets/me.png`,
      jobTitle: 'Full-stack JavaScript developer',
      knowsAbout: ['JavaScript', 'TypeScript', 'Preact', 'Node.js', 'WebGPU'],
      name: 'Josselin BUILS',
      nationality: 'French',
      sameAs: [
        'https://www.linkedin.com/in/josselinbuils',
        'https://github.com/josselinbuils',
      ],
      url: `${PROD_BASE_URL}/`,
    },
    {
      '@type': 'ProfilePage',
      description: DESCRIPTION,
      mainEntity: { '@id': PERSON_ID },
      name: getPageTitle(),
      url: `${PROD_BASE_URL}/`,
    },
    {
      '@type': 'WebSite',
      author: { '@id': PERSON_ID },
      name: 'Josselin BUILS',
      url: `${PROD_BASE_URL}/`,
    },
  ],
};

const Document: FunctionComponent<DocumentProps> = ({
  children,
  entryScriptUrl,
  pageName,
}) => {
  const appDescriptor = getAppDescriptor(pageName?.split('/')[1] ?? '');
  const title = getPageTitle(appDescriptor);
  const description = appDescriptor
    ? `${appDescriptor.description} An app of my portfolio, a desktop in the browser.`
    : DESCRIPTION;
  // The page of an unknown app has the address of the home page
  const url = `${PROD_BASE_URL}${appDescriptor ? getAppPath(appDescriptor) : '/'}`;
  const imagePath = appDescriptor
    ? `/og/${appDescriptor.name}.jpg`
    : '/og-image.jpg';
  const imageAlt = appDescriptor
    ? `${appDescriptor.name} open in the portfolio desktop`
    : 'The portfolio desktop with the Terminal, CAD, DICOMViewer and Minitel apps open';
  const indexable = pageName !== '404';

  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <title>{title}</title>
        <meta
          content="width=device-width, initial-scale=1.0, viewport-fit=cover"
          name="viewport"
        />
        <link
          as="image"
          fetchPriority="high"
          href="/assets/me.webp"
          rel="preload"
          type="image/webp"
        />
        <meta content={description} name="description" />
        {indexable ? (
          <link href={url} rel="canonical" />
        ) : (
          <meta content="noindex" name="robots" />
        )}
        <meta content="website" property="og:type" />
        <meta content="Josselin BUILS" property="og:site_name" />
        <meta content={title} property="og:title" />
        <meta content={description} property="og:description" />
        <meta content={url} property="og:url" />
        <meta
          content={`${PROD_BASE_URL}${imagePath}?v=${IMAGES_VERSION}`}
          property="og:image"
        />
        <meta content="1200" property="og:image:width" />
        <meta content="630" property="og:image:height" />
        <meta content={imageAlt} property="og:image:alt" />
        <meta content="en_US" property="og:locale" />
        <meta content="summary_large_image" name="twitter:card" />
        <link href="/favicon.ico" rel="icon" sizes="48x48" />
        <link
          href="/assets/favicon16.png"
          rel="icon"
          sizes="16x16"
          type="image/png"
        />
        <link
          href="/assets/favicon32.png"
          rel="icon"
          sizes="32x32"
          type="image/png"
        />
        <link
          href="/llms.txt"
          rel="alternate"
          title="LLM-friendly summary"
          type="text/markdown"
        />
        <script
          // oxlint-disable-next-line react/no-danger -- static JSON-LD
          dangerouslySetInnerHTML={{ __html: JSON.stringify(STRUCTURED_DATA) }}
          type="application/ld+json"
        />
      </head>
      <body>
        <div id="app">{children}</div>
        {entryScriptUrl && <script src={entryScriptUrl} type="module" />}
      </body>
    </html>
  );
};

export default Document;
