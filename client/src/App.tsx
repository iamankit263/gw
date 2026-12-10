import { useState } from 'react';
import { Login } from './components/Login';
import { clearAccessToken, getAccessToken } from './lib/auth';
import './App.css';

function App() {
  const [accessToken, setAccessToken] = useState<string | null>(() => getAccessToken());

  if (!accessToken) {
    return (
      <section id="center">
        <Login onSuccess={setAccessToken} />
      </section>
    );
  }

  return (
    <section id="center">
      <p>Signed in.</p>
      <button
        type="button"
        onClick={() => {
          clearAccessToken();
          setAccessToken(null);
        }}
      >
        Sign out
      </button>
    </section>
  );
}

export default App;
