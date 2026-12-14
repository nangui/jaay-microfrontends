import { StyleSheet } from 'react-native';
import { getDefaultNormalizer, render, screen } from '@testing-library/react-native';
import { family } from '../../ui/fonts';
import { HomeScreen } from '../HomeScreen';
import { radius, radiusDerived, inner, size, space } from '../../theme/tokens';
import { hero } from '../../ui/styles';
import { shopModules, tillDay } from '../../testing/fixtures';

// Nested radii (docs/design/tokens.md « Rayons imbriqués »): a child in its container's corner
// takes the container's radius minus the gap.
function home(fresh: Array<'till' | 'catalog' | 'credit'> = []) {
  return render(
    <HomeScreen
      state={{ status: 'ready', modules: shopModules({ credit: true }), till: { ok: true, data: tillDay }, alerts: { ok: true, data: 1 } }}
      refreshing={false} shopName="Boutique Ndiaye" bottomSpace={0} fresh={fresh} reduced
      onRefresh={jest.fn()} onRetry={jest.fn()} onOpen={jest.fn()} onAccount={jest.fn()}
    />,
  );
}
const flat = (el: { props: { style?: unknown } }) => StyleSheet.flatten(el.props.style as never) ?? {};

test('a tile is r-lg like the hero, and its icon chip shares the corner s4 inside: tile-ico', async () => {
  await home();
  const tile = screen.getByTestId('tile till');
  expect(tile).toHaveStyle({ borderRadius: radius.rLg, padding: space.s4 });
  expect(screen.getByTestId('tile till icon')).toHaveStyle({ borderRadius: radiusDerived.tileIco });
});

test('the hero has s4 all round, and « Hier » sits in its corner: 20 tall, inner(r-lg, s4)', async () => {
  await home();
  expect(StyleSheet.flatten(hero.card)).toMatchObject({ borderRadius: radius.rLg, padding: space.s4 });
  expect(hero.card).not.toHaveProperty('paddingLeft');
  const chip = flat(screen.getByText(/^Hier/));
  expect(chip).toMatchObject({ lineHeight: 20, borderRadius: inner(radius.rLg, space.s4) });
});

test('« nouveau » sits s2 from the tile corner, 20 tall, with the radius of that corner', async () => {
  await home(['credit']);
  expect(flat(screen.getByText('nouveau'))).toMatchObject({ top: space.s2, right: space.s2, lineHeight: 20, borderRadius: inner(radius.rLg, space.s2) });
});

test('« Compte » is a 44 pt target', async () => {
  await home();
  expect(screen.getByRole('button', { name: 'Compte' })).toHaveStyle({ minHeight: size.target });
});

test('the day total and « Hier » read as amounts: mono digits, separators in the body font', async () => {
  await home();
  const exact = { normalizer: getDefaultNormalizer({ trim: false, collapseWhitespace: false }) };
  // tillDay: 48 500 today, 41 200 yesterday. Every space is in the body font, as a mono space is a
  // full digit wide: « 48 500 FCFA » has 2, « Hier : 41 200 FCFA » has 4.
  const seps = screen.getAllByText('\u00a0', exact);
  expect(seps).toHaveLength(6);
  for (const sep of seps) expect(sep).toHaveStyle({ fontFamily: family.body });
  expect(screen.getByText(/^Hier/)).toHaveStyle({ fontFamily: family.num });
  expect(screen.getByText(/^Hier/)).toHaveTextContent('Hier\u00a0:\u00a041\u00a0200\u00a0FCFA', exact);
});
