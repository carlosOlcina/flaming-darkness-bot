import {
  Module,
  type DynamicModule,
  type NestModule,
  type MiddlewareConsumer,
} from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { authHeaders } from '../auth/auth-http.js';
import { CompositionController } from './composition.controller.js';
import {
  CompositionRepository,
  PrismaCompositionRepository,
} from './composition.repository.js';
import { CompositionService } from './composition.service.js';

@Module({})
export class CompositionModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(authHeaders).forRoutes(CompositionController);
  }

  static register(authModule: DynamicModule): DynamicModule {
    return {
      module: CompositionModule,
      imports: [PrismaModule, authModule],
      controllers: [CompositionController],
      providers: [
        {
          provide: CompositionRepository,
          useClass: PrismaCompositionRepository,
        },
        CompositionService,
      ],
      exports: [CompositionService],
    };
  }
}
