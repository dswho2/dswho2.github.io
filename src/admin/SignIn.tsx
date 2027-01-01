import { NEW_TOKEN_URL, REPOSITORY } from './repository';

interface SignInProps {
  isBusy: boolean;
  error: string;
  onSignIn(token: string): void;
}

export function SignIn({ isBusy, error, onSignIn }: SignInProps) {
  const submit = (data: FormData) => {
    const token = data.get('token');
    if (typeof token === 'string' && token.trim()) onSignIn(token.trim());
  };
  return (
    <main className="gate">
      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(new FormData(event.currentTarget));
        }}
      >
        <h1>Edit your site</h1>
        <p>Sign in with a GitHub token that can only change this one repository.</p>
        <label className="field">
          <span>GitHub token</span>
          <input name="token" type="password" autoComplete="off" spellCheck={false} required autoFocus />
        </label>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <button className="button" disabled={isBusy}>
          {isBusy ? 'Opening' : 'Sign in'}
        </button>
        <p className="note">
          No token yet?{' '}
          <a href={NEW_TOKEN_URL} target="_blank" rel="noopener noreferrer">
            Make one on GitHub
          </a>
          . Under Repository access, pick “Only select repositories” and then {REPOSITORY.name}. It is forgotten when you
          close this tab.
        </p>
      </form>
    </main>
  );
}
