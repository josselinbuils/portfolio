import express, { type Router } from 'express';

import { sendLinkedFile } from './sendLinkedFile';

const MAX_LINK_SIZE = '4kb';

export default (router: Router) => {
  router.post('/file', express.text({ limit: MAX_LINK_SIZE }), sendLinkedFile);
};
