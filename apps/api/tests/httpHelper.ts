import { IncomingMessage, ServerResponse } from 'node:http';
import { Socket } from 'node:net';
import type { Express } from 'express';

export interface InProcessResponse {
  status: number;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  body: any;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * Dispatches HTTP requests directly through the Express middleware stack in-process
 * without binding a TCP socket, enabling deterministic sandboxed integration tests.
 */
export async function dispatchRequest(
  app: Express,
  options: {
    method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE';
    path: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<InProcessResponse> {
  return new Promise((resolve, reject) => {
    const socket = new Socket();
    Object.defineProperty(socket, 'remoteAddress', { value: '127.0.0.1', configurable: true });
    const req = new IncomingMessage(socket);
    req.method = options.method;
    req.url = options.path;

    const rawBody = options.body !== undefined ? JSON.stringify(options.body) : undefined;
    req.headers = {
      host: 'localhost:4000',
      ...(rawBody
        ? {
            'content-type': 'application/json',
            'content-length': String(Buffer.byteLength(rawBody)),
          }
        : {}),
      ...Object.fromEntries(
        Object.entries(options.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]),
      ),
    };

    const res = new ServerResponse(req);
    const chunks: Buffer[] = [];

    const origWrite = res.write.bind(res);
    const origEnd = res.end.bind(res);

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    res.write = ((chunk: any, ...args: any[]) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      return origWrite(chunk, ...args);
    }) as typeof res.write;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    res.end = ((chunk?: any, ...args: any[]) => {
      if (chunk) {
        chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk)));
      }
      origEnd(chunk, ...args);
      const raw = Buffer.concat(chunks).toString('utf8');
      let parsedBody: unknown = raw;
      try {
        parsedBody = raw ? JSON.parse(raw) : {};
      } catch {
        parsedBody = raw;
      }
      resolve({
        status: res.statusCode,
        body: parsedBody,
        headers: res.getHeaders() as Record<string, string | string[] | undefined>,
      });
      return res;
    }) as typeof res.end;

    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    app(req as any, res as any, (err: unknown) => {
      if (err) reject(err);
    });

    if (rawBody) {
      req.push(rawBody);
    }
    req.push(null);
  });
}
