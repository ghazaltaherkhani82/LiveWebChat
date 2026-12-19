import { useState, useEffect } from 'react';
import Auth from './Auth';
import Chat from './Chat';
import './App.css';

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('chat_token'));
  const [username, setUsername] = useState(() => localStorage.getItem('chat_username'));
  const [theme, setTheme] = useState(() => localStorage.getItem('nugin_theme') || 'dark');

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme);
    localStorage.setItem('nugin_theme', theme);
  }, [theme]);

  const toggleTheme = () => {
    setTheme((prev) => (prev === 'dark' ? 'light' : 'dark'));
  };

  const handleAuthSuccess = (newToken, newUsername) => {
    setToken(newToken);
    setUsername(newUsername);
  };

  const handleLogout = () => {
    localStorage.removeItem('chat_token');
    localStorage.removeItem('chat_username');
    setToken(null);
    setUsername(null);
  };

  if (!token || !username) {
    return <Auth onAuthSuccess={handleAuthSuccess} theme={theme} onToggleTheme={toggleTheme} />;
  }

  return (
    <Chat
      token={token}
      username={username}
      onLogout={handleLogout}
      theme={theme}
      onToggleTheme={toggleTheme}
    />
  );
}

export default App;
