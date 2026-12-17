import { env } from '../config/env.js';
import type { IRaktMitraRepository } from './repository.js';
import { PrismaPostGISRepository } from './prismaRepository.js';
import { MemoryRepository } from './memoryRepository.js';

export * from './repository.js';
export { PrismaPostGISRepository, MemoryRepository };

export async function createRepository(): Promise<IRaktMitraRepository> {
  if (env.STORAGE_DRIVER === 'memory') {
    const mem = new MemoryRepository();
    await mem.seedDefaultData();
    return mem;
  }
  return new PrismaPostGISRepository();
}
