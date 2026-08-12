import { Global, Module } from '@nestjs/common';
import { REDIS_CLIENT } from './redis.constants';
import { RedisConnection } from './redis.provider';
import { CacheService } from './cache.service';

@Global()
@Module({
  providers: [
    RedisConnection,
    {
      provide: REDIS_CLIENT,
      inject: [RedisConnection],
      useFactory: (connection: RedisConnection) => connection.client,
    },
    CacheService,
  ],
  exports: [REDIS_CLIENT, CacheService],
})
export class RedisModule {}
