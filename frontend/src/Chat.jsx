import { useState, useEffect, useRef } from 'react';
import { apiRequest, WS_BASE_URL } from './api';

export default function Chat({ token, username, onLogout }) {
  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [newRoomName, setNewRoomName] = useState('');
  const [roomError, setRoomError] = useState('');
  const [wsConnected, setWsConnected] = useState(false);

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  useEffect(() => {
    const fetchRooms = async () => {
      try {
        const data = await apiRequest('/rooms/', {}, token);
        setRooms(data);
        if (data.length > 0) {
          setActiveRoom(data[0]);
        }
      } catch (err) {
        console.error(err);
      }
    };

    fetchRooms();
  }, [token]);

  useEffect(() => {
    if (!activeRoom) return;

    let isMounted = true;

    const loadRoomData = async () => {
      try {
        const history = await apiRequest(`/rooms/${activeRoom.slug}/messages/`, {}, token);
        if (isMounted) {
          setMessages(history);
        }
      } catch (err) {
        console.error(err);
      }
    };

    loadRoomData();

    const ws = new WebSocket(`${WS_BASE_URL}/${activeRoom.slug}/`);
    socketRef.current = ws;

    ws.onopen = () => {
      if (isMounted) {
        setWsConnected(true);
      }
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (isMounted) {
        setMessages((prev) => [
          ...prev,
          {
            id: Date.now() + Math.random(),
            content: data.message,
            sender_username: data.sender,
            sender: data.sender,
            timestamp: data.timestamp,
          },
        ]);
      }
    };

    ws.onerror = (err) => {
      console.error('WebSocket Error:', err);
    };

    ws.onclose = () => {
      if (isMounted && socketRef.current === ws) {
        setWsConnected(false);
      }
    };

    return () => {
      isMounted = false;
      if (ws.readyState === WebSocket.OPEN || ws.readyState === WebSocket.CONNECTING) {
        ws.close();
      }
    };
  }, [activeRoom, token]);

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!newRoomName.trim()) return;
    setRoomError('');

    try {
      const created = await apiRequest(
        '/rooms/',
        {
          method: 'POST',
          body: JSON.stringify({ name: newRoomName }),
        },
        token
      );
      setRooms((prev) => [...prev, created]);
      setActiveRoom(created);
      setNewRoomName('');
    } catch (err) {
      setRoomError(err.message);
    }
  };

  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      return;
    }

    socketRef.current.send(
      JSON.stringify({
        message: newMessage,
        username: username,
      })
    );

    setNewMessage('');
  };

  return (
    <div className="chat-layout">
      <aside className="sidebar">
        <div className="sidebar-header">
          <div className="user-badge">
            <span className="avatar">{username[0]?.toUpperCase()}</span>
            <div>
              <strong>{username}</strong>
              <span className="status-text">آنلاین</span>
            </div>
          </div>
          <button onClick={onLogout} className="btn-logout" title="خروج از حساب">
            خروج
          </button>
        </div>

        <div className="create-room-section">
          <form onSubmit={handleCreateRoom} className="create-room-form">
            <input
              type="text"
              placeholder="نام اتاق جدید..."
              value={newRoomName}
              onChange={(e) => setNewRoomName(e.target.value)}
            />
            <button type="submit" title="ساخت اتاق">+</button>
          </form>
          {roomError && <p className="room-error">{roomError}</p>}
        </div>

        <div className="rooms-list">
          <h3>اتاق‌های گفتگو</h3>
          {rooms.map((room) => (
            <button
              key={room.id}
              className={`room-item ${activeRoom?.id === room.id ? 'active' : ''}`}
              onClick={() => setActiveRoom(room)}
            >
              <span className="room-hash">#</span>
              <span className="room-name">{room.name}</span>
            </button>
          ))}
        </div>
      </aside>

      <main className="chat-main">
        {activeRoom ? (
          <>
            <header className="chat-header">
              <div className="chat-header-info">
                <h2># {activeRoom.name}</h2>
                <span className={`connection-badge ${wsConnected ? 'connected' : 'disconnected'}`}>
                  {wsConnected ? 'متصل به سرور بلادرنگ' : 'در حال اتصال...'}
                </span>
              </div>
            </header>

            <div className="messages-container">
              {messages.length === 0 ? (
                <div className="empty-chat">
                  هنوز پیامی در این اتاق ارسال نشده است. اولین پیام را بفرستید!
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const senderName = msg.sender_username || msg.sender;
                  const isOwn = senderName === username;
                  const timeStr = msg.timestamp?.includes('T')
                    ? new Date(msg.timestamp).toLocaleTimeString('fa-IR', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })
                    : msg.timestamp;

                  return (
                    <div
                      key={msg.id || idx}
                      className={`message-wrapper ${isOwn ? 'own' : 'other'}`}
                    >
                      <div className="message-bubble">
                        {!isOwn && <span className="message-sender">{senderName}</span>}
                        <p className="message-content">{msg.content}</p>
                        <span className="message-time">{timeStr}</span>
                      </div>
                    </div>
                  );
                })
              )}
              <div ref={messagesEndRef} />
            </div>

            <form onSubmit={handleSendMessage} className="message-input-area">
              <input
                type="text"
                placeholder={`پیامی در #${activeRoom.name} بنویسید...`}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
              />
              <button type="submit" disabled={!wsConnected || !newMessage.trim()}>
                ارسال
              </button>
            </form>
          </>
        ) : (
          <div className="empty-chat">یک اتاق را برای شروع گفتگو انتخاب کنید</div>
        )}
      </main>
    </div>
  );
}