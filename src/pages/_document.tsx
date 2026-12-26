import type { FunctionComponent } from 'preact';

import { PROD_BASE_URL } from '@/platform/constants';

type DocumentProps = {
  entryScriptUrl?: string;
  /** Page file path relative to src/pages, without extension (index, 404, app/:app). */
  pageName?: string;
};

const TITLE = 'Josselin BUILS · Full-stack JavaScript developer';
const DESCRIPTION =
  "Hey, I'm Josselin, a full-stack JavaScript developer :) My portfolio is a desktop in the browser: a terminal, a " +
  '3D CAD editor, a collaborative code editor, a 3D medical image viewer, a music player, a paint app, a Minitel, a ' +
  'game and my blog.';
// The sites that show the picture keep it by address: a new one needs a new version
const IMAGE_URL = `${PROD_BASE_URL}/og-image.jpg?v=2`;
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
      name: TITLE,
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
  const indexable = pageName !== '404';

  return (
    <html lang="en">
      <head>
        <meta charSet="UTF-8" />
        <title>{TITLE}</title>
        <meta content="width=device-width, initial-scale=1.0" name="viewport" />
        <link
          as="image"
          fetchPriority="high"
          href="/assets/me.webp"
          rel="preload"
          type="image/webp"
        />
        <meta content={DESCRIPTION} name="description" />
        {indexable ? (
          // /app/:app pages render the same desktop as the home page
          <link href={`${PROD_BASE_URL}/`} rel="canonical" />
        ) : (
          <meta content="noindex" name="robots" />
        )}
        <meta content="website" property="og:type" />
        <meta content="Josselin BUILS" property="og:site_name" />
        <meta content={TITLE} property="og:title" />
        <meta content={DESCRIPTION} property="og:description" />
        <meta content={`${PROD_BASE_URL}/`} property="og:url" />
        <meta content={IMAGE_URL} property="og:image" />
        <meta content="1200" property="og:image:width" />
        <meta content="630" property="og:image:height" />
        <meta
          content="The portfolio desktop with the Terminal, CADEditor, DICOMViewer and Minitel apps open"
          property="og:image:alt"
        />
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
