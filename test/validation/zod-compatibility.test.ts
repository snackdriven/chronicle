import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import express from 'express';
import type { Server } from 'node:http';
import { z } from 'zod';
import { timelineRouter } from '../../src/api/timeline.js';
import { memoryRouter } from '../../src/api/memory.js';
import { entityRouter } from '../../src/api/entity.js';
import { errorResponse, safeValidate, storeTimelineEventSchema, toJsonSchema } from '../../src/utils/validation.js';

describe('patched Zod compatibility', () => {
  let server: Server;
  let base: string;
  beforeAll(async () => {
    const app = express();
    app.use(express.json());
    app.use('/timeline', timelineRouter);
    app.use('/memory', memoryRouter);
    app.use('/entities', entityRouter);
    await new Promise<void>(resolve => { server = app.listen(0, '127.0.0.1', resolve); });
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Missing test address');
    base = `http://127.0.0.1:${address.port}`;
  });
  afterAll(async () => { await new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())); });

  for (const route of ['/timeline', '/memory', '/entities/test']) {
    it(`${route} returns structured validation errors`, async () => {
      const response = await fetch(base + route, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' });
      expect(response.status).toBe(400);
      const body = await response.json();
      expect(body.error.code).toBe('VALIDATION_ERROR');
      expect(body.error.message).toEqual(expect.any(String));
    });
  }
  it('retains arbitrary nested metadata', () => {
    const input = { timestamp: 1, type: 'test', metadata: { nested: { values: [1, true, null] } } };
    expect(storeTimelineEventSchema.parse(input)).toEqual(input);
  });
  it('exports JSON Schema using the installed Zod implementation', () => {
    const schema = toJsonSchema(storeTimelineEventSchema);
    expect(schema.$schema).toBe('http://json-schema.org/draft-07/schema#');
    expect(schema.properties.metadata.additionalProperties).toEqual({});
    expect(schema.required).toEqual(expect.arrayContaining(['timestamp', 'type']));
  });
  it('formats safe validation failures and structured error details', () => {
    const result = safeValidate(z.object({ key: z.string() }), { key: 4 });
    expect(result.success).toBe(false);
    expect(result.error).toContain('key:');
    const parsed = z.object({ key: z.string() }).safeParse({ key: 4 });
    if (parsed.success) throw new Error('Expected invalid input');
    expect(errorResponse(parsed.error).details[0].path).toEqual(['key']);
  });
});

