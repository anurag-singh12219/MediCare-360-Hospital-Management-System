import { Redis } from "ioredis";
import { env } from "./env.js";
import { logger } from "./logger.js";

let redisClient: Redis | null = null;
const memoryCache = new Map<string, { value: string; expiresAt: number }>();

export function getRedisClient(): Redis {
  if (!redisClient) {
    redisClient = new Redis(env.REDIS_URL, {
      maxRetriesPerRequest: null,
      enableReadyCheck: false,
      lazyConnect: true,
      retryStrategy(times) {
        return Math.min(times * 100, 3000);
      },
    });

    redisClient.on("connect", () => {
      logger.info("Redis connected successfully");
    });

    redisClient.on("error", (err) => {
      logger.warn({ err }, "Redis connection error (falling back to in-memory cache)");
    });
  }

  return redisClient;
}

export class CacheService {
  static async get(key: string): Promise<string | null> {
    try {
      const client = getRedisClient();
      if (
        client.status === "ready" ||
        client.status === "connecting" ||
        client.status === "connect"
      ) {
        return await client.get(key);
      }
    } catch {
      // Fall through to memoryCache
    }

    const item = memoryCache.get(key);
    if (!item) return null;
    if (Date.now() > item.expiresAt) {
      memoryCache.delete(key);
      return null;
    }
    return item.value;
  }

  static async set(key: string, value: string, ttlSeconds = 30): Promise<void> {
    try {
      const client = getRedisClient();
      if (
        client.status === "ready" ||
        client.status === "connecting" ||
        client.status === "connect"
      ) {
        await client.set(key, value, "EX", ttlSeconds);
        return;
      }
    } catch {
      // Fall through to memoryCache
    }

    memoryCache.set(key, {
      value,
      expiresAt: Date.now() + ttlSeconds * 1000,
    });
  }

  static async del(patternOrKey: string): Promise<void> {
    try {
      const client = getRedisClient();
      if (
        client.status === "ready" ||
        client.status === "connecting" ||
        client.status === "connect"
      ) {
        if (patternOrKey.includes("*")) {
          const keys = await client.keys(patternOrKey);
          if (keys.length > 0) {
            await client.del(...keys);
          }
        } else {
          await client.del(patternOrKey);
        }
        return;
      }
    } catch {
      // Fall through
    }

    if (patternOrKey.includes("*")) {
      const prefix = patternOrKey.replace("*", "");
      for (const k of memoryCache.keys()) {
        if (k.startsWith(prefix)) memoryCache.delete(k);
      }
    } else {
      memoryCache.delete(patternOrKey);
    }
  }

  static async flushAll(): Promise<void> {
    try {
      const client = getRedisClient();
      if (
        client.status === "ready" ||
        client.status === "connecting" ||
        client.status === "connect"
      ) {
        await client.flushall();
      }
    } catch {
      // Fall through to memoryCache
    }
    memoryCache.clear();
  }
}
