# Kouak Chat Application

## Description
Kouak est une application de chat en temps réel développée avec React, Node.js, Express, Socket.io et Sequelize. Elle permet aux utilisateurs de communiquer instantanément avec une interface moderne et intuitive.

## Fonctionnalités

### ✅ Implémentées
- 🔐 Système d'inscription et de connexion sécurisé
- 🔒 Authentification JWT
- 💬 Chat en temps réel avec Socket.io
- 👥 Liste des utilisateurs connectés
- ⌨️ Indicateur de frappe (typing)
- 📱 Interface responsive
- 🎨 Design moderne avec animations
- 🔄 Messages persistants en base de données
- 🚫 Gestion des déconnexions

### 🚀 Futures améliorations
- 📁 Partage de fichiers
- 🏠 Salles de chat multiples
- 🔕 Notifications push
- 😀 Emojis et réactions
- 🌙 Mode sombre
- 🔍 Recherche dans l'historique

## Technologies

### Backend
- **Node.js** - Environnement d'exécution JavaScript
- **Express.js** - Framework web
- **Socket.io** - Communication en temps réel
- **Sequelize** - ORM pour base de données
- **Postgres** - Base de données
- **JWT** - Authentification
- **bcryptjs** - Hashage des mots de passe

### Frontend
- **React** - Framework JavaScript
- **Socket.io-client** - Client WebSocket
- **CSS3** - Styles avec animations et gradients

## Installation

### Prérequis
- Node.js (v16 ou supérieur)
- Postgres
- Git

### Backend
```bash
# Cloner le repository
git clone [URL_DU_REPO]
cd kouak-backend

# Installer les dépendances
npm install

# Configurer la base de données
# Créer une base Postgres nommée 'kouak'
# Copier .env.example vers .env et configurer

# Démarrer le serveur
npm run dev
```

### Frontend
```bash
cd kouak-frontend

# Installer les dépendances
npm install

# Démarrer l'application
npm start
```

## Configuration

### Variables d'environnement Backend (.env)
```
DB_NAME=kouak
DB_USER=root  
DB_PASS=votre_mot_de_passe
DB_HOST=localhost
JWT_SECRET=votre_cle_secrete_complexe
PORT=5000
NODE_ENV=development
```

### Base de données
L'application utilise Sequelize pour la gestion de la base de données. Les tables sont créées automatiquement au démarrage.

**Modèles :**
- **User** - Utilisateurs (id, username, email, password, isOnline)
- **Message** - Messages (id, content, userId, createdAt)

## Structure du projet

```
kouak/
├── backend/
│   ├── server.js          # Serveur principal
│   ├── package.json
│   └── .env
└── frontend/
    ├── src/
    │   ├── components/
    │   │   ├── Login.js
    │   │   ├── Register.js
    │   │   └── Chat.js
    │   ├── App.js
    │   ├── App.css
    │   └── index.js
    ├── package.json
    └── public/
```

## Sécurité

### Mesures implémentées
- ✅ Hashage des mots de passe avec bcrypt
- ✅ Authentification JWT
- ✅ Validation des tokens côté serveur
- ✅ CORS configuré
- ✅ Middleware de protection des routes

### Recommandations production
- Utiliser HTTPS
- Implémenter un rate limiting
- Utiliser des variables d'environnement sécurisées
- Validation des données d'entrée
- Logging des activités

## API Endpoints

### Authentification
- `POST /api/register` - Inscription
- `POST /api/login` - Connexion

### Routes protégées (JWT requis)
- `GET /api/messages` - Récupération des messages
- `GET /api/users/online` - Utilisateurs connectés

### WebSocket Events
- `send_message` - Envoi de message
- `new_message` - Nouveau message reçu
- `typing` - Indicateur de frappe
- `user_connected` - Utilisateur connecté
- `user_disconnected` - Utilisateur déconnecté

## Tests

```bash
# Backend
npm test

# Frontend  
npm test
```

## Auteur
Thomas Marchi