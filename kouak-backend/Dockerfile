# Utilise une image officielle Node
FROM node:22

# Crée le dossier de l'app dans le container
WORKDIR /app

# Copie package.json et package-lock.json
COPY package*.json ./

# Installe les dépendances
RUN npm install

# Copie le reste de l'application
COPY . .

# Expose le port de ton app (optionnel)
EXPOSE 5000

# Commande pour démarrer ton app
CMD ["node", "index.js"]
