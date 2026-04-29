import { PrismaClient } from "@prisma/client";
import { Redis } from "ioredis";
import { config } from "../config.js";

const prismaSingleton = new PrismaClient();
const redisSingleton = new Redis(config.REDIS_URL, {
  lazyConnect: true,
  maxRetriesPerRequest: 1
});

let redisReady = false;

export const prisma = prismaSingleton;
export const redis = redisSingleton;

export async function initDataLayer(): Promise<void> {
  try {
    await redis.connect();
    redisReady = true;
  } catch {
    redisReady = false;
  }
}

export function isRedisReady(): boolean {
  return redisReady;
}
