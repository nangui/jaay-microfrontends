import { expect, test } from 'vitest';
import { withoutHostRules } from '../app/utils/host-import-map.js';

const host = { vue: 'http://localhost:3001/federation/vue.abc.js' };

test('drops the rules the host already declares, top level and scoped, and keeps the rest', () => {
  const map = withoutHostRules(
    {
      imports: { vue: '/federation/vue.abc.js', 'modules/./ModulesPage': 'http://localhost:4201/ModulesPage.js' },
      scopes: { 'http://localhost:4201/': { vue: 'http://localhost:3001/federation/vue.abc.js' } },
    },
    host,
    'http://localhost:3001/espace'
  );
  expect(map).toEqual({ imports: { 'modules/./ModulesPage': 'http://localhost:4201/ModulesPage.js' }, scopes: {} });
});

test('keeps a rule that points "vue" elsewhere, so the browser still reports the conflict', () => {
  const imports = { vue: 'http://localhost:4201/vue.abc.js' };
  expect(withoutHostRules({ imports }, host, 'http://localhost:3001/')).toEqual({ imports, scopes: {} });
});
