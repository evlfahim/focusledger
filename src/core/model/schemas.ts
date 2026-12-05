export const prioritySchema = {
  type: 'string',
  enum: ['low', 'medium', 'high', 'urgent'],
} as const;

export const eventSchema = {
  type: 'object',
  required: ['id', 'title', 'start'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1 },
    title: { type: 'string', minLength: 1 },
    start: { type: 'string', minLength: 1 },
    end: { type: 'string', minLength: 1 },
    allDay: { type: 'boolean' },
    location: { type: 'string' },
    notes: { type: 'string' },
    notePaths: { type: 'array', items: { type: 'string' } },
    source: { type: 'string' },
    done: { type: 'boolean' },
  },
} as const;

export const taskSchema = {
  type: 'object',
  required: ['id', 'title', 'done'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1 },
    title: { type: 'string', minLength: 1 },
    done: { type: 'boolean' },
    due: { type: 'string', minLength: 1 },
    priority: prioritySchema,
    notePaths: { type: 'array', items: { type: 'string' } },
    source: { type: 'string' },
  },
} as const;

export const noteSchema = {
  type: 'object',
  required: ['id', 'path', 'title', 'body'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1 },
    path: { type: 'string', minLength: 1 },
    title: { type: 'string', minLength: 1 },
    body: { type: 'string' },
    tags: { type: 'array', items: { type: 'string' } },
    links: { type: 'array', items: { type: 'string' } },
    done: { type: 'boolean' },
  },
} as const;

export const actionSchema = {
  type: 'object',
  required: ['id', 'kind', 'title', 'sourceId', 'done'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1 },
    kind: { type: 'string', enum: ['event', 'task', 'note'] },
    title: { type: 'string', minLength: 1 },
    due: { type: 'string', minLength: 1 },
    priority: prioritySchema,
    notePaths: { type: 'array', items: { type: 'string' } },
    sourceId: { type: 'string', minLength: 1 },
    done: { type: 'boolean' },
  },
} as const;

export const proofSchema = {
  type: 'object',
  required: ['id', 'actionId', 'text', 'kind', 'createdAt'],
  additionalProperties: false,
  properties: {
    id: { type: 'string', minLength: 1 },
    actionId: { type: 'string', minLength: 1 },
    text: { type: 'string', minLength: 1 },
    kind: { type: 'string', enum: ['file', 'link', 'sentence'] },
    createdAt: { type: 'string', minLength: 1 },
  },
} as const;
