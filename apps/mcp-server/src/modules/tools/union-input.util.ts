import { z } from 'zod';

type InputVariant = z.ZodObject<Record<string, z.ZodType>>;

interface FieldUse {
  action: string;
  required: boolean;
  description?: string;
  /** JSON Schema of the field, without its description. */
  type: Record<string, unknown>;
}

function describeUses(uses: FieldUse[], discriminator: string, actionCount: number) {
  const actions = (required: boolean) =>
    uses.filter((use) => use.required === required).map((use) => use.action);
  const [required, optional] = [actions(true), actions(false)];
  const descriptions = [...new Set(uses.map((use) => use.description).filter(Boolean))];

  return [
    descriptions.join(' / '),
    required.length === actionCount
      ? `Required for every ${discriminator}`
      : required.length && `Required when ${discriminator} is ${required.join(', ')}`,
    optional.length && `Optional when ${discriminator} is ${optional.join(', ')}`,
  ]
    .filter(Boolean)
    .map((sentence) => `${sentence}.`)
    .join(' ');
}

function mergeTypes(uses: FieldUse[]): Record<string, unknown> {
  const types = [
    ...new Map(uses.map(({ type }) => [JSON.stringify(type), type])).values(),
  ];
  return types.length === 1 ? types[0] : { anyOf: types };
}

/**
 * Flattens a discriminated union into the single object schema MCP clients can
 * read; the SDK publishes a top-level union as an object without properties.
 * The result only documents the input: it accepts any value, so that the union
 * itself stays the one place that validates (see {@link describeInputError}).
 */
export function toPublishedSchema(union: z.ZodDiscriminatedUnion): z.ZodObject {
  const { discriminator, options } = union.def;
  const uses = new Map<string, FieldUse[]>();
  const allActions: string[] = [];

  for (const { shape } of options as readonly InputVariant[]) {
    const { [discriminator]: literal, ...fields } = shape;
    const actions = [...(literal as z.ZodLiteral<string>).values];
    allActions.push(...actions);
    for (const [name, field] of Object.entries(fields)) {
      const {
        $schema: _schema,
        description,
        ...type
      } = z.toJSONSchema(field, { target: 'draft-7', io: 'input' });
      const required = !field.safeParse(undefined).success;
      uses.set(name, [
        ...(uses.get(name) ?? []),
        ...actions.map((action) => ({ action, required, description, type })),
      ]);
    }
  }

  const document = (schema: Record<string, unknown>) =>
    z.unknown().optional().meta(schema);
  return z
    .object({
      [discriminator]: document({ type: 'string', enum: allActions }),
      ...Object.fromEntries(
        [...uses].map(([name, fieldUses]) => [
          name,
          document({
            ...mergeTypes(fieldUses),
            description: describeUses(fieldUses, discriminator, allActions.length),
          }),
        ]),
      ),
    })
    .meta({ required: [discriminator] });
}

/** Lists every missing or invalid field, one per line, for the model to correct. */
export function describeInputError(tool: string, args: unknown, error: z.ZodError) {
  const lines = error.issues.map(({ path, message }) => {
    const value = path.reduce<any>((parent, key) => parent?.[key], args);
    return `- ${path.join('.')}: ${value === undefined ? 'missing. ' : ''}${message}`;
  });
  return [`Invalid arguments for ${tool}:`, ...lines].join('\n');
}
