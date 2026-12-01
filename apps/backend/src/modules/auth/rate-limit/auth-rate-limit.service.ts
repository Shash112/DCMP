import { Inject, Injectable } from '@nestjs/common';
import { AUTH_REDIS, AuthRedisPort } from '../redis/redis.port';
import { AuthErrors } from '../errors/auth.errors';

export type RateLimitBucket =
  | 'forgot_ip'
  | 'forgot_identity'
  | 'reset_ip'
  | 'reset_token';

/**
 * Password-recovery abuse controls via Redis.
 *
 * Defaults (override with env):
 * - DCMP_PW_RECOVERY_FORGOT_IP_LIMIT=10 / WINDOW=900s
 * - DCMP_PW_RECOVERY_FORGOT_ID_LIMIT=3 / WINDOW=3600s
 * - DCMP_PW_RECOVERY_RESET_IP_LIMIT=20 / WINDOW=900s
 * - DCMP_PW_RECOVERY_RESET_TOKEN_LIMIT=5 / WINDOW=900s
 *
 * Fail-closed when Redis is unavailable (same posture as DPoP replay store).
 */
@Injectable()
export class AuthRateLimitService {
  constructor(@Inject(AUTH_REDIS) private readonly redis: AuthRedisPort) {}

  async consume(bucket: RateLimitBucket, key: string): Promise<void> {
    const { limit, windowSec } = this.configFor(bucket);
    if (!this.redis.isAvailable()) {
      throw AuthErrors.replayStoreUnavailable();
    }
    const redisKey = `auth:rl:${bucket}:${key}`;
    try {
      const count = await this.redis.incr(redisKey, windowSec);
      if (count > limit) {
        throw AuthErrors.rateLimited();
      }
    } catch (e) {
      if (e && typeof e === 'object' && 'getStatus' in e) throw e;
      throw AuthErrors.replayStoreUnavailable();
    }
  }

  private configFor(bucket: RateLimitBucket): { limit: number; windowSec: number } {
    switch (bucket) {
      case 'forgot_ip':
        return {
          limit: intEnv('DCMP_PW_RECOVERY_FORGOT_IP_LIMIT', 10),
          windowSec: intEnv('DCMP_PW_RECOVERY_FORGOT_IP_WINDOW_SEC', 900),
        };
      case 'forgot_identity':
        return {
          limit: intEnv('DCMP_PW_RECOVERY_FORGOT_ID_LIMIT', 3),
          windowSec: intEnv('DCMP_PW_RECOVERY_FORGOT_ID_WINDOW_SEC', 3600),
        };
      case 'reset_ip':
        return {
          limit: intEnv('DCMP_PW_RECOVERY_RESET_IP_LIMIT', 20),
          windowSec: intEnv('DCMP_PW_RECOVERY_RESET_IP_WINDOW_SEC', 900),
        };
      case 'reset_token':
        return {
          limit: intEnv('DCMP_PW_RECOVERY_RESET_TOKEN_LIMIT', 5),
          windowSec: intEnv('DCMP_PW_RECOVERY_RESET_TOKEN_WINDOW_SEC', 900),
        };
      default:
        return { limit: 10, windowSec: 900 };
    }
  }
}

function intEnv(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = parseInt(raw, 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}
