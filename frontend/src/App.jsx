import { useState } from 'react';
import Auth from './Auth';
import Chat from './Chat';
import './App.css';

function App() {
  const [token, setToken] = useState(() => localStorage.getItem('chat_token'));
  const [username, setUsername] = useState(() => localStorage.getItem('chat_username'));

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
    return <Auth onAuthSuccess={handleAuthSuccess} />;
  }

  return <Chat token={token} username={username} onLogout={handleLogout} />;
}

export default App;