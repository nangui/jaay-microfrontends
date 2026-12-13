import { render, screen, userEvent } from '@testing-library/react-native';
import type { AuthService } from '../auth-service';
import { SignInScreen } from '../SignInScreen';
import { session } from '../../testing/fixtures';

const WRONG = 'Téléphone, e-mail ou mot de passe incorrect.';
// The web's text, word for word (apps/web-shell/app/pages/connexion.vue).
const HELD_BACK = 'Trop de tentatives de connexion. Par sécurité, la connexion est suspendue un moment, même avec le bon mot de passe. Réessayez un peu plus tard.';

/** A fake service injected by hand: the screen never sees the API client. */
function fakeAuth(answer: Awaited<ReturnType<AuthService['signIn']>>): AuthService {
  return { signIn: jest.fn(async () => answer) };
}

async function signIn(auth: AuthService, onSignedIn = jest.fn()) {
  const user = userEvent.setup();
  await render(<SignInScreen auth={auth} onSignedIn={onSignedIn} />);
  await user.type(screen.getByLabelText('Téléphone ou e-mail'), 'awa.diop@example.sn');
  await user.type(screen.getByLabelText('Mot de passe'), 'wrong-pass');
  await user.press(screen.getByRole('button', { name: 'Se connecter' }));
  return onSignedIn;
}

test('shows the copy of the mockup', async () => {
  await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} />);
  expect(screen.getByText('Bienvenue sur')).toBeOnTheScreen();
  expect(screen.getByRole('header', { name: 'Jaay' })).toBeOnTheScreen();
  expect(screen.getByText('Pas encore de commerce ? Créez-le sur le web.')).toBeOnTheScreen();
});

test('sends the identifier and the password, then hands over the session', async () => {
  const auth = fakeAuth({ ok: true, data: session });
  const onSignedIn = await signIn(auth);
  expect(auth.signIn).toHaveBeenCalledWith({ login: 'awa.diop@example.sn', password: 'wrong-pass' });
  expect(onSignedIn).toHaveBeenCalledWith(session);
});

test('401: says the credentials are wrong, clears the password and keeps the identifier', async () => {
  const onSignedIn = await signIn(fakeAuth({ ok: false, error: 'bad_credentials' }));
  expect(await screen.findByRole('alert')).toHaveTextContent(WRONG);
  expect(screen.getByLabelText('Mot de passe')).toHaveDisplayValue('');
  expect(screen.getByLabelText('Téléphone ou e-mail')).toHaveDisplayValue('awa.diop@example.sn');
  expect(onSignedIn).not.toHaveBeenCalled();
});

test('429: a polite notice with the web text, not an error, and both fields kept', async () => {
  const onSignedIn = await signIn(fakeAuth({ ok: false, error: 'too_many_attempts' }));
  const notice = await screen.findByRole('status');
  expect(notice).toHaveTextContent(HELD_BACK);
  expect(notice).toHaveProp('accessibilityLiveRegion', 'polite');
  expect(screen.queryByRole('alert')).toBeNull();
  expect(screen.queryByText(WRONG)).toBeNull();
  expect(screen.getByLabelText('Mot de passe')).toHaveDisplayValue('wrong-pass');
  expect(screen.getByLabelText('Téléphone ou e-mail')).toHaveDisplayValue('awa.diop@example.sn');
  expect(onSignedIn).not.toHaveBeenCalled();
});

test('no answer: says Jaay cannot be reached, keeps both fields', async () => {
  await signIn(fakeAuth({ ok: false, error: 'network' }));
  expect(await screen.findByRole('alert')).toHaveTextContent('Impossible de joindre Jaay. Vérifiez votre connexion, puis réessayez.');
  expect(screen.getByLabelText('Mot de passe')).toHaveDisplayValue('wrong-pass');
});

// autoComplete alone: cross-platform, and iOS maps it to its content type (TextInput docs, 0.88).
test('the fields help the keyboard and the password manager', async () => {
  await render(<SignInScreen auth={fakeAuth({ ok: true, data: session })} onSignedIn={jest.fn()} />);
  expect(screen.getByLabelText('Téléphone ou e-mail')).toHaveProp('autoComplete', 'username');
  expect(screen.getByLabelText('Mot de passe')).toHaveProp('autoComplete', 'current-password');
  expect(screen.getByLabelText('Mot de passe')).toHaveProp('secureTextEntry', true);
});
