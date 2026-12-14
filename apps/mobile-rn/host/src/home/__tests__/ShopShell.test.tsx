import { act, getDefaultNormalizer, render, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo, AppState } from 'react-native';
import { color, motion } from '../../theme/tokens';
import type { HomeService } from '../home-service';
import { ShopShell } from '../ShopShell';
import { fakeRealtime, moduleState, shopModules, tillDay, type ShopModule, type TillDay } from '../../testing/fixtures';

/** A fake service injected by hand: the screens never see the API client. */
function fakeHome(modules: ShopModule[], today: TillDay = tillDay): HomeService {
  return {
    modules: jest.fn(async () => ({ ok: true as const, data: modules })),
    tillToday: jest.fn(async () => ({ ok: true as const, data: today })),
    catalogAlerts: jest.fn(async () => ({ ok: true as const, data: 1 })),
  };
}

const TILE = { name: /^(Caisse|Catalogue & stock|Crédit client)/ };
// The default normalizer turns every whitespace, U+00A0 included, into a plain space: keep them as is.
const EXACT_SPACES = { normalizer: getDefaultNormalizer({ collapseWhitespace: false }) };

let realtime: ReturnType<typeof fakeRealtime>;
let monitor: { activationToScreen: jest.Mock; ignoredMessage: jest.Mock };
/** The phone's clock: 1.2 s after the API sent the module state. */
const clock = { now: () => Date.parse('2026-12-14T10:00:01.200Z') };
beforeEach(() => {
  realtime = fakeRealtime();
  monitor = { activationToScreen: jest.fn(), ignoredMessage: jest.fn() };
});

function shell(home: HomeService, onSignOut = jest.fn()) {
  return <ShopShell home={home} realtime={realtime} monitor={monitor} clock={clock} shopName="Boutique Awa Diop" login="awa.diop@example.sn" onSignOut={onSignOut} />;
}

async function showHome(modules: ShopModule[], today?: TillDay) {
  await render(shell(fakeHome(modules, today)));
  await screen.findByText('Ventes du jour');
}

test('tiles of the active modules and the tab bar, in the order of the shop', async () => {
  await showHome(shopModules());
  expect(screen.getByRole('header', { name: 'Boutique Awa Diop' })).toBeOnTheScreen();

  const tiles = await screen.findAllByRole('button', TILE);
  expect(tiles).toHaveLength(3);
  expect(tiles[0]).toHaveAccessibleName(/^Caisse/);
  expect(tiles[1]).toHaveAccessibleName(/^Catalogue & stock/);
  expect(tiles[2]).toHaveAccessibleName(/^Crédit client/);

  const tabs = screen.getAllByRole('tab');
  expect(tabs).toHaveLength(4);
  ['Accueil', 'Caisse', 'Catalogue', 'Crédit'].forEach((label, i) => expect(tabs[i]).toHaveAccessibleName(label));
  expect(tabs[0]).toBeSelected();
});

test('an inactive module has neither a tile nor a tab', async () => {
  await showHome(shopModules({ catalog: false }));
  expect(await screen.findAllByRole('button', TILE)).toHaveLength(2);
  expect(screen.queryByText('Catalogue & stock')).toBeNull();
  expect(screen.queryByRole('tab', { name: 'Catalogue' })).toBeNull();
  expect(screen.getAllByRole('tab')).toHaveLength(3);
});

test('no price anywhere: purchase happens on the web only', async () => {
  await showHome(shopModules());
  await screen.findAllByRole('button', TILE);
  // Crédit client costs 5 000 FCFA a month (7,62 € charged), Catalogue & stock 3 000 (4,57 €).
  for (const price of [/(^|\D)5[\s\u00a0\u202f]?000(\D|$)/, /(^|\D)3[\s\u00a0\u202f]?000(\D|$)/, /7,62|762/, /4,57|457/, /€/, /FCFA \/ mois/, /par mois/]) {
    expect(screen.queryByText(price)).toBeNull();
  }
});

test("today's sales, with yesterday's amount and the count on the till tile", async () => {
  await showHome(shopModules());
  expect(screen.getByText(/^48\u00a0500/, EXACT_SPACES)).toBeOnTheScreen();
  expect(screen.getByText(/^Hier\s:\s41\u00a0200\sFCFA$/, EXACT_SPACES)).toBeOnTheScreen();
  expect(screen.getByText('23 ventes')).toBeOnTheScreen();
});

test('yesterday is hidden when it sold nothing', async () => {
  await showHome(shopModules(), { totalFcfa: 0, count: 0, yesterdayTotalFcfa: 0 });
  expect(screen.queryByText(/^Hier/)).toBeNull();
  expect(screen.getByText('Aucune vente')).toBeOnTheScreen();
});

test('one sale is singular', async () => {
  await showHome(shopModules(), { totalFcfa: 1500, count: 1, yesterdayTotalFcfa: 0 });
  expect(screen.getByText('1 vente')).toBeOnTheScreen();
  expect(screen.getByText(/^1\u00a0500/, EXACT_SPACES)).toBeOnTheScreen();
});

async function showShell(home: HomeService, onSignOut = jest.fn()) {
  await render(shell(home, onSignOut));
  return onSignOut;
}

test('the header shows the date only, then the shop', async () => {
  await showHome(shopModules());
  const today = new Date();
  const day = ['Dimanche', 'Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi'][today.getDay()]!;
  expect(screen.getByText(new RegExp(`^${day} ${today.getDate()} `))).toBeOnTheScreen();
});

test('the tiles say what waits: catalog alerts, the credit ledger', async () => {
  const home = fakeHome(shopModules({ credit: true }));
  await showShell(home);
  expect(await screen.findByText('1 alerte')).toBeOnTheScreen();
  expect(screen.getByText('Carnet des dettes')).toBeOnTheScreen();

  jest.mocked(home.catalogAlerts).mockResolvedValue({ ok: true, data: 0 });
  await act(() => fireForeground());
  expect(await screen.findByText('À jour')).toBeOnTheScreen();
  jest.mocked(home.catalogAlerts).mockResolvedValue({ ok: true, data: 3 });
  await act(() => fireForeground());
  expect(await screen.findByText('3 alertes')).toBeOnTheScreen();
});

test('a call that fails says « Indisponible » where its number would be', async () => {
  const home = fakeHome(shopModules());
  jest.mocked(home.tillToday).mockResolvedValue({ ok: false, error: 'network' });
  jest.mocked(home.catalogAlerts).mockResolvedValue({ ok: false, error: 'internal' });
  await showShell(home);
  expect(await screen.findAllByText('Indisponible')).toHaveLength(3);
  expect(screen.getByText('Ventes du jour')).toBeOnTheScreen();
});

test('no till, no day sales card', async () => {
  const home = fakeHome(shopModules({ till: false }));
  await showShell(home);
  expect(await screen.findAllByRole('button', TILE)).toHaveLength(2);
  expect(screen.queryByText('Ventes du jour')).toBeNull();
  expect(home.tillToday).not.toHaveBeenCalled();
});

test('no active module: says so, and that modules are chosen on the web', async () => {
  await showShell(fakeHome(shopModules({ till: false, catalog: false, credit: false })));
  expect(await screen.findByText('Aucun module actif')).toBeOnTheScreen();
  expect(screen.getByText('Les modules de votre commerce se choisissent sur le web.')).toBeOnTheScreen();
  expect(screen.getAllByRole('tab')).toHaveLength(1);
});

test('API unreachable: a full screen with « Réessayer », which loads again', async () => {
  const home = fakeHome(shopModules());
  jest.mocked(home.modules).mockResolvedValueOnce({ ok: false, error: 'network' });
  await showShell(home);
  expect(await screen.findByText('Impossible de joindre Jaay')).toBeOnTheScreen();
  expect(screen.getByText('Vérifiez votre connexion, puis réessayez.')).toBeOnTheScreen();
  await userEvent.setup().press(screen.getByRole('button', { name: 'Réessayer' }));
  expect(await screen.findByText('Ventes du jour')).toBeOnTheScreen();
});

test('loads again when the app comes back to the foreground, and on pull to refresh', async () => {
  const home = fakeHome(shopModules());
  await showShell(home);
  await screen.findByText('Ventes du jour');
  await act(() => fireForeground());
  expect(home.modules).toHaveBeenCalledTimes(2);
  await act(() => screen.getByTestId('home').props.refreshControl.props.onRefresh());
  expect(home.modules).toHaveBeenCalledTimes(3);
});

test('a placeholder while loading', async () => {
  const home = fakeHome(shopModules());
  jest.mocked(home.modules).mockReturnValueOnce(new Promise(() => {}));
  await showShell(home);
  expect(screen.getByTestId('home-loading')).toBeOnTheScreen();
});

test('« Compte » opens a sheet with the login and « Se déconnecter »', async () => {
  const onSignOut = await showShell(fakeHome(shopModules()));
  const user = userEvent.setup();
  await user.press(await screen.findByRole('button', { name: 'Compte' }));
  expect(screen.getByText('awa.diop@example.sn')).toBeOnTheScreen();
  await user.press(screen.getByRole('button', { name: 'Se déconnecter' }));
  expect(onSignOut).toHaveBeenCalledTimes(1);
});

test('a tile or a tab opens its module', async () => {
  await showHome(shopModules());
  const user = userEvent.setup();
  await user.press(screen.getByRole('tab', { name: 'Catalogue' }));
  expect(screen.getByRole('tab', { name: 'Catalogue' })).toBeSelected();
  expect(screen.getByRole('header', { name: 'Catalogue & stock' })).toBeOnTheScreen();
  await user.press(screen.getByRole('tab', { name: 'Accueil' }));
  await user.press(await screen.findByRole('button', { name: /^Caisse/ }));
  expect(screen.getByRole('tab', { name: 'Caisse' })).toBeSelected();
});

test('a module activated live gets its tile and its tab; the delay from the API to the screen is measured', async () => {
  const home = fakeHome(shopModules({ credit: false }));
  await showShell(home);
  expect(await screen.findAllByRole('button', TILE)).toHaveLength(2);
  expect(realtime.start).toHaveBeenCalledTimes(1);

  await act(() => realtime.push(moduleState(shopModules({ credit: true }))));
  expect(screen.getByRole('button', { name: /^Crédit client/ })).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Crédit' })).toBeOnTheScreen();
  expect(monitor.activationToScreen).toHaveBeenCalledWith(1200);
  // The new tile gets its numbers like the others.
  expect(home.modules).toHaveBeenCalledTimes(1);
});

test('a module deactivated live loses its tile and its tab; nothing is measured', async () => {
  await showHome(shopModules());
  await act(() => realtime.push(moduleState(shopModules({ catalog: false }))));
  expect(screen.queryByRole('button', { name: /^Catalogue & stock/ })).toBeNull();
  expect(screen.queryByRole('tab', { name: 'Catalogue' })).toBeNull();
  expect(monitor.activationToScreen).not.toHaveBeenCalled();
});

test('the first live state matching the HTTP one changes nothing and measures nothing', async () => {
  await showHome(shopModules());
  await act(() => realtime.push(moduleState(shopModules())));
  expect(screen.getAllByRole('tab')).toHaveLength(4);
  expect(monitor.activationToScreen).not.toHaveBeenCalled();
});

test('an HTTP answer older than a live state is dropped', async () => {
  const home = fakeHome(shopModules());
  let answer!: (value: Awaited<ReturnType<HomeService['modules']>>) => void;
  jest.mocked(home.modules).mockReturnValueOnce(new Promise((resolve) => { answer = resolve; }));
  await showShell(home);
  await act(() => realtime.push(moduleState(shopModules({ catalog: false }))));
  await act(async () => answer({ ok: true, data: shopModules() }));
  expect(screen.queryByRole('tab', { name: 'Catalogue' })).toBeNull();
});

test('back in the foreground, the live connection is resumed; leaving the shop stops it', async () => {
  const view = await render(shell(fakeHome(shopModules())));
  await screen.findByText('Ventes du jour');
  await act(() => fireForeground());
  expect(realtime.resume).toHaveBeenCalledTimes(1);
  await view.unmount();
  expect(realtime.stop).toHaveBeenCalledTimes(1);
});

describe('a module arriving live', () => {
  async function arrive() {
    await showHome(shopModules({ credit: false }));
    await act(() => realtime.push(moduleState(shopModules({ credit: true }))));
  }

  test('its tile pops in with the green halo and « nouveau »; its tab pops in with a dot', async () => {
    await arrive();
    const tile = screen.getByTestId('tile credit');
    expect(tile).toHaveStyle({ shadowColor: color.accent });
    expect(screen.getByText('nouveau')).toBeOnTheScreen();
    expect(screen.getByTestId('pop tile credit')).toHaveStyle({ opacity: 0 });
    expect(screen.getByTestId('pop tab credit')).toHaveStyle({ opacity: 0 });
    expect(screen.getByTestId('dot credit')).toHaveStyle({ backgroundColor: color.accent2 });
    // The others stay as they were.
    expect(screen.getByTestId('tile till')).not.toHaveStyle({ shadowColor: color.accent });
    expect(screen.queryByTestId('dot till')).toBeNull();
  });

  test('the banner says it is available, then leaves after the toast dwell', async () => {
    jest.useFakeTimers();
    try {
      await arrive();
      expect(screen.getByText('Crédit client est disponible.')).toBeOnTheScreen();
      await act(() => jest.advanceTimersByTimeAsync(motion.toast.dwellMs + motion.slide.durationMs));
      expect(screen.queryByText('Crédit client est disponible.')).toBeNull();
    } finally {
      jest.useRealTimers();
    }
  });

  test('nothing moves when the phone asks for less motion; the halo, badge, dot and banner stay', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(true);
    await arrive();
    expect(screen.getByTestId('pop tile credit')).toHaveStyle({ opacity: 1 });
    expect(screen.getByTestId('pop tab credit')).toHaveStyle({ opacity: 1 });
    expect(screen.getByText('nouveau')).toBeOnTheScreen();
    expect(screen.getByTestId('dot credit')).toBeOnTheScreen();
    expect(screen.getByText('Crédit client est disponible.')).toBeOnTheScreen();
  });

  test('opened once, it is no longer new', async () => {
    await arrive();
    const user = userEvent.setup();
    await user.press(screen.getByRole('tab', { name: 'Crédit' }));
    await user.press(screen.getByRole('tab', { name: 'Accueil' }));
    expect(await screen.findByTestId('tile credit')).not.toHaveStyle({ shadowColor: color.accent });
    expect(screen.queryByText('nouveau')).toBeNull();
    expect(screen.queryByTestId('dot credit')).toBeNull();
  });
});

test('a module deactivated while its tab is open says so, and « Retour à l\'accueil » goes home', async () => {
  await showHome(shopModules({ credit: true }));
  const user = userEvent.setup();
  await user.press(screen.getByRole('tab', { name: 'Crédit' }));
  await act(() => realtime.push(moduleState(shopModules({ credit: false }))));
  expect(screen.getByRole('header', { name: 'Crédit client' })).toBeOnTheScreen();
  expect(screen.getByText("Ce module n'est plus actif")).toBeOnTheScreen();
  expect(screen.getByText('Il a été désactivé pour votre commerce. Vos données sont conservées.')).toBeOnTheScreen();
  expect(screen.queryByRole('tab', { name: 'Crédit' })).toBeNull();
  await user.press(screen.getByRole('button', { name: "Retour à l'accueil" }));
  expect(await screen.findByText('Ventes du jour')).toBeOnTheScreen();
  expect(screen.getByRole('tab', { name: 'Accueil' })).toBeSelected();
});

/** The app comes back to the foreground: the listener given to AppState hears « active ». */
function fireForeground() {
  const calls = jest.mocked(AppState.addEventListener).mock.calls;
  const listener = calls[calls.length - 1]![1] as (state: string) => void;
  listener('active');
}
