import { act, render, screen, userEvent } from '@testing-library/react-native';
import { AccessibilityInfo, DeviceEventEmitter, Linking, TextInput } from 'react-native';
import type { AuthService } from '../auth-service';
import { SignInScreen } from '../SignInScreen';
import { session } from '../../testing/fixtures';
import { color } from '../../theme/tokens';

const WRONG = 'Téléphone, e-mail ou mot de passe incorrect.';
// The web's text, word for word (apps/web-shell/app/pages/connexion.vue).
const HELD_BACK = 'Trop de tentatives de connexion. Par sécurité, la connexion est suspendue un moment, même avec le bon mot de passe. Réessayez un peu plus tard.';

type Answer = Awaited<ReturnType<AuthService['signIn']>>;

/** A fake service injected by hand: the screen never sees the API client. */
function fakeAuth(answer: Answer): AuthService {
  return { signIn: jest.fn(async () => answer) };
}

/** What happened, in order: which field took the focus, what was said aloud. */
let events: string[];
beforeEach(() => {
  events = [];
  jest.spyOn(TextInput.prototype as unknown as { focus(): void }, 'focus').mockImplementation(function (this: { props: { accessibilityLabel?: string } }) {
    events.push(`focus ${this.props.accessibilityLabel}`);
  });
  jest.mocked(AccessibilityInfo.announceForAccessibility).mockImplementation((text) => void events.push(`announce ${text}`));
});
afterEach(() => jest.restoreAllMocks());

async function signIn(auth: AuthService, onSignedIn = jest.fn()) {
  const user = userEvent.setup();
  await render(<SignInScreen auth={auth} onSignedIn={onSignedIn} />);
  await user.type(screen.getByLabelText('Téléphone ou e-mail'), 'awa.diop@example.sn');
  await user.type(screen.getByLabelText('Mot de passe'), 'wrong-pass');
  await user.press(screen.getByRole('button', { name: 'Se connecter' }));
  return { onSignedIn, user };
}

/** The pill around a field: its border says rest, focus or error. */
const pill = (label: string) => screen.getByTestId(`field ${label}`);

test('shows the copy of the mockup', async () => {
  await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} />);
  expect(screen.getByText('Bienvenue sur')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Jaay' })).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'La caisse et le carnet de votre boutique.' })).toBeOnTheScreen();
  expect(screen.getByText('Pas encore de commerce ?')).toBeOnTheScreen();
});

test('« Créez-le sur le web. » is a link to the web app', async () => {
  jest.mocked(Linking.openURL).mockResolvedValue(undefined);
  const user = userEvent.setup();
  await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} />);
  await user.press(screen.getByRole('link', { name: 'Créez-le sur le web.' }));
  expect(Linking.openURL).toHaveBeenCalledWith('http://localhost:3001');
});

test('sends the identifier and the password, then hands over the session', async () => {
  const auth = fakeAuth({ ok: true, data: session });
  const { onSignedIn } = await signIn(auth);
  expect(auth.signIn).toHaveBeenCalledWith({ login: 'awa.diop@example.sn', password: 'wrong-pass' });
  expect(onSignedIn).toHaveBeenCalledWith(session);
});

test('while it sends: « Connexion… », busy, and a second press sends nothing', async () => {
  let answer!: (value: Answer) => void;
  const auth: AuthService = { signIn: jest.fn(() => new Promise<Answer>((resolve) => (answer = resolve))) };
  const { user } = await signIn(auth);
  const button = screen.getByRole('button', { name: 'Connexion…' });
  expect(button).toBeBusy();
  expect(button).toBeDisabled();
  await user.press(button);
  expect(auth.signIn).toHaveBeenCalledTimes(1);
  await act(async () => answer({ ok: false, error: 'network' }));
  expect(screen.getByRole('button', { name: 'Se connecter' })).toBeOnTheScreen();
});

test('401: says so, clears the password, focuses it, then announces the error on iOS', async () => {
  const { onSignedIn } = await signIn(fakeAuth({ ok: false, error: 'bad_credentials' }));
  const alert = await screen.findByRole('alert');
  expect(alert).toHaveTextContent(WRONG);
  expect(alert).toHaveProp('accessibilityLiveRegion', 'assertive');
  expect(screen.getByLabelText('Mot de passe')).toHaveDisplayValue('');
  expect(screen.getByLabelText('Téléphone ou e-mail')).toHaveDisplayValue('awa.diop@example.sn');
  expect(events.slice(-2)).toEqual(['focus Mot de passe', `announce ${WRONG}`]);
  expect(onSignedIn).not.toHaveBeenCalled();
});

test('401: both fields turn red until either one is edited; the message stays until the next try', async () => {
  const { user } = await signIn(fakeAuth({ ok: false, error: 'bad_credentials' }));
  await screen.findByRole('alert');
  expect(pill('Téléphone ou e-mail')).toHaveStyle({ borderColor: color.danger, borderWidth: 2 });
  expect(pill('Mot de passe')).toHaveStyle({ borderColor: color.danger, borderWidth: 2 });
  await user.type(screen.getByLabelText('Mot de passe'), 'x');
  expect(pill('Téléphone ou e-mail')).not.toHaveStyle({ borderColor: color.danger });
  expect(pill('Mot de passe')).not.toHaveStyle({ borderColor: color.danger });
  expect(screen.getByRole('alert')).toHaveTextContent(WRONG);
});

test('a focused field has a 2px ink border on the card color; at rest, 1px muted on chip', async () => {
  await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} />);
  expect(pill('Mot de passe')).toHaveStyle({ borderColor: color.muted, borderWidth: 1, backgroundColor: color.chip });
  await act(async () => screen.getByLabelText('Mot de passe').props.onFocus());
  expect(pill('Mot de passe')).toHaveStyle({ borderColor: color.ink, borderWidth: 2, backgroundColor: color.card });
});

test('429: a polite notice with the web text, not an error, and both fields kept and neutral', async () => {
  const { onSignedIn } = await signIn(fakeAuth({ ok: false, error: 'too_many_attempts' }));
  const notice = await screen.findByRole('status');
  expect(notice).toHaveTextContent(HELD_BACK);
  expect(notice).toHaveProp('accessibilityLiveRegion', 'polite');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.getByLabelText('Mot de passe')).toHaveDisplayValue('wrong-pass');
  expect(screen.getByLabelText('Téléphone ou e-mail')).toHaveDisplayValue('awa.diop@example.sn');
  expect(pill('Mot de passe')).not.toHaveStyle({ borderColor: color.danger });
  expect(onSignedIn).not.toHaveBeenCalled();
});

test('no answer: says Jaay cannot be reached, keeps both fields and leaves them neutral', async () => {
  await signIn(fakeAuth({ ok: false, error: 'network' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de joindre Jaay. Vérifiez votre connexion, puis réessayez.');
  expect(screen.getByLabelText('Mot de passe')).toHaveDisplayValue('wrong-pass');
  expect(pill('Téléphone ou e-mail')).not.toHaveStyle({ borderColor: color.danger });
});

// autoComplete alone: cross-platform, and iOS maps it to its content type (TextInput docs, 0.88).
test('the fields help the keyboard and the password manager', async () => {
  await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} />);
  expect(screen.getByLabelText('Téléphone ou e-mail')).toHaveProp('autoComplete', 'username');
  expect(screen.getByLabelText('Mot de passe')).toHaveProp('autoComplete', 'current-password');
  expect(screen.getByLabelText('Mot de passe')).toHaveProp('secureTextEntry', true);
});

describe('the clay bubbles', () => {
  test('pop in on the first sign-in screen of a launch', async () => {
    await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} entrance />);
    expect(screen.getByTestId('bubble 0')).toHaveStyle({ opacity: 0 });
  });

  test('are already in place otherwise (after a sign-out)', async () => {
    await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} />);
    expect(screen.getByTestId('bubble 0')).toHaveStyle({ opacity: 1 });
  });

  test('do not move when the phone asks for less motion', async () => {
    jest.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValueOnce(true);
    await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} entrance />);
    expect(await screen.findByTestId('bubble 0')).toHaveStyle({ opacity: 1 });
  });

  test('step aside with the tagline while the keyboard is open', async () => {
    await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} />);
    const show = { duration: 250, easing: 'keyboard', endCoordinates: { height: 300, screenX: 0, screenY: 500, width: 390 } };
    await act(async () => void DeviceEventEmitter.emit('keyboardWillShow', show));
    expect(screen.getByTestId('bubbles')).toHaveStyle({ height: 0 });
    expect(screen.queryByText('La caisse et le carnet de votre boutique.')).toBeNull();
    expect(screen.getByRole('header', { name: 'Jaay' })).toBeOnTheScreen();
    await act(async () => void DeviceEventEmitter.emit('keyboardWillHide', { ...show, endCoordinates: { ...show.endCoordinates, height: 0 } }));
    expect(screen.getByText('La caisse et le carnet de votre boutique.')).toBeOnTheScreen();
  });
});
