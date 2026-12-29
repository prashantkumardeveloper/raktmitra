import { createServer } from 'node:http';
import express from 'express';
import { PrismaPostGISRepository } from './db/prismaRepository.js';
import { SocketIORealtimeBus } from './socket/socketServer.js';
import { createApp } from './appFactory.js';

void express;
const repo = new PrismaPostGISRepository();
const httpServer = createServer();
const realtime = new SocketIORealtimeBus(httpServer);
const { app } = createApp({ repo, realtime });

httpServer.on('request', app);

export { app, httpServer };
export default httpServer;
