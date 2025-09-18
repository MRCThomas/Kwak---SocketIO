import React, { useState, useEffect, useRef } from "react";

export default function Chat({ user, socket, onLogout }) {
  const [messages, setMessages] = useState([]);
  const [messageText, setMessageText] = useState("");
  const [onlineUsers, setOnlineUsers] = useState([]);
  const [typingUsers, setTypingUsers] = useState([]);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [messageToDelete, setMessageToDelete] = useState(null);
  const messagesEndRef = useRef(null);
  const typingTimeoutRef = useRef(null);

  useEffect(() => {
    loadMessages();

    socket.on("new_message", (message) => {
      setMessages((prev) => [...prev, message]);
    });

    // Nouvel événement pour gérer la suppression de messages
    socket.on("message_deleted", (data) => {
      setMessages((prev) =>
        prev.map((msg) =>
          msg.id === data.messageId
            ? {
                ...msg,
                isDeleted: true,
                deletedBy: data.deletedBy,
                deletedAt: data.deletedAt,
              }
            : msg
        )
      );
    });

    socket.on("user_connected", (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          content: data.message,
          username: data.username,
          createdAt: new Date().toISOString(),
          isSystemMessage: true,
        },
      ]);
      loadOnlineUsers();
    });

    socket.on("user_disconnected", (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: Date.now(),
          content: data.message,
          username: data.username,
          createdAt: new Date().toISOString(),
          isSystemMessage: true,
        },
      ]);
      loadOnlineUsers();
    });

    socket.on("user_typing", (data) => {
      if (data.isTyping) {
        setTypingUsers((prev) => [
          ...prev.filter((u) => u !== data.username),
          data.username,
        ]);
      } else {
        setTypingUsers((prev) => prev.filter((u) => u !== data.username));
      }
    });

    socket.on("error", (data) => {
      alert(data.message);
    });

    loadOnlineUsers();

    return () => {
      socket.off("new_message");
      socket.off("message_deleted");
      socket.off("user_connected");
      socket.off("user_disconnected");
      socket.off("user_typing");
      socket.off("error");
    };
  }, [socket]);

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const loadMessages = async () => {
    try {
      const response = await fetch("http://localhost:5000/api/messages", {
        headers: {
          "Authorization": `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (response.ok) {
        const data = await response.json();

        setMessages(
          data.map((msg) => ({
            id: msg.id,
            content: msg.content,
            username: msg.author.username,
            createdAt: msg.createdAt,
          }))
        );
      }
    } catch (error) {
      console.error("Erreur lors du chargement des messages:", error);
    }
  };

  const loadOnlineUsers = async () => {
    try {
      const response = await fetch("http://localhost:5000/api/users/online", {
        headers: {
          "Authorization": `Bearer ${localStorage.getItem("token")}`,
        },
      });

      if (response.ok) {
        const users = await response.json();

        setOnlineUsers(users);
      }
    } catch (error) {
      console.error("Erreur lors du chargement des utilisateurs:", error);
    }
  };

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  const handleSendMessage = (e) => {
    e.preventDefault();

    if (messageText.trim()) {
      socket.emit("send_message", { message: messageText.trim() });
      setMessageText("");
      socket.emit("typing", { isTyping: false });
    }
  };

  const handleDeleteMessage = (messageId) => {
    setMessageToDelete(messageId);
    setShowDeleteModal(true);
  };

  const confirmDeleteMessage = () => {
    if (messageToDelete) {
      socket.emit("delete_message", {
        messageId: parseInt(messageToDelete, 10),
      });
    }
    setShowDeleteModal(false);
    setMessageToDelete(null);
  };

  const cancelDeleteMessage = () => {
    setShowDeleteModal(false);
    setMessageToDelete(null);
  };

  const handleTyping = (e) => {
    setMessageText(e.target.value);

    socket.emit("typing", { isTyping: true });

    clearTimeout(typingTimeoutRef.current);
    typingTimeoutRef.current = setTimeout(() => {
      socket.emit("typing", { isTyping: false });
    }, 500);
  };

  const formatTime = (dateString) => {
    return new Date(dateString).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  };

  return (
    <div className="chat-container">
      <div className="chat-header">
        <h1>Kouak Chat</h1>
        <div className="user-info">
          <div className="user-details">
            <span>Connecté en tant que {user.username}</span>
            {user.role === "admin" && (
              <span className="admin-badge">Admin</span>
            )}
          </div>
          <button onClick={onLogout} className="logout-btn">
            Déconnexion
          </button>
        </div>
      </div>

      <div className="chat-main">
        <div className="messages-container">
          <div className="messages-list">
            {messages.map((message, index) => (
              <div
                key={message.id || index}
                className={`message ${
                  message.isSystemMessage ? "system-message" : ""
                } ${message.username === user.username ? "own-message" : ""}`}
              >
                <div className="message-header">
                  <span className="username">{message.username}</span>
                  <span className="timestamp">
                    {formatTime(message.createdAt)}
                  </span>
                  {/* Bouton de suppression pour les admins */}
                  {user.role === "admin" &&
                    !message.isSystemMessage &&
                    !message.isDeleted && (
                      <button
                        onClick={() => handleDeleteMessage(message.id)}
                        className="delete-message-btn"
                        title="Supprimer ce message"
                      >
                        🗑️
                      </button>
                    )}
                </div>
                {message.isDeleted ? (
                  <span style={{ color: "gray", fontStyle: "italic" }}>
                    Message supprimé{" "}
                    {message.deletedBy && `(par ${message.deletedBy})`}
                  </span>
                ) : (
                  <div className="message-content">{message.content}</div>
                )}
              </div>
            ))}

            {typingUsers.length > 0 && (
              <div className="typing-indicator">
                {typingUsers.join(", ")}{" "}
                {typingUsers.length === 1
                  ? "est en train d'écrire"
                  : "sont en train d'écrire"}
                ...
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>

          <form onSubmit={handleSendMessage} className="message-form">
            <input
              type="text"
              value={messageText}
              onChange={handleTyping}
              placeholder="Tapez votre message..."
              className="message-input"
              autoFocus
            />
            <button type="submit" className="send-button">
              Envoyer
            </button>
          </form>
        </div>

        <div className="sidebar">
          <h3>Utilisateurs connectés ({onlineUsers.length})</h3>
          <ul className="online-users-list">
            {onlineUsers.map((onlineUser) => (
              <li
                key={onlineUser.id}
                className={`online-user ${
                  onlineUser.username === user.username ? "current-user" : ""
                }`}
              >
                <span className="status-indicator online"></span>
                {onlineUser.username}
                {onlineUser.role === "admin" && (
                  <span className="admin-indicator"> 👑</span>
                )}
                {onlineUser.username === user.username && " (vous)"}
              </li>
            ))}
          </ul>
        </div>
      </div>
      {showDeleteModal && (
        <div className="modal-overlay">
          <div className="modal">
            <h3>Confirmation</h3>
            <p>Êtes-vous sûr de vouloir supprimer ce message ?</p>
            <div className="modal-buttons">
              <button onClick={confirmDeleteMessage} className="confirm-btn">
                Oui
              </button>
              <button onClick={cancelDeleteMessage} className="cancel-btn">
                Non
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
