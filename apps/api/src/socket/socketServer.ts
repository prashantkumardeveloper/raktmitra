import type { Server as HttpServer } from 'node:http';
import { Server as SocketIOServer } from 'socket.io';
import { env } from '../config/env.js';
import { logger } from '../config/logger.js';
import { verifyAuthToken } from '../middleware/security.js';

export type RealtimeEventName =
  | 'request:created'
  | 'donor:notified'
  | 'donor:accepted'
  | 'donor:declined'
  | 'donor:on_the_way'
  | 'donor:cancelled'
  | 'request:completed'
  | 'request:cancelled'
  | 'request:escalated'
  | 'request:expired';

export interface RealtimeBus {
  emitToUser(userId: string, event: RealtimeEventName, payload: unknown): void;
  emitToRequest(requestId: string, event: RealtimeEventName, payload: unknown): void;
  emitGlobal(event: RealtimeEventName, payload: unknown): void;
}

export class NoopRealtimeBus implements RealtimeBus {
  public events: Array<{ target: string; event: RealtimeEventName; payload: unknown }> = [];

  emitToUser(userId: string, event: RealtimeEventName, payload: unknown): void {
    this.events.push({ target: `user:${userId}`, event, payload });
  }
  emitToRequest(requestId: string, event: RealtimeEventName, payload: unknown): void {
    this.events.push({ target: `request:${requestId}`, event, payload });
  }
  emitGlobal(event: RealtimeEventName, payload: unknown): void {
    this.events.push({ target: 'global', event, payload });
  }
}

export class SocketIORealtimeBus implements RealtimeBus {
  private readonly io: SocketIOServer;

  constructor(httpServer: HttpServer) {
    this.io = new SocketIOServer(httpServer, {
      cors: {
        origin: env.corsOriginList,
        methods: ['GET', 'POST'],
        credentials: true,
      },
    });

    this.io.use((socket, next) => {
      const token = socket.handshake.auth?.token as string | undefined;
      if (!token) return next();
      try {
        const auth = verifyAuthToken(token);
        socket.data.auth = auth;
      } catch {
        // Allow unauthenticated read-only public connection for live feed
      }
      return next();
    });

    this.io.on('connection', (socket) => {
      const auth = socket.data.auth as { userId?: string; role?: string } | undefined;
      if (auth?.userId) {
        void socket.join(`user:${auth.userId}`);
      }
      if (auth?.role) {
        void socket.join(`role:${auth.role}`);
      }

      socket.on('subscribe:request', (requestId: string) => {
        if (typeof requestId === 'string' && requestId.length > 0 && requestId.length < 80) {
          void socket.join(`request:${requestId}`);
        }
      });

      socket.on('unsubscribe:request', (requestId: string) => {
        if (typeof requestId === 'string') {
          void socket.leave(`request:${requestId}`);
        }
      });
    });

    logger.info('Socket.IO real-time server initialized');
  }

  emitToUser(userId: string, event: RealtimeEventName, payload: unknown): void {
    this.io.to(`user:${userId}`).emit(event, payload);
  }

  emitToRequest(requestId: string, event: RealtimeEventName, payload: unknown): void {
    this.io.to(`request:${requestId}`).emit(event, payload);
  }

  emitGlobal(event: RealtimeEventName, payload: unknown): void {
    this.io.emit(event, payload);
  }

  async close(): Promise<void> {
    await this.io.close();
  }
}
