import { act, render, screen, userEvent } from '@testing-library/react-native';
import { Text } from 'react-native';
import type { ApiClient } from '../../api/client';
import type { HomeService } from '../home-service';
import type { RemoteScreen } from '../RemoteModule';
import { ShopShell } from '../ShopShell';
import { fakeRealtime, shopModules, tillDay, type ShopModule } from '../../testing/fixtures';

const api = { marker: 'the host client' } as unknown as ApiClient;

function fakeHome(modules: ShopModule[]): HomeService {
  return {
    modules: jest.fn(async () => ({ ok: true as const, data: modules })),
    tillToday: jest.fn(async () => ({ ok: true as const, data: tillDay })),
    catalogAlerts: jest.fn(async () => ({ ok: true as const, data: 0 })),
  };
}

/** The remote's screen: shows which client it was given. */
const CatalogScreen: RemoteScreen = ({ api: given }) => <Text>{`catalog with ${(given as unknown as { marker: string }).marker}`}</Text>;

/** A loader the test settles by hand, as the network would. */
function deferredLoader() {
  const pending: { resolve(m: { default: RemoteScreen }): void; reject(e: Error): void }[] = [];
  const load = jest.fn(() => new Promise<{ default: RemoteScreen }>((resolve, reject) => void pending.push({ resolve, reject })));
  return { load, last: () => pending[pending.length - 1]! };
}

async function showShell(modules: ShopModule[], load: jest.Mock) {
  await render(
    <ShopShell
      home={fakeHome(modules)}
      realtime={fakeRealtime()}
      monitor={{ activationToScreen: jest.fn() }}
      clock={{ now: () => 0 }}
      shopName="Boutique Awa Diop"
      login="awa.diop@example.sn"
      onSignOut={jest.fn()}
      remotes={{ api, load: { catalog: load } }}
    />,
  );
  await screen.findByText('Ventes du jour');
}

test('an inactive module is never loaded', async () => {
  const { load } = deferredLoader();
  await showShell(shopModules({ catalog: false }), load);
  expect(screen.queryByRole('tab', { name: 'Catalogue' })).toBeNull();
  expect(load).not.toHaveBeenCalled();
});

test('an active module is loaded only when its tab opens, then gets the host client', async () => {
  const { load, last } = deferredLoader();
  await showShell(shopModules(), load);
  expect(load).not.toHaveBeenCalled();

  await userEvent.setup().press(screen.getByRole('tab', { name: 'Catalogue' }));
  expect(load).toHaveBeenCalledTimes(1);
  expect(screen.getByRole('header', { name: 'Catalogue & stock' })).toBeOnTheScreen();
  expect(screen.getByText('Chargement du module…')).toBeOnTheScreen();

  await act(async () => last().resolve({ default: CatalogScreen }));
  expect(await screen.findByText('catalog with the host client')).toBeOnTheScreen();
  expect(screen.queryByText('Chargement du module…')).toBeNull();
});

test('an unreachable remote shows the error, and « Réessayer » loads it again', async () => {
  const { load, last } = deferredLoader();
  await showShell(shopModules(), load);
  const user = userEvent.setup();
  await user.press(screen.getByRole('tab', { name: 'Catalogue' }));

  jest.spyOn(console, 'error').mockImplementation(() => {});
  await act(async () => last().reject(new Error('Loading script failed')));
  expect(await screen.findByText('Impossible de joindre Jaay')).toBeOnTheScreen();
  expect(screen.getByText('Vérifiez votre connexion, puis réessayez.')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Catalogue & stock' })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Accueil' })).toBeOnTheScreen();

  await user.press(screen.getByRole('button', { name: 'Réessayer' }));
  expect(load).toHaveBeenCalledTimes(2);
  await act(async () => last().resolve({ default: CatalogScreen }));
  expect(await screen.findByText('catalog with the host client')).toBeOnTheScreen();
});

test('a remote that answers without its screen fails inside the boundary, never as a render error', async () => {
  // Seen on the simulator: with the remote down, the federated import resolved to a module without
  // its default export, and React failed on render. Module Federation's `loadRemote` may also give null.
  const { load, last } = deferredLoader();
  await showShell(shopModules(), load);
  const user = userEvent.setup();
  await user.press(screen.getByRole('tab', { name: 'Catalogue' }));
  const errors = jest.spyOn(console, 'error').mockImplementation(() => {});

  for (const [i, answer] of [{}, null].entries()) {
    if (i > 0) await user.press(screen.getByRole('button', { name: 'Réessayer' }));
    await act(async () => last().resolve(answer as never));
    expect(await screen.findByText('Impossible de joindre Jaay')).toBeOnTheScreen();
  }
  expect(load).toHaveBeenCalledTimes(2);
  expect(errors.mock.calls.flat().map(String).join(' ')).not.toMatch(/Element type is invalid|Lazy element/);
});
