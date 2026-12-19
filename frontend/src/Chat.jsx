import { useState, useEffect, useRef } from 'react';
import { apiRequest, WS_BASE_URL } from './api';

const AVATAR_COLORS = [
  '#6366f1',
  '#ec4899',
  '#10b981',
  '#f59e0b',
  '#3b82f6',
  '#8b5cf6',
  '#ef4444',
  '#14b8a6',
];

function AvatarBadge({ name, color, imageData, size = 'md' }) {
  const initial = (name || '?')[0]?.toUpperCase();
  if (imageData) {
    return (
      <img
        src={imageData}
        alt={name}
        className={`avatar-img avatar-${size}`}
      />
    );
  }
  return (
    <span
      className={`avatar-circle avatar-${size}`}
      style={{ backgroundColor: color || '#6366f1' }}
    >
      {initial}
    </span>
  );
}

export default function Chat({ token, username, onLogout, theme, onToggleTheme }) {
  const [rooms, setRooms] = useState([]);
  const [activeRoom, setActiveRoom] = useState(null);
  const [messages, setMessages] = useState([]);
  const [newMessage, setNewMessage] = useState('');
  const [wsConnected, setWsConnected] = useState(false);

  // User Profile state
  const [profile, setProfile] = useState({
    display_name: username,
    bio: 'در حال استفاده از NUGIN chat',
    avatar_color: '#6366f1',
    avatar_data: '',
  });
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [profileForm, setProfileForm] = useState(profile);
  const [savingProfile, setSavingProfile] = useState(false);

  // Create Room Modal state
  const [showRoomModal, setShowRoomModal] = useState(false);
  const [allUsers, setAllUsers] = useState([]);
  const [newRoomName, setNewRoomName] = useState('');
  const [newRoomDesc, setNewRoomDesc] = useState('');
  const [newRoomColor, setNewRoomColor] = useState('#4f46e5');
  const [newRoomAvatar, setNewRoomAvatar] = useState('');
  const [isPrivateRoom, setIsPrivateRoom] = useState(true);
  const [selectedMemberIds, setSelectedMemberIds] = useState([]);
  const [roomError, setRoomError] = useState('');
  const [creatingRoom, setCreatingRoom] = useState(false);

  // Edit Room Profile Modal state
  const [showRoomProfileModal, setShowRoomProfileModal] = useState(false);
  const [roomProfileForm, setRoomProfileForm] = useState({
    name: '',
    description: '',
    avatar_color: '#4f46e5',
    avatar_data: '',
  });
  const [savingRoomProfile, setSavingRoomProfile] = useState(false);

  // Edit Message state
  const [editingMsgId, setEditingMsgId] = useState(null);
  const [editingText, setEditingText] = useState('');

  const socketRef = useRef(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  // Fetch initial profile and rooms
  useEffect(() => {
    const initData = async () => {
      try {
        const [profileData, roomsData] = await Promise.all([
          apiRequest('/profile/', {}, token),
          apiRequest('/rooms/', {}, token),
        ]);
        setProfile(profileData);
        setProfileForm(profileData);
        setRooms(roomsData);
        if (roomsData.length > 0) {
          setActiveRoom(roomsData[0]);
        }
      } catch (err) {
        console.error(err);
      }
    };
    initData();
  }, [token]);

  // WebSocket & Room History
  useEffect(() => {
    if (!activeRoom) return;

    let isMounted = true;
    setEditingMsgId(null);
    setMessages([]);
    setWsConnected(false);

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
      if (isMounted) setWsConnected(true);
    };

    ws.onmessage = (event) => {
      const data = JSON.parse(event.data);
      if (!isMounted) return;

      const action = data.action || 'send';

      if (action === 'send' && data.message_obj) {
        setMessages((prev) => [...prev, data.message_obj]);
      } else if (action === 'edit' && data.message_obj) {
        setMessages((prev) =>
          prev.map((m) =>
            m.id === data.message_obj.id
              ? { ...m, content: data.message_obj.content, is_edited: true }
              : m
          )
        );
      } else if (action === 'delete' && data.message_id) {
        setMessages((prev) => prev.filter((m) => m.id !== data.message_id));
      }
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

  // Helper for reading image files
  const readImageFile = (file, onSuccess) => {
    if (!file) return;
    if (file.size > 1024 * 1024) {
      alert('حجم تصویر باید کمتر از ۱ مگابایت باشد.');
      return;
    }
    const reader = new FileReader();
    reader.onloadend = () => onSuccess(reader.result);
    reader.readAsDataURL(file);
  };

  // Open Create Room Modal
  const openCreateRoomModal = async () => {
    setRoomError('');
    setNewRoomName('');
    setNewRoomDesc('');
    setNewRoomColor('#4f46e5');
    setNewRoomAvatar('');
    setSelectedMemberIds([]);
    setIsPrivateRoom(true);
    setShowRoomModal(true);
    try {
      const users = await apiRequest('/users/', {}, token);
      setAllUsers(users.filter((u) => u.username !== username));
    } catch (err) {
      setRoomError(err.message);
    }
  };

  const toggleMemberSelection = (userId) => {
    setSelectedMemberIds((prev) =>
      prev.includes(userId) ? prev.filter((id) => id !== userId) : [...prev, userId]
    );
  };

  const handleCreateRoom = async (e) => {
    e.preventDefault();
    if (!newRoomName.trim()) {
      setRoomError('لطفاً نام اتاق را وارد کنید.');
      return;
    }
    setCreatingRoom(true);
    setRoomError('');

    try {
      const created = await apiRequest(
        '/rooms/',
        {
          method: 'POST',
          body: JSON.stringify({
            name: newRoomName.trim(),
            description: newRoomDesc.trim(),
            avatar_color: newRoomColor,
            avatar_data: newRoomAvatar,
            is_private: isPrivateRoom,
            member_ids: selectedMemberIds,
          }),
        },
        token
      );
      setRooms((prev) => [...prev, created]);
      setActiveRoom(created);
      setShowRoomModal(false);
    } catch (err) {
      setRoomError(err.message);
    } finally {
      setCreatingRoom(false);
    }
  };

  // Open Edit Room Profile Modal
  const openRoomProfileModal = () => {
    if (!activeRoom) return;
    setRoomProfileForm({
      name: activeRoom.name,
      description: activeRoom.description || '',
      avatar_color: activeRoom.avatar_color || '#4f46e5',
      avatar_data: activeRoom.avatar_data || '',
    });
    setShowRoomProfileModal(true);
  };

  const handleSaveRoomProfile = async (e) => {
    e.preventDefault();
    if (!activeRoom) return;
    setSavingRoomProfile(true);
    try {
      const updatedRoom = await apiRequest(
        `/rooms/${activeRoom.slug}/`,
        {
          method: 'PUT',
          body: JSON.stringify(roomProfileForm),
        },
        token
      );
      setActiveRoom(updatedRoom);
      setRooms((prev) => prev.map((r) => (r.id === updatedRoom.id ? updatedRoom : r)));
      setShowRoomProfileModal(false);
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingRoomProfile(false);
    }
  };

  // User Profile handlers
  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSavingProfile(true);
    try {
      const updated = await apiRequest(
        '/profile/',
        {
          method: 'PUT',
          body: JSON.stringify(profileForm),
        },
        token
      );
      setProfile(updated);
      setShowProfileModal(false);
      if (activeRoom) {
        const history = await apiRequest(`/rooms/${activeRoom.slug}/messages/`, {}, token);
        setMessages(history);
      }
    } catch (err) {
      alert(err.message);
    } finally {
      setSavingProfile(false);
    }
  };

  // Message Send / Edit / Delete
  const handleSendMessage = (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      return;
    }

    socketRef.current.send(
      JSON.stringify({
        action: 'send',
        message: newMessage,
        username: username,
      })
    );
    setNewMessage('');
  };

  const startEditing = (msg) => {
    setEditingMsgId(msg.id);
    setEditingText(msg.content);
  };

  const handleConfirmEdit = (e) => {
    e.preventDefault();
    if (!editingText.trim() || !socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) {
      return;
    }
    socketRef.current.send(
      JSON.stringify({
        action: 'edit',
        message_id: editingMsgId,
        message: editingText.trim(),
        username: username,
      })
    );
    setEditingMsgId(null);
    setEditingText('');
  };

  const handleDeleteMessage = (msgId) => {
    if (!socketRef.current || socketRef.current.readyState !== WebSocket.OPEN) return;
    socketRef.current.send(
      JSON.stringify({
        action: 'delete',
        message_id: msgId,
        username: username,
      })
    );
  };

  return (
    <div className="chat-layout">
      {/* Sidebar */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <div className="brand-title">
            <span className="brand-logo-mini">N</span>
            <span>NUGIN chat</span>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onToggleTheme}
            title={theme === 'dark' ? 'حالت روشن' : 'حالت تاریک'}
          >
            {theme === 'dark' ? '☀️' : '🌙'}
          </button>
        </div>

        {/* User Profile Card */}
        <div
          className="profile-card-trigger"
          onClick={() => {
            setProfileForm(profile);
            setShowProfileModal(true);
          }}
          title="ویرایش پروفایل کاربری"
        >
          <AvatarBadge
            name={profile.display_name || username}
            color={profile.avatar_color}
            imageData={profile.avatar_data}
            size="md"
          />
          <div className="profile-info">
            <strong>{profile.display_name || username}</strong>
            <span className="profile-bio">{profile.bio || 'آنلاین'}</span>
          </div>
          <span className="edit-profile-hint">⚙️</span>
        </div>

        {/* Rooms Header & Add Button */}
        <div className="rooms-header">
          <h3>اتاق‌ها و گروه‌ها</h3>
          <button
            type="button"
            className="btn-add-room"
            onClick={openCreateRoomModal}
            title="ساخت اتاق جدید"
          >
            + اتاق جدید
          </button>
        </div>

        {/* Rooms List */}
        <div className="rooms-list">
          {rooms.map((room) => (
            <button
              key={room.id}
              className={`room-item ${activeRoom?.id === room.id ? 'active' : ''}`}
              onClick={() => setActiveRoom(room)}
            >
              <AvatarBadge
                name={room.name}
                color={room.avatar_color}
                imageData={room.avatar_data}
                size="sm"
              />
              <div className="room-item-details">
                <div className="room-name-row">
                  <span className="room-name">{room.name}</span>
                  {room.is_private && <span className="lock-mini">🔒</span>}
                </div>
                {room.description ? (
                  <span className="room-desc-preview">{room.description}</span>
                ) : (
                  room.is_private &&
                  room.members?.length > 0 && (
                    <span className="room-desc-preview">{room.members.length} عضو</span>
                  )
                )}
              </div>
            </button>
          ))}
        </div>

        <div className="sidebar-footer">
          <button onClick={onLogout} className="btn-logout-full">
            خروج از حساب ({username})
          </button>
        </div>
      </aside>

      {/* Main Chat Area */}
      <main className="chat-main">
        {activeRoom ? (
          <>
            <header className="chat-header">
              <div
                className="chat-header-left clickable-header"
                onClick={openRoomProfileModal}
                title="مشاهده و ویرایش پروفایل گروه"
              >
                <div className="room-title-row">
                  <AvatarBadge
                    name={activeRoom.name}
                    color={activeRoom.avatar_color}
                    imageData={activeRoom.avatar_data}
                    size="md"
                  />
                  <div>
                    <div className="header-name-line">
                      <h2>{activeRoom.name}</h2>
                      <span className="edit-room-pill">پروفایل گروه ✏️</span>
                    </div>
                    <p className="room-subtitle">
                      {activeRoom.description ? `${activeRoom.description} • ` : ''}
                      {activeRoom.is_private
                        ? `${activeRoom.members?.length || 1} عضو (${activeRoom.members?.map((m) => m.display_name || m.username).join('، ')})`
                        : 'اتاق گفتگوی عمومی'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="chat-header-right">
                <span className={`connection-badge ${wsConnected ? 'connected' : 'disconnected'}`}>
                  <span className="status-dot"></span>
                  {wsConnected ? 'متصل' : 'در حال اتصال...'}
                </span>
              </div>
            </header>

            <div className="messages-container">
              {messages.length === 0 ? (
                <div className="empty-chat">
                  <div className="empty-icon">💬</div>
                  <p>هنوز پیامی در <strong>{activeRoom.name}</strong> ارسال نشده است.</p>
                  <span>اولین پیام را بنویسید!</span>
                </div>
              ) : (
                messages.map((msg, idx) => {
                  const isOwn = msg.sender === username;
                  const displayName = msg.sender_display_name || msg.sender;

                  return (
                    <div
                      key={msg.id || idx}
                      className={`message-row ${isOwn ? 'own' : 'other'}`}
                    >
                      {!isOwn && (
                        <AvatarBadge
                          name={displayName}
                          color={msg.sender_avatar_color}
                          imageData={msg.sender_avatar_data}
                          size="sm"
                        />
                      )}

                      <div className="message-bubble">
                        {!isOwn && <span className="message-sender">{displayName}</span>}

                        {editingMsgId === msg.id ? (
                          <form onSubmit={handleConfirmEdit} className="inline-edit-form">
                            <input
                              type="text"
                              value={editingText}
                              onChange={(e) => setEditingText(e.target.value)}
                              autoFocus
                            />
                            <div className="inline-edit-actions">
                              <button type="submit" className="btn-save-edit">ذخیره</button>
                              <button
                                type="button"
                                className="btn-cancel-edit"
                                onClick={() => setEditingMsgId(null)}
                              >
                                لغو
                              </button>
                            </div>
                          </form>
                        ) : (
                          <>
                            <p className="message-content">{msg.content}</p>
                            <div className="message-meta">
                              {msg.is_edited && <span className="edited-tag">(ویرایش‌شده)</span>}
                              <span className="message-time">{msg.timestamp}</span>
                            </div>
                          </>
                        )}

                        {isOwn && editingMsgId !== msg.id && typeof msg.id === 'number' && (
                          <div className="message-actions">
                            <button
                              type="button"
                              onClick={() => startEditing(msg)}
                              title="ویرایش پیام"
                            >
                              ✏️
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteMessage(msg.id)}
                              title="حذف پیام"
                            >
                              🗑️
                            </button>
                          </div>
                        )}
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
                placeholder={`پیامی در ${activeRoom.name} بنویسید...`}
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
              />
              <button type="submit" disabled={!wsConnected || !newMessage.trim()}>
                ارسال پیام
              </button>
            </form>
          </>
        ) : (
          <div className="empty-chat">یک اتاق را برای شروع گفتگو انتخاب کنید</div>
        )}
      </main>

      {/* Create Room Modal */}
      {showRoomModal && (
        <div className="modal-overlay" onClick={() => setShowRoomModal(false)}>
          <div className="modal-card modal-scrollable" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>ساخت اتاق یا گروه جدید</h3>
              <button type="button" className="modal-close" onClick={() => setShowRoomModal(false)}>
                ✕
              </button>
            </div>

            <form onSubmit={handleCreateRoom} className="modal-body">
              <div className="profile-avatar-editor">
                <AvatarBadge
                  name={newRoomName || 'G'}
                  color={newRoomColor}
                  imageData={newRoomAvatar}
                  size="lg"
                />
                <div className="avatar-upload-actions">
                  <label className="btn-upload-avatar">
                    انتخاب عکس گروه
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => readImageFile(e.target.files?.[0], setNewRoomAvatar)}
                      hidden
                    />
                  </label>
                  {newRoomAvatar && (
                    <button
                      type="button"
                      className="btn-remove-avatar"
                      onClick={() => setNewRoomAvatar('')}
                    >
                      حذف عکس
                    </button>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label>رنگ آواتار گروه</label>
                <div className="color-swatches">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-swatch ${newRoomColor === c ? 'active' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setNewRoomColor(c)}
                    />
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label>نام اتاق یا گروه</label>
                <input
                  type="text"
                  placeholder="مثلاً: تیم طراحی، پروژه کارشناسی..."
                  value={newRoomName}
                  onChange={(e) => setNewRoomName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label>توضیحات گروه (اختیاری)</label>
                <input
                  type="text"
                  placeholder="موضوع یا هدف این گروه..."
                  value={newRoomDesc}
                  onChange={(e) => setNewRoomDesc(e.target.value)}
                />
              </div>

              <div className="form-group checkbox-row">
                <input
                  id="private-room-check"
                  type="checkbox"
                  checked={isPrivateRoom}
                  onChange={(e) => setIsPrivateRoom(e.target.checked)}
                />
                <label htmlFor="private-room-check">
                  اتاق خصوصی باشد (فقط اعضای انتخاب‌شده دسترسی دارند)
                </label>
              </div>

              <div className="form-group">
                <label>انتخاب اعضای اتاق ({selectedMemberIds.length} نفر انتخاب شده)</label>
                <div className="members-selector-list">
                  {allUsers.length === 0 ? (
                    <p className="muted-text">کاربر دیگری ثبت‌نام نکرده است.</p>
                  ) : (
                    allUsers.map((u) => {
                      const isSelected = selectedMemberIds.includes(u.id);
                      return (
                        <div
                          key={u.id}
                          className={`member-select-item ${isSelected ? 'selected' : ''}`}
                          onClick={() => toggleMemberSelection(u.id)}
                        >
                          <AvatarBadge
                            name={u.display_name || u.username}
                            color={u.avatar_color}
                            imageData={u.avatar_data}
                            size="sm"
                          />
                          <div className="member-select-info">
                            <strong>{u.display_name || u.username}</strong>
                            <span>@{u.username}</span>
                          </div>
                          <input type="checkbox" checked={isSelected} onChange={() => {}} />
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {roomError && <div className="error-message">{roomError}</div>}

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowRoomModal(false)}
                >
                  انصراف
                </button>
                <button type="submit" className="btn-primary" disabled={creatingRoom}>
                  {creatingRoom ? 'در حال ساخت...' : 'ایجاد اتاق'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Room Profile Modal */}
      {showRoomProfileModal && activeRoom && (
        <div className="modal-overlay" onClick={() => setShowRoomProfileModal(false)}>
          <div className="modal-card modal-scrollable" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>پروفایل و تنظیمات گروه</h3>
              <button
                type="button"
                className="modal-close"
                onClick={() => setShowRoomProfileModal(false)}
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveRoomProfile} className="modal-body">
              <div className="profile-avatar-editor">
                <AvatarBadge
                  name={roomProfileForm.name || activeRoom.name}
                  color={roomProfileForm.avatar_color}
                  imageData={roomProfileForm.avatar_data}
                  size="lg"
                />
                <div className="avatar-upload-actions">
                  <label className="btn-upload-avatar">
                    تغییر عکس گروه
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        readImageFile(e.target.files?.[0], (res) =>
                          setRoomProfileForm((prev) => ({ ...prev, avatar_data: res }))
                        )
                      }
                      hidden
                    />
                  </label>
                  {roomProfileForm.avatar_data && (
                    <button
                      type="button"
                      className="btn-remove-avatar"
                      onClick={() =>
                        setRoomProfileForm((prev) => ({ ...prev, avatar_data: '' }))
                      }
                    >
                      حذف عکس
                    </button>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label>رنگ آواتار گروه</label>
                <div className="color-swatches">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-swatch ${roomProfileForm.avatar_color === c ? 'active' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() =>
                        setRoomProfileForm((prev) => ({ ...prev, avatar_color: c }))
                      }
                    />
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label>نام گروه</label>
                <input
                  type="text"
                  value={roomProfileForm.name}
                  onChange={(e) =>
                    setRoomProfileForm((prev) => ({ ...prev, name: e.target.value }))
                  }
                  required
                />
              </div>

              <div className="form-group">
                <label>توضیحات گروه</label>
                <input
                  type="text"
                  value={roomProfileForm.description}
                  onChange={(e) =>
                    setRoomProfileForm((prev) => ({ ...prev, description: e.target.value }))
                  }
                  placeholder="توضیحی درباره این گروه بنویسید..."
                />
              </div>

              {activeRoom.members?.length > 0 && (
                <div className="form-group">
                  <label>اعضای گروه ({activeRoom.members.length} نفر)</label>
                  <div className="members-selector-list">
                    {activeRoom.members.map((m) => (
                      <div key={m.id} className="member-select-item">
                        <AvatarBadge
                          name={m.display_name || m.username}
                          color={m.avatar_color}
                          imageData={m.avatar_data}
                          size="sm"
                        />
                        <div className="member-select-info">
                          <strong>{m.display_name || m.username}</strong>
                          <span>@{m.username}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowRoomProfileModal(false)}
                >
                  بستن
                </button>
                <button type="submit" className="btn-primary" disabled={savingRoomProfile}>
                  {savingRoomProfile ? 'در حال ذخیره...' : 'ذخیره تغییرات گروه'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* User Profile Modal */}
      {showProfileModal && (
        <div className="modal-overlay" onClick={() => setShowProfileModal(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-header">
              <h3>تنظیمات پروفایل کاربری</h3>
              <button type="button" className="modal-close" onClick={() => setShowProfileModal(false)}>
                ✕
              </button>
            </div>

            <form onSubmit={handleSaveProfile} className="modal-body">
              <div className="profile-avatar-editor">
                <AvatarBadge
                  name={profileForm.display_name || username}
                  color={profileForm.avatar_color}
                  imageData={profileForm.avatar_data}
                  size="lg"
                />
                <div className="avatar-upload-actions">
                  <label className="btn-upload-avatar">
                    انتخاب عکس پروفایل
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) =>
                        readImageFile(e.target.files?.[0], (res) =>
                          setProfileForm((prev) => ({ ...prev, avatar_data: res }))
                        )
                      }
                      hidden
                    />
                  </label>
                  {profileForm.avatar_data && (
                    <button
                      type="button"
                      className="btn-remove-avatar"
                      onClick={() => setProfileForm((prev) => ({ ...prev, avatar_data: '' }))}
                    >
                      حذف عکس
                    </button>
                  )}
                </div>
              </div>

              <div className="form-group">
                <label>رنگ آواتار (در صورت نداشتن عکس)</label>
                <div className="color-swatches">
                  {AVATAR_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      className={`color-swatch ${profileForm.avatar_color === c ? 'active' : ''}`}
                      style={{ backgroundColor: c }}
                      onClick={() => setProfileForm((prev) => ({ ...prev, avatar_color: c }))}
                    />
                  ))}
                </div>
              </div>

              <div className="form-group">
                <label>نام نمایشی</label>
                <input
                  type="text"
                  value={profileForm.display_name || ''}
                  onChange={(e) =>
                    setProfileForm((prev) => ({ ...prev, display_name: e.target.value }))
                  }
                  placeholder="نام نمایشی شما..."
                />
              </div>

              <div className="form-group">
                <label>بیوگرافی کوتاه</label>
                <input
                  type="text"
                  value={profileForm.bio || ''}
                  onChange={(e) => setProfileForm((prev) => ({ ...prev, bio: e.target.value }))}
                  placeholder="درباره خودتان بنویسید..."
                />
              </div>

              <div className="modal-footer">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setShowProfileModal(false)}
                >
                  انصراف
                </button>
                <button type="submit" className="btn-primary" disabled={savingProfile}>
                  {savingProfile ? 'در حال ذخیره...' : 'ذخیره تغییرات'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}