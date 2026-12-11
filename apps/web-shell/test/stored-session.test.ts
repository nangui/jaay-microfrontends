import { expect, test } from 'vitest';
import { readSession } from '../app/utils/stored-session.js';

const good = { token: 't', user: { id: 'u1', role: 'manager', shopId: 's1', shopName: 'Boutique', login: '+221771234567' } };

test('a stored session is used only when it has a token and a user', () => {
  expect(readSession(JSON.stringify(good))).toEqual(good);
  for (const raw of [null, '', 'not json', 'null', '"str"', '{}', '{"token":"x"}', '{"token":"x","user":null}', '{"token":1,"user":{}}']) {
    expect(readSession(raw)).toBeNull();
  }
});
