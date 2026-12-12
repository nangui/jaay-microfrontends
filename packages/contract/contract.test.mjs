import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { Validator } from '@seriousme/openapi-schema-validator';

const file = fileURLToPath(new URL('./openapi.yaml', import.meta.url));
const validator = new Validator();
const result = await validator.validate(file);
const spec = validator.specification;
const operations = () =>
  Object.entries(spec.paths ?? {}).flatMap(([path, item]) =>
    ['get', 'post', 'put', 'patch', 'delete'].filter((m) => item[m]).map((m) => ({ path, method: m, op: item[m] }))
  );

test('the contract is a valid OpenAPI 3.1 document', () => {
  assert.equal(result.valid, true, JSON.stringify(result.errors, null, 2));
  assert.match(spec.openapi, /^3\.1\./);
});

test('every operation has an operationId, unique across the contract', () => {
  const ids = operations().map(({ path, method, op }) => {
    assert.ok(op.operationId, `${method.toUpperCase()} ${path} has no operationId`);
    return op.operationId;
  });
  assert.equal(new Set(ids).size, ids.length);
});

test('every 4xx and 5xx response uses the shared Error body', () => {
  for (const { path, method, op } of operations()) {
    for (const [status, response] of Object.entries(op.responses ?? {})) {
      if (!/^[45]/.test(status)) continue;
      const ref = response.$ref ?? response.content?.['application/json']?.schema?.$ref;
      assert.ok(
        ref === '#/components/schemas/Error' || ref?.startsWith('#/components/responses/'),
        `${method.toUpperCase()} ${path} ${status} does not use Error`
      );
    }
  }
});

test('everything but health, auth and the Polar webhook requires a bearer token', () => {
  const open = new Set(['/health', '/auth/signup', '/auth/login', '/webhooks/polar']);
  for (const { path, method, op } of operations()) {
    const security = op.security ?? spec.security;
    if (open.has(path)) assert.deepEqual(op.security, [], `${path} should be open`);
    else assert.deepEqual(security, [{ bearer: [] }], `${method.toUpperCase()} ${path} should require a token`);
  }
});
