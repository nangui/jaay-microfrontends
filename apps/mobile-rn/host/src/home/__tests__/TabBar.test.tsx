import { render, screen, userEvent } from '@testing-library/react-native';
import { TabBar } from '../TabBar';
import { shopModules } from '../../testing/fixtures';
import { color, space } from '../../theme/tokens';
import { GLASS_BORDER } from '../../ui/GlassSurface';

test('Accueil, then each module in the order given, with the short labels', async () => {
  await render(<TabBar modules={shopModules().reverse()} current="home" onSelect={jest.fn()} />);
  const tabs = screen.getAllByRole('tab');
  ['Accueil', 'Crédit', 'Catalogue', 'Caisse'].forEach((label, i) => expect(tabs[i]).toHaveAccessibleName(label));
});

test('the current tab is selected, the others are not, and pressing one selects it', async () => {
  const onSelect = jest.fn();
  await render(<TabBar modules={shopModules()} current="catalog" onSelect={onSelect} />);
  expect(screen.getByRole('tab', { name: 'Catalogue' })).toBeSelected();
  expect(screen.getByRole('tab', { name: 'Accueil' })).not.toBeSelected();
  await userEvent.setup().press(screen.getByRole('tab', { name: 'Crédit' }));
  expect(onSelect).toHaveBeenCalledWith('credit');
});

test('every tab is a 44 pt touch target at least', async () => {
  await render(<TabBar modules={shopModules()} current="home" onSelect={jest.fn()} />);
  for (const tab of screen.getAllByRole('tab')) expect(tab).toHaveStyle({ minWidth: 44, minHeight: 44 });
});

test('the bar is glass: it blurs what scrolls under it', async () => {
  await render(<TabBar modules={shopModules()} current="home" onSelect={jest.fn()} />);
  expect(await screen.findByTestId('glass blur')).toBeOnTheScreen();
});

test('the current tab is a capsule around icon and label, s1 inside the bar; it stays a native view', async () => {
  await render(<TabBar modules={shopModules()} current="catalog" onSelect={jest.fn()} />);
  const height = space.s7 + space.s4 - 2 * GLASS_BORDER - 2 * space.s1;
  const on = screen.getByRole('tab', { name: 'Catalogue' });
  expect(on).toHaveStyle({ flex: 1, backgroundColor: color.chip, borderRadius: height / 2 });
  // A view without a background may be flattened away by Fabric; given one on selection, Android
  // recreated it without its radius (a square chip). Never flattened, it keeps it.
  expect(on.props.collapsable).toBe(false);
  expect(screen.getByRole('tab', { name: 'Accueil' })).not.toHaveStyle({ backgroundColor: color.chip });
});
