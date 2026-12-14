import { render, screen, userEvent } from '@testing-library/react-native';
import { TabBar } from '../TabBar';
import { shopModules } from '../../testing/fixtures';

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
