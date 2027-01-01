import path from 'node:path';

/** Out of what the server gives to the browsers, and kept between the deployments. */
export const DATA_PATH = path.join(process.cwd(), 'data', 'CAD');

export const HTTP_CONFLICT = 409;
