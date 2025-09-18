import React, { useState, useEffect } from 'react';
import io from 'socket.io-client';
import Login from './components/Login';
import Register from './components/Register';
import Chat from './components/Chat';
import './App.css';

export default function App() {
  const [user, setUser] = useState(null);
  const [token, setToken] = useState(localStorage.getItem('token'));
  const [socket, setSocket] = useState(null);
  const [currentView, setCurrentView] = useState('login');
  const [isAuthenticated, setIsAuthenticated] = useState(false);

  useEffect(() => {
    if (token) {
      verifyToken();
      loadUserProfile();
    }
  }, [token]);

  const verifyToken = async () => {
    try {
      const response = await fetch('http://localhost:5000/api/users/online', {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });

      if (response.ok) {
        const payload = JSON.parse(atob(token.split('.')[1]));
        setUser({
          id: payload.id,
          username: payload.username,
          email: payload.email,
          role: payload.role
        });
        initSocket();
      } else {
        // Token invalide
        localStorage.removeItem('token');
        setToken(null);
      }
    } catch (error) {
      console.error('Erreur de vérification du token:', error);
      localStorage.removeItem('token');
      setToken(null);
    }
  };

  const initSocket = () => {
    const newSocket = io('http://localhost:5000', {
      auth: {
        token: token
      }
    });

    newSocket.on('connect_error', (error) => {
      // console.error('Erreur de connexion Socket.io:', error.message);
      if (error.message === 'Token invalide') {
        localStorage.removeItem('token');
        setToken(null);
        setUser(null);
      }
    });

    setSocket(newSocket);
  };

  const loadUserProfile = async () => {
    try {
      const response = await fetch('http://localhost:5000/api/user/profile', {
        headers: {
          'Authorization': `Bearer ${localStorage.getItem('token')}`
        }
      });

      if (response.ok) {
        const userData = await response.json();
        setUser(userData);
        setIsAuthenticated(true);
        
        initSocket(userData);
      } else {
        localStorage.removeItem('token');
        setIsAuthenticated(false);
      }
    } catch (error) {
      console.error('Erreur lors du chargement du profil:', error);
      localStorage.removeItem('token');
      setIsAuthenticated(false);
    }
  };

  const handleLogin = (userData, authToken) => {
    setUser(userData);
    setToken(authToken);
    localStorage.setItem('token', authToken);
  };

  const handleLogout = () => {
    if (socket) {
      socket.disconnect();
    }
    localStorage.removeItem('token');
    setToken(null);
    setUser(null);
    setSocket(null);
  };

  if (user && socket) {
    return (
      <div className="App">
        <Chat user={user} socket={socket} onLogout={handleLogout} />
      </div>
    );
  }

  return (
    <div className="App">
      <div className="auth-container">
        <h1 className="app-title">Kouak Chat</h1>
        <div className="auth-toggle">
          <button 
            className={currentView === 'login' ? 'active' : ''}
            onClick={() => setCurrentView('login')}
          >
            Connexion
          </button>
          <button 
            className={currentView === 'register' ? 'active' : ''}
            onClick={() => setCurrentView('register')}
          >
            Inscription
          </button>
        </div>
        
        {currentView === 'login' ? (
          <Login onLogin={handleLogin} />
        ) : (
          <Register onRegister={handleLogin} />
        )}
      </div>
    </div>
  );
}