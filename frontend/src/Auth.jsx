import { useState } from 'react';
import { apiRequest } from './api';

export default function Auth({ onAuthSuccess, theme, onToggleTheme }) {
  const [isLogin, setIsLogin] = useState(true);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    const endpoint = isLogin ? '/login/' : '/register/';

    try {
      const data = await apiRequest(endpoint, {
        method: 'POST',
        body: JSON.stringify({ username, password }),
      });

      localStorage.setItem('chat_token', data.token);
      localStorage.setItem('chat_username', data.username);
      onAuthSuccess(data.token, data.username);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-container">
      <button
        type="button"
        className="theme-toggle-floating"
        onClick={onToggleTheme}
        title={theme === 'dark' ? 'تغییر به حالت روشن' : 'تغییر به حالت تاریک'}
      >
        {theme === 'dark' ? '☀️ روشن' : '🌙 تاریک'}
      </button>

      <div className="auth-card">
        <div className="auth-header">
          <div className="brand-badge">
            <span className="brand-icon">N</span>
          </div>
          <h1>NUGIN chat</h1>
          <p>{isLogin ? 'خوش آمدید! وارد حساب خود شوید' : 'ساخت حساب کاربری جدید در NUGIN chat'}</p>
        </div>

        <div className="auth-tabs">
          <button
            type="button"
            className={isLogin ? 'active' : ''}
            onClick={() => {
              setIsLogin(true);
              setError('');
            }}
          >
            ورود
          </button>
          <button
            type="button"
            className={!isLogin ? 'active' : ''}
            onClick={() => {
              setIsLogin(false);
              setError('');
            }}
          >
            ثبت‌نام
          </button>
        </div>

        <form onSubmit={handleSubmit} className="auth-form">
          <div className="form-group">
            <label>نام کاربری</label>
            <input
              type="text"
              placeholder="نام کاربری خود را وارد کنید..."
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              required
            />
          </div>

          <div className="form-group">
            <label>رمز عبور</label>
            <input
              type="password"
              placeholder="رمز عبور خود را وارد کنید..."
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>

          {error && <div className="error-message">{error}</div>}

          <button type="submit" className="btn-primary" disabled={loading}>
            {loading ? 'لطفاً صبر کنید...' : isLogin ? 'ورود به NUGIN chat' : 'ثبت‌نام و شروع گفتگو'}
          </button>
        </form>
      </div>
    </div>
  );
}