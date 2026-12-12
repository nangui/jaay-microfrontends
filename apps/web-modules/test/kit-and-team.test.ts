import createClient from 'openapi-fetch';
import { render, screen, waitFor } from '@testing-library/vue';
import { afterEach, expect, test } from 'vitest';
import type { paths } from '@jaay/contract/schema';
import { formatFcfa } from '@jaay/web-kit/format.js';
import TeamPanel from '../src/team-panel.js';

afterEach(() => document.body.replaceChildren());

test('the kit formats odd amounts as money: no "-0", "NaN" or exponent', () => {
  expect(formatFcfa(184500)).toBe('184 500');
  expect(formatFcfa(-0.4)).toBe('0');
  expect(formatFcfa(Number.NaN)).toBe('0');
  expect(formatFcfa(1e21)).toBe('1 000 000 000 000 000 000 000');
});

test('the team list says so when the network fails, instead of loading forever', async () => {
  const api = createClient<paths>({ baseUrl: 'http://api.test', fetch: async () => { throw new TypeError('Failed to fetch'); } });
  render(TeamPanel, { props: { api } });
  await waitFor(() => expect(screen.getByRole('alert').textContent).toContain('L’équipe n’a pas pu être chargée.'));
  expect(screen.queryByText('Chargement…')).toBeNull();
});
