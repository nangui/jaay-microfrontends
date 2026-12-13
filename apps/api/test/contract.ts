// Checks a response against the hand-written contract (packages/contract/openapi.yaml).
// openapi-backend checks definitions against OpenAPI 3.0 only, so it gets the parsed document in
// quick mode; the 3.1 validity of the contract is tested in packages/contract.
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import OpenAPIBackend from 'openapi-backend';
import { expect } from 'vitest';
import { parse } from 'yaml';

const file = createRequire(import.meta.url).resolve('@jaay/contract/openapi.yaml');
const api = new OpenAPIBackend({ definition: parse(readFileSync(file, 'utf8')), quick: true });
const ready = api.init();

interface Response {
  statusCode: number;
  body: string;
}

export async function expectContract(res: Response, operationId: string): Promise<void> {
  await ready;
  const operation = api.getOperation(operationId);
  expect(operation, `unknown operation ${operationId}`).toBeTruthy();
  expect(Object.keys(operation!.responses ?? {}), `${operationId} does not declare ${res.statusCode}`).toContain(
    String(res.statusCode)
  );
  // No content: nothing to validate, only that there is none.
  if (res.statusCode === 204) return expect(res.body).toBe('');
  const body = res.body ? JSON.parse(res.body) : undefined;
  const result = api.validateResponse(body, operationId, res.statusCode);
  expect(result.errors ?? [], `${operationId} ${res.statusCode} breaks the contract`).toEqual([]);
}
