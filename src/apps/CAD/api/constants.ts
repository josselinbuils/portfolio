import path from 'node:path';

/** Out of what the server gives to the browsers, and kept between the deployments. */
export const DATA_PATH = path.join(process.cwd(), 'data', 'CAD');

export const HTTP_CONFLICT = 409;
export const HTTP_FORBIDDEN = 403;
export const HTTP_TOO_MANY_REQUESTS = 429;
export const HTTP_UNAUTHORIZED = 401;
export const HTTP_UNAVAILABLE = 503;
