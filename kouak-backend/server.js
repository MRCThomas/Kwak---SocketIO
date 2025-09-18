const express = require("express");
const http = require("http");
const socketIo = require("socket.io");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const { Sequelize } = require("sequelize");
const {
  helmetConfig,
  authLimiter,
  messageLimiter,
  sanitizeMessage,
  authenticateSocket,
  securityLogger,
  socketSecurityMiddleware,
  csrfProtection,
} = require("./middleware");

require("dotenv").config();

const { User, Message } = require("./models");

const app = express();
const server = http.createServer(app);

const corsOptions = {
  origin: process.env.ALLOWED_ORIGINS?.split(",") || ["http://localhost:5173"],
  credentials: true,
  optionsSuccessStatus: 200,
};

const io = socketIo(server, {
  cors: corsOptions,
  transports: ["websocket", "polling"],
});

app.use(helmetConfig);
app.use(securityLogger);
app.use(cors(corsOptions));
app.use(express.json({ limit: "10mb" }));
app.use(csrfProtection);

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASS,
  {
    host: process.env.DB_HOST,
    dialect: "postgres",
    logging: process.env.NODE_ENV === "development" ? console.log : false,
    pool: {
      max: 5,
      min: 0,
      acquire: 30000,
      idle: 10000,
    },
    define: {
      charset: "utf8mb4",
      collate: "utf8mb4_unicode_ci",
    },
  }
);

const authenticateToken = async (req, res, next) => {
  const authHeader = req.headers["authorization"];
  const token = authHeader && authHeader.split(" ")[1];

  if (!token) {
    return res.status(401).json({ message: "Token d'accès requis" });
  }

  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    // Vérifier si l'utilisateur existe toujours
    const user = await User.findByPk(decoded.id);
    if (!user) {
      return res.status(401).json({ message: "Utilisateur inexistant" });
    }

    // Vérifier si le compte est verrouillé
    if (user.lockUntil && user.lockUntil > new Date()) {
      return res
        .status(423)
        .json({ message: "Compte temporairement verrouillé" });
    }

    req.user = decoded;
    next();
  } catch (error) {
    console.error("Erreur JWT:", error.message);
    return res.status(403).json({ message: "Token invalide" });
  }
};

app.post(
  "/api/register",
  authLimiter,
  async (req, res) => {
    try {
      const { username, email, password } = req.body;

      const existingUser = await User.findOne({
        where: {
          [Sequelize.Op.or]: [
            { email: email.toLowerCase() },
            { username: username },
          ],
        },
      });

      if (existingUser) {
        return res.status(409).json({
          message:
            "Un utilisateur avec cet email ou nom d'utilisateur existe déjà",
        });
      }

      const saltRounds = 12;
      const hashedPassword = await bcrypt.hash(password, saltRounds);

      const user = await User.create({
        username,
        email: email.toLowerCase(),
        password: hashedPassword,
      });

      const token = jwt.sign(
        {
          id: user.id,
          username: user.username,
          email: user.email,
        },
        process.env.JWT_SECRET,
        {
          expiresIn: "2h",
          issuer: "kouak-app",
          audience: "kouak-users",
        }
      );

      res.status(201).json({
        message: "Compte créé avec succès",
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
        },
      });
    } catch (error) {
      console.error("Erreur inscription:", error);
      res.status(500).json({ message: "Erreur serveur" });
    }
  }
);

app.post(
  "/api/login",
  authLimiter,
  async (req, res) => {
    try {
      const { email, password } = req.body;
      const clientIp = req.ip;

      const user = await User.findOne({
        where: { email: email.toLowerCase() },
      });

      if (!user) {
        console.warn(
          `[SECURITY] Tentative de connexion avec email inexistant: ${email} - IP: ${clientIp}`
        );
        return res.status(401).json({ message: "Identifiants incorrects" });
      }

      if (user.lockUntil && user.lockUntil > new Date()) {
        const remainingTime = Math.ceil((user.lockUntil - new Date()) / 60000);
        return res.status(423).json({
          message: `Compte verrouillé. Réessayez dans ${remainingTime} minutes.`,
        });
      }

      const validPassword = await bcrypt.compare(password, user.password);

      if (!validPassword) {
        user.loginAttempts += 1;

        if (user.loginAttempts >= 5) {
          user.lockUntil = new Date(Date.now() + 30 * 60000); // 30 minutes
          console.warn(
            `[SECURITY] Compte verrouillé pour ${user.email} - IP: ${clientIp}`
          );
        }

        await user.save();

        return res.status(401).json({ message: "Identifiants incorrects" });
      }

      user.loginAttempts = 0;
      user.lockUntil = null;
      user.isOnline = true;
      await user.save();

      const token = jwt.sign(
        {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
        },
        process.env.JWT_SECRET,
        {
          expiresIn: "2h",
          issuer: "kouak-app",
          audience: "kouak-users",
        }
      );

      console.log(
        `[INFO] Connexion réussie pour ${user.username} - IP: ${clientIp}`
      );

      res.json({
        message: "Connexion réussie",
        token,
        user: {
          id: user.id,
          username: user.username,
          email: user.email,
          role: user.role,
        },
      });
    } catch (error) {
      console.error("Erreur connexion:", error);
      res.status(500).json({ message: "Erreur serveur" });
    }
  }
);

app.get(
  "/api/messages",
  messageLimiter,
  authenticateToken,
  async (req, res) => {
    try {
      const page = parseInt(req.query.page) || 1;
      const limit = parseInt(req.query.limit) || 100;
      const offset = (page - 1) * limit;

      const messages = await Message.findAll({
        where: { isDeleted: false },
        include: [
          {
            model: User,
            as: "author",
            attributes: ["username"],
          },
        ],
        order: [["createdAt", "DESC"]],
        limit,
        offset,
      });

      res.json(messages.reverse());
    } catch (error) {
      res.status(500).json({ message: "Erreur serveur", error: error.message });
    }
  }
);

app.delete("/api/messages/:messageId", authenticateToken, async (req, res) => {
  try {
    const { messageId } = req.params;
    const userId = req.user.id;

    const user = await User.findByPk(userId);
    if (!user || user.role !== "admin") {
      return res.status(403).json({
        message:
          "Accès refusé. Seuls les admins peuvent supprimer les messages.",
      });
    }

    const message = await Message.findByPk(messageId);
    if (!message) {
      return res.status(404).json({ message: "Message non trouvé" });
    }

    if (message.isDeleted) {
      return res
        .status(400)
        .json({ message: "Ce message a déjà été supprimé" });
    }

    await message.update({ isDeleted: true });

    res.json({ message: "Message supprimé avec succès", messageId });
  } catch (error) {
    console.error("Erreur lors de la suppression du message:", error);
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

app.get("/api/users/online", authenticateToken, async (req, res) => {
  try {
    const onlineUsers = await User.findAll({
      where: {
        isOnline: true,
        lockUntil: {
          [Sequelize.Op.or]: [null, { [Sequelize.Op.lt]: new Date() }],
        },
      },
      attributes: ["id", "username", "role"],
      limit: 100,
    });

    res.json(onlineUsers);
  } catch (error) {
    console.error("Erreur utilisateurs en ligne:", error);
    res.status(500).json({ message: "Erreur serveur" });
  }
});

app.get("/api/user/profile", authenticateToken, async (req, res) => {
  try {
    const user = await User.findByPk(req.user.id, {
      attributes: ["id", "username", "email", "role", "createdAt", "isOnline"],
    });

    if (!user) {
      return res.status(404).json({ message: "Utilisateur non trouvé" });
    }

    res.json(user);
  } catch (error) {
    res.status(500).json({ message: "Erreur serveur", error: error.message });
  }
});

// Configuration Socket.io
io.use(socketSecurityMiddleware);
io.use(authenticateSocket);

io.on("connection", (socket) => {
  console.log(`[SOCKET] Connexion: ${socket.username} (ID: ${socket.userId})`);

  User.findByPk(socket.userId).then((user) => {
    if (user) {
      user.update({ isOnline: true });
    }
  });

  let messageCount = 0;
  let messageResetTime = Date.now() + 60000;

  socket.broadcast.emit("user_connected", {
    username: socket.username,
    message: `${socket.username} s'est connecté`,
    timestamp: new Date().toISOString(),
  });

  socket.on("send_message", async (data) => {
    try {
      const now = Date.now();
      if (now > messageResetTime) {
        messageCount = 0;
        messageResetTime = now + 60000;
      }

      if (messageCount >= 30) {
        socket.emit("error", { message: "Trop de messages. Ralentissez." });
        return;
      }

      messageCount++;

      if (!data.message || typeof data.message !== "string") {
        socket.emit("error", { message: "Message invalide" });
        return;
      }

      const cleanMessage = sanitizeMessage(data.message);

      if (cleanMessage.length === 0) {
        socket.emit("error", { message: "Message vide après nettoyage" });
        return;
      }

      const message = await Message.create({
        content: cleanMessage,
        userId: socket.userId,
      });

      const messageWithUser = await Message.findByPk(message.id, {
        include: [
          {
            model: User,
            as: "author",
            attributes: ["username"],
          },
        ],
      });

      const messageData = {
        id: messageWithUser.id,
        content: messageWithUser.content,
        username: messageWithUser.author.username,
        createdAt: messageWithUser.createdAt,
        userId: socket.userId,
      };

      io.emit("new_message", messageData);
    } catch (error) {
      console.error("Erreur envoi message:", error);
      socket.emit("error", { message: "Erreur lors de l'envoi" });
    }
  });

  // Suppression de messages (admin uniquement)
  socket.on("delete_message", async ({ messageId }) => {
    try {
      // Vérifier si l'utilisateur est admin
      if (socket.role !== "admin") {
        return socket.emit("error", {
          message:
            "Accès refusé. Seuls les admins peuvent supprimer les messages.",
        });
      }
      // Validation de l'ID du message
      if (!messageId || isNaN(messageId)) {
        socket.emit("error", { message: "ID de message invalide" });
        return;
      }

      // Trouver le message
      const message = await Message.findByPk(messageId);
      if (!message) {
        socket.emit("error", { message: "Message non trouvé" });
        return;
      }

      if (message.isDeleted) {
        socket.emit("error", { message: "Ce message a déjà été supprimé" });
        return;
      }

      await message.update({ isDeleted: true });

      console.log(
        `[ADMIN] ${socket.username} a supprimé le message ${messageId}`
      );

      io.emit("message_deleted", {
        messageId: parseInt(messageId, 10),
        deletedBy: socket.username,
        deletedAt: new Date().toISOString(),
      });
    } catch (error) {
      console.error("Erreur lors de la suppression du message:", error);
      socket.emit("error", {
        message: "Erreur lors de la suppression du message ici",
      });
    }
  });

  let typingCount = 0;
  let typingResetTime = Date.now() + 10000;

  socket.on("typing", (data) => {
    const now = Date.now();
    if (now > typingResetTime) {
      typingCount = 0;
      typingResetTime = now + 10000;
    }

    if (typingCount >= 20) return;
    typingCount++;

    socket.broadcast.emit("user_typing", {
      username: socket.username,
      isTyping: Boolean(data.isTyping),
    });
  });

  socket.on("disconnect", (reason) => {
    console.log(`[SOCKET] Déconnexion: ${socket.username} - Raison: ${reason}`);

    User.findByPk(socket.userId).then((user) => {
      if (user) {
        user.update({
          isOnline: false,
        });
      }
    });

    socket.broadcast.emit("user_disconnected", {
      username: socket.username,
      message: `${socket.username} s'est déconnecté`,
      timestamp: new Date().toISOString(),
    });
  });

  socket.on("error", (error) => {
    console.error(`[SOCKET] Erreur pour ${socket.username}:`, error);
  });
});

process.on("unhandledRejection", (reason, promise) => {
  console.error("Unhandled Rejection at:", promise, "reason:", reason);
});

process.on("uncaughtException", (error) => {
  console.error("Uncaught Exception:", error);
  process.exit(1);
});

setInterval(async () => {
  try {
    const fiveMinutesAgo = new Date(Date.now() - 5 * 60000);

    await User.update(
      { isOnline: false },
      {
        where: {
          isOnline: true,
        },
      }
    );

    await User.update(
      { lockUntil: null, loginAttempts: 0 },
      {
        where: {
          lockUntil: { [Sequelize.Op.lt]: new Date() },
        },
      }
    );
  } catch (error) {
    console.error("Erreur nettoyage périodique:", error);
  }
}, 60000);

const PORT = process.env.PORT || 5000;

sequelize
  .authenticate()
  .then(() => {
    console.log("✅ Connexion à la base de données établie");
    return sequelize.sync();
  })
  .then(() => {
    server.listen(PORT, () => {
      console.log(`🚀 Serveur Kouak démarré sur le port ${PORT}`);
      console.log(
        `🔒 Mode sécurisé: ${
          process.env.NODE_ENV === "production" ? "PRODUCTION" : "DÉVELOPPEMENT"
        }`
      );
    });
  })
  .catch((err) => {
    console.error("❌ Erreur de démarrage:", err);
    process.exit(1);
  });

// Arrêt gracieux
const gracefulShutdown = async (signal) => {
  console.log(`\n📴 Signal ${signal} reçu, arrêt du serveur...`);

  try {
    // Marquer tous les utilisateurs comme déconnectés
    await User.update({ isOnline: false }, { where: { isOnline: true } });

    await sequelize.close();
    console.log("✅ Base de données fermée proprement");

    server.close(() => {
      console.log("✅ Serveur HTTP fermé");
      process.exit(0);
    });
  } catch (error) {
    console.error("❌ Erreur lors de l'arrêt:", error);
    process.exit(1);
  }
};

process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
