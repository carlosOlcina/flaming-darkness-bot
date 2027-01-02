import { Inject, Injectable } from '@nestjs/common';
import {
  compositionIdSchema,
  createCompositionSchema,
  renameCompositionSchema,
  type CompositionDetails,
} from '@flaming-darkness/contracts';
import { CompositionRepository } from './composition.repository.js';
import { CompositionError } from './composition-error.js';

function validId(id: string): string {
  const parsed = compositionIdSchema.safeParse(id);
  if (!parsed.success) throw new CompositionError('INVALID_COMPOSITION_ID');
  return parsed.data;
}

async function persistence<T>(operation: () => Promise<T>): Promise<T> {
  try {
    return await operation();
  } catch (error) {
    if (error instanceof CompositionError) throw error;
    throw new CompositionError('COMPOSITION_UNAVAILABLE');
  }
}

@Injectable()
export class CompositionService {
  constructor(
    @Inject(CompositionRepository)
    private readonly repository: CompositionRepository,
  ) {}

  async create(body: unknown): Promise<CompositionDetails> {
    const parsed = createCompositionSchema.safeParse(body);
    if (!parsed.success) throw new CompositionError('INVALID_COMPOSITION');
    return persistence(() => this.repository.create(parsed.data));
  }

  async list(): Promise<CompositionDetails[]> {
    return persistence(() => this.repository.list());
  }

  async get(id: string): Promise<CompositionDetails> {
    const validated = validId(id);
    return persistence(() => this.repository.get(validated));
  }

  async rename(id: string, body: unknown): Promise<CompositionDetails> {
    const validated = validId(id);
    const parsed = renameCompositionSchema.safeParse(body);
    if (!parsed.success) throw new CompositionError('INVALID_COMPOSITION');
    return persistence(() =>
      this.repository.rename(validated, parsed.data.name),
    );
  }

  async remove(id: string): Promise<void> {
    const validated = validId(id);
    return persistence(() =>
      this.repository.remove(validated, () => new Date()),
    );
  }
}
