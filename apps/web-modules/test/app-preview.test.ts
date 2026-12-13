import { render } from '@testing-library/vue';
import { afterEach, expect, test } from 'vitest';
import AppPreview from '@jaay/web-kit/AppPreview.vue';
import { mod } from './fixtures.js';

afterEach(() => document.body.replaceChildren());

/** The labels of the preview's tab bar, in order, and which one is active. */
function tabs(container: Element) {
  const spans = [...container.querySelectorAll('.jk-tabbar > span')];
  return { labels: spans.map((s) => s.textContent?.trim()), active: spans.filter((s) => s.classList.contains('on')).map((s) => s.textContent?.trim()) };
}

test('the tab bar shows Accueil then every active module in the shop’s order, as the apps do', () => {
  const { container } = render(AppPreview, {
    props: { modules: [mod('credit', true, 1), mod('till', true, 2), mod('catalog', true, 3)], shopName: 'Boutique Ndiaye' },
  });
  expect(tabs(container)).toEqual({ labels: ['Accueil', 'Crédit', 'Caisse', 'Catalogue'], active: ['Accueil'] });
});

test('the tab bar has no « Plus » and no « Stock »', () => {
  const { container } = render(AppPreview, { props: { modules: [mod('till', true, 1), mod('catalog', true, 2)] } });
  expect(tabs(container).labels).toEqual(['Accueil', 'Caisse', 'Catalogue']);
});
