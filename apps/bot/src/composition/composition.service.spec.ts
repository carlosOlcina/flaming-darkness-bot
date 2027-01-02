import {
  compositionIdSchema,
  createCompositionSchema,
  renameCompositionSchema,
  MAX_COMPOSITION_POSITION,
} from '@flaming-darkness/contracts';
import { CompositionService } from './composition.service.js';
import type { CompositionRepository } from './composition.repository.js';
import { CompositionError } from './composition-error.js';

const valid = {
  name: '  Roaming  ',
  parties: [{ roles: [{ name: '  Tank  ', capacity: 1 }] }],
};

describe('composition contracts', () => {
  it('R11/R13/R14 normalizes names and accepts technical limits', () => {
    expect(createCompositionSchema.parse(valid)).toEqual({
      name: 'Roaming',
      parties: [{ roles: [{ name: 'Tank', capacity: 1 }] }],
    });
    expect(
      createCompositionSchema.safeParse({
        name: 'x'.repeat(100),
        parties: [
          { roles: [{ name: 'Tank', capacity: MAX_COMPOSITION_POSITION }] },
        ],
      }).success,
    ).toBe(true);
    expect(renameCompositionSchema.parse({ name: '  New name  ' })).toEqual({
      name: 'New name',
    });
  });

  it.each([{ parties: [] }, { parties: [{ roles: [] }] }])(
    'R11 rejects empty structure %#',
    ({ parties }) => {
      expect(
        createCompositionSchema.safeParse({ ...valid, parties }).success,
      ).toBe(false);
    },
  );

  it.each([0, -1, 1.5, '2', MAX_COMPOSITION_POSITION + 1])(
    'R12/R14/R15 rejects invalid capacity %s',
    (capacity) => {
      expect(
        createCompositionSchema.safeParse({
          ...valid,
          parties: [{ roles: [{ name: 'Tank', capacity }] }],
        }).success,
      ).toBe(false);
    },
  );

  it.each([' ', '', null, 'x'.repeat(101)])(
    'R13 rejects invalid names %#',
    (name) => {
      const role = { name: 'Tank', capacity: 1 };
      expect(
        createCompositionSchema.safeParse({ ...valid, name }).success,
      ).toBe(false);
      expect(
        createCompositionSchema.safeParse({
          ...valid,
          parties: [{ name, roles: [role] }],
        }).success,
      ).toBe(false);
      expect(
        createCompositionSchema.safeParse({
          ...valid,
          parties: [{ roles: [{ ...role, name }] }],
        }).success,
      ).toBe(false);
      expect(renameCompositionSchema.safeParse({ name }).success).toBe(false);
    },
  );

  it('R15/R21 rejects unknown fields at all levels', () => {
    const role = { name: 'Tank', capacity: 1 };
    expect(
      createCompositionSchema.safeParse({ ...valid, id: 'extra' }).success,
    ).toBe(false);
    expect(
      createCompositionSchema.safeParse({
        ...valid,
        parties: [{ roles: [role], position: 1 }],
      }).success,
    ).toBe(false);
    expect(
      createCompositionSchema.safeParse({
        ...valid,
        parties: [{ roles: [{ ...role, slots: [] }] }],
      }).success,
    ).toBe(false);
    expect(
      renameCompositionSchema.safeParse({ name: 'Rename', parties: [] })
        .success,
    ).toBe(false);
  });

  it('R26 validates UUID format independent of case', () => {
    expect(
      compositionIdSchema.safeParse('00000000-0000-0000-0000-0000000000AA')
        .success,
    ).toBe(true);
    expect(
      compositionIdSchema.safeParse('000000000-0000-0000-0000-0000000000aa')
        .success,
    ).toBe(false);
    expect(compositionIdSchema.safeParse('invalid').success).toBe(false);
  });
});

describe('composition service', () => {
  const id = 'a0000000-0000-0000-0000-000000000001';
  const details = {
    id,
    name: 'Roaming',
    createdAt: '2027-01-01T00:00:00.000Z',
    parties: [],
  };
  let repository: {
    [Key in keyof CompositionRepository]: ReturnType<
      typeof vi.fn<CompositionRepository[Key]>
    >;
  };
  let service: CompositionService;

  beforeEach(() => {
    repository = {
      create: vi
        .fn<CompositionRepository['create']>()
        .mockResolvedValue(details),
      list: vi.fn<CompositionRepository['list']>().mockResolvedValue([details]),
      get: vi.fn<CompositionRepository['get']>().mockResolvedValue(details),
      rename: vi
        .fn<CompositionRepository['rename']>()
        .mockResolvedValue({ ...details, name: 'New' }),
      remove: vi
        .fn<CompositionRepository['remove']>()
        .mockResolvedValue(undefined),
    };
    service = new CompositionService(repository);
  });

  it('R6/R18–R20/R22 delegates validated inputs and returns consistent results', async () => {
    expect(await service.create(valid)).toEqual(details);
    expect(repository.create).toHaveBeenCalledWith({
      name: 'Roaming',
      parties: [{ roles: [{ name: 'Tank', capacity: 1 }] }],
    });
    expect(await service.list()).toEqual([details]);
    expect(await service.get(id)).toEqual(details);
    expect(await service.rename(id, { name: '  New  ' })).toEqual({
      ...details,
      name: 'New',
    });
    expect(repository.rename).toHaveBeenCalledWith(id, 'New');
    await service.remove(id);
    expect(repository.remove).toHaveBeenCalledWith(id, expect.any(Function));
  });

  it('R11–R15/R21/R26 validates before touching persistence', async () => {
    for (const body of [
      { ...valid, parties: [] },
      { ...valid, parties: [{ roles: [{ name: 'Tank', capacity: -1 }] }] },
      {
        ...valid,
        parties: [
          { roles: [{ name: 'Tank', capacity: MAX_COMPOSITION_POSITION + 1 }] },
        ],
      },
      { ...valid, name: ' ' },
      { ...valid, extra: true },
    ])
      await expect(service.create(body)).rejects.toMatchObject({
        code: 'INVALID_COMPOSITION',
      });
    await expect(service.get('invalid')).rejects.toMatchObject({
      code: 'INVALID_COMPOSITION_ID',
    });
    await expect(service.rename('invalid', {})).rejects.toMatchObject({
      code: 'INVALID_COMPOSITION_ID',
    });
    await expect(service.remove('invalid')).rejects.toMatchObject({
      code: 'INVALID_COMPOSITION_ID',
    });
    await expect(
      service.rename(id, { name: 'New', parties: [] }),
    ).rejects.toMatchObject({ code: 'INVALID_COMPOSITION' });
    for (const operation of Object.values(repository))
      expect(operation).not.toHaveBeenCalled();
  });

  it('R23/R27/R28 preserves domain errors and translates storage failures for every operation', async () => {
    repository.get.mockRejectedValueOnce(
      new CompositionError('COMPOSITION_NOT_FOUND'),
    );
    await expect(service.get(id)).rejects.toMatchObject({
      code: 'COMPOSITION_NOT_FOUND',
    });
    repository.remove.mockRejectedValueOnce(
      new CompositionError('COMPOSITION_IN_USE'),
    );
    await expect(service.remove(id)).rejects.toMatchObject({
      code: 'COMPOSITION_IN_USE',
    });
    const calls = [
      () => service.create(valid),
      () => service.list(),
      () => service.get(id),
      () => service.rename(id, { name: 'New' }),
      () => service.remove(id),
    ];
    for (const operation of Object.values(repository))
      operation.mockRejectedValueOnce(new Error('secret database details'));
    for (const call of calls)
      await expect(call()).rejects.toMatchObject({
        code: 'COMPOSITION_UNAVAILABLE',
        response: { statusCode: 503, code: 'COMPOSITION_UNAVAILABLE' },
      });
  });
});
