import { isAxiosError } from 'axios';
import { useState, type FormEvent } from 'react';
import { useLogin } from '../api/generated/auth/auth';
import { setAccessToken } from '../lib/auth';
import './Login.css';

interface LoginProps {
  onSuccess: (accessToken: string) => void;
}

function getErrorMessage(error: unknown): string {
  if (isAxiosError<{ message?: string }>(error)) {
    return error.response?.data?.message ?? error.message;
  }
  return 'Login failed';
}

export function Login({ onSuccess }: LoginProps) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const { mutate, isPending, isError, error } = useLogin({
    mutation: {
      onSuccess: (data) => {
        setAccessToken(data.accessToken);
        onSuccess(data.accessToken);
      },
    },
  });

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    mutate({ data: { email, password } });
  }

  return (
    <form className="login-form" onSubmit={handleSubmit}>
      <h1>Sign in</h1>

      <label className="login-field">
        Email
        <input
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          required
        />
      </label>

      <label className="login-field">
        Password
        <input
          type="password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="current-password"
          required
        />
      </label>

      {isError && <p className="login-error">{getErrorMessage(error)}</p>}

      <button type="submit" disabled={isPending}>
        {isPending ? 'Signing in…' : 'Sign in'}
      </button>
    </form>
  );
}
