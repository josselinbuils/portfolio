import type { Server } from 'node:http';

import { type Router } from 'express';

import { WSServer } from './WSServer';

let wsServer: WSServer | undefined;

export default async (router: Router, httpServer: Server) => {
  if (wsServer === undefined) {
    const server = new WSServer();
    wsServer = server;

    await server.init();

    httpServer.on('upgrade', (req, socket) => {
      if (req.url === '/api/CodeEditor/ws') {
        server.handleUpgrade(req);
      } else {
        socket.destroy();
      }
    });
  }

  router.get('/ws', (_, res) => res.end());
};
