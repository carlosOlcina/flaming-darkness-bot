import { Inject, Injectable } from '@nestjs/common';
import { Prisma, type PrismaClient } from '@flaming-darkness/database';
import type {
  CompositionDetails,
  CreateComposition,
} from '@flaming-darkness/contracts';
import { PrismaService } from '../prisma/prisma.service.js';
import { CompositionError } from './composition-error.js';

const SLOT_BATCH_SIZE = 1000;
const TRANSACTION_TIMEOUT_MS = 30_000;

const compositionSelect = {
  id: true,
  name: true,
  createdAt: true,
  parties: {
    orderBy: { position: 'asc' },
    select: {
      id: true,
      name: true,
      position: true,
      roles: {
        orderBy: { position: 'asc' },
        select: {
          id: true,
          name: true,
          position: true,
          slots: {
            orderBy: { position: 'asc' },
            select: { id: true, position: true },
          },
        },
      },
    },
  },
} satisfies Prisma.CompositionSelect;

type CompositionRow = Prisma.CompositionGetPayload<{
  select: typeof compositionSelect;
}>;

function details(row: CompositionRow): CompositionDetails {
  return {
    id: row.id,
    name: row.name,
    createdAt: row.createdAt.toISOString(),
    parties: row.parties.map((party) => ({
      id: party.id,
      name: party.name,
      position: party.position,
      roles: party.roles.map((role) => ({
        id: role.id,
        name: role.name,
        position: role.position,
        capacity: role.slots.length,
        slots: role.slots.map(({ id, position }) => ({ id, position })),
      })),
    })),
  };
}

export abstract class CompositionRepository {
  abstract create(input: CreateComposition): Promise<CompositionDetails>;
  abstract list(): Promise<CompositionDetails[]>;
  abstract get(id: string): Promise<CompositionDetails>;
  abstract rename(id: string, name: string): Promise<CompositionDetails>;
  abstract remove(id: string, now: () => Date): Promise<void>;
}

@Injectable()
export class PrismaCompositionRepository implements CompositionRepository {
  constructor(@Inject(PrismaService) private readonly db: PrismaClient) {}

  async create(input: CreateComposition): Promise<CompositionDetails> {
    return this.db.$transaction(
      async (tx) => {
        const { id: compositionId } = await tx.composition.create({
          data: { name: input.name },
          select: { id: true },
        });
        for (const [partyIndex, party] of input.parties.entries()) {
          const { id: partyId } = await tx.compositionParty.create({
            data: {
              compositionId,
              name: party.name ?? `Party ${partyIndex + 1}`,
              position: partyIndex + 1,
            },
            select: { id: true },
          });
          for (const [roleIndex, role] of party.roles.entries()) {
            const { id: roleId } = await tx.compositionRole.create({
              data: {
                compositionId,
                partyId,
                name: role.name,
                position: roleIndex + 1,
              },
              select: { id: true },
            });
            for (
              let offset = 0;
              offset < role.capacity;
              offset += SLOT_BATCH_SIZE
            ) {
              await tx.compositionSlot.createMany({
                data: Array.from(
                  { length: Math.min(SLOT_BATCH_SIZE, role.capacity - offset) },
                  (_, index) => ({
                    compositionId,
                    roleId,
                    position: offset + index + 1,
                  }),
                ),
              });
            }
          }
        }
        return details(
          await tx.composition.findUniqueOrThrow({
            where: { id: compositionId },
            select: compositionSelect,
          }),
        );
      },
      { timeout: TRANSACTION_TIMEOUT_MS },
    );
  }

  async list(): Promise<CompositionDetails[]> {
    const rows = await this.db.composition.findMany({
      where: { deletedAt: null },
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      select: compositionSelect,
    });
    return rows.map(details);
  }

  async get(id: string): Promise<CompositionDetails> {
    const row = await this.db.composition.findUnique({
      where: { id, deletedAt: null },
      select: compositionSelect,
    });
    if (!row) throw new CompositionError('COMPOSITION_NOT_FOUND');
    return details(row);
  }

  async rename(id: string, name: string): Promise<CompositionDetails> {
    try {
      return details(
        await this.db.composition.update({
          where: { id, deletedAt: null },
          data: { name },
          select: compositionSelect,
        }),
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      )
        throw new CompositionError('COMPOSITION_NOT_FOUND');
      throw error;
    }
  }

  async remove(id: string, now: () => Date): Promise<void> {
    await this.db.$transaction(
      async (tx) => {
        const [row] = await tx.$queryRaw<
          { id: string; deletedAt: Date | null }[]
        >`
        SELECT "id", "deletedAt" FROM "Composition" WHERE "id" = ${id}::uuid FOR UPDATE
      `;
        if (!row || row.deletedAt)
          throw new CompositionError('COMPOSITION_NOT_FOUND');
        const deletedAt = now();
        const cta = await tx.cta.findFirst({
          where: { compositionId: id, scheduledAt: { gte: deletedAt } },
          select: { id: true },
        });
        if (cta) throw new CompositionError('COMPOSITION_IN_USE');
        await tx.composition.update({ where: { id }, data: { deletedAt } });
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.ReadCommitted,
        timeout: TRANSACTION_TIMEOUT_MS,
      },
    );
  }
}
