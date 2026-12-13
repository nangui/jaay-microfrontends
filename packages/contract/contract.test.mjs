import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { Validator } from '@seriousme/openapi-schema-validator';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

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
  const open = new Set(['/health', '/auth/signup', '/auth/login', '/auth/refresh', '/auth/logout', '/webhooks/polar']);
  for (const { path, method, op } of operations()) {
    const security = op.security ?? spec.security;
    if (open.has(path)) assert.deepEqual(op.security, [], `${path} should be open`);
    else assert.deepEqual(security, [{ bearer: [] }], `${method.toUpperCase()} ${path} should require a token`);
  }
});

// Shared examples, read by the Flutter and KMP tests: each must stay valid against the contract.
const fixtures = new URL('./fixtures/', import.meta.url);
const ajv = new Ajv2020({ strict: false, allErrors: true });
addFormats(ajv);
ajv.addSchema(spec, 'openapi.json');
const schema = (name) => ajv.compile({ $ref: `openapi.json#/components/schemas/${name}` });
const fixtureFiles = () => readdirSync(fixtures).filter((f) => f.endsWith('.json'));

test('the shared examples cover the schemas the mobile apps decode', () => {
  const names = fixtureFiles().map((f) => f.replace(/\.json$/, ''));
  for (const name of ['Session', 'User', 'ShopModule', 'RealtimeMessage', 'Product', 'Sale', 'TillDay', 'CreditAccount', 'CreditEntry']) assert.ok(names.includes(name), `no fixtures/${name}.json`);
});

test('every example is named after a schema and is valid against it', () => {
  for (const file of fixtureFiles()) {
    const name = file.replace(/\.json$/, '');
    assert.ok(spec.components.schemas[name], `${file} does not match a schema`);
    const validate = schema(name);
    const example = JSON.parse(readFileSync(new URL(file, fixtures), 'utf8'));
    assert.ok(validate(example), `${file}: ${JSON.stringify(validate.errors, null, 2)}`);
  }
});

test('a realtime message without its version is refused', () => {
  const validate = schema('RealtimeMessage');
  const message = { type: 'modules.changed', shopId: '7d4f2c1e-9b3a-4e8d-a6f5-2c1b0e9d8a7f', modules: [], emittedAt: '2026-12-13T09:30:00Z' };
  assert.equal(validate(message), false);
  assert.equal(validate({ ...message, v: 1 }), true);
});

test('an out_of_stock error names the product short of stock', () => {
  const validate = schema('Error');
  const error = { code: 'out_of_stock', message: 'Not enough stock' };
  assert.equal(validate({ error: { ...error, productId: '3b9e6f2a-1c4d-4e7f-8a2b-5d6c7e8f9a0b' } }), true);
  assert.equal(validate({ error: { ...error, productId: 'riz' } }), false);
});
