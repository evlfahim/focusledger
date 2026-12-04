import { Ajv, type ErrorObject } from 'ajv';
import { eventSchema, taskSchema, noteSchema, actionSchema, proofSchema } from './schemas.js';
import type { Event, Task, Note, Action, Proof } from './types.js';

const ajv = new Ajv({ allErrors: true, strict: false });

function makeValidator<T>(schema: object) {
  const validate = ajv.compile(schema);
  return (data: unknown): { ok: true; value: T } | { ok: false; errors: ErrorObject[] } => {
    if (validate(data)) return { ok: true, value: data as T };
    return { ok: false, errors: validate.errors ?? [] };
  };
}

export const validateEvent = makeValidator<Event>(eventSchema);
export const validateTask = makeValidator<Task>(taskSchema);
export const validateNote = makeValidator<Note>(noteSchema);
export const validateAction = makeValidator<Action>(actionSchema);
export const validateProof = makeValidator<Proof>(proofSchema);

export function formatErrors(errors: ErrorObject[]): string {
  return errors.map((e) => `${e.instancePath || '/'} ${e.message ?? 'invalid'}`).join('; ');
}
