const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const jwt = require("jsonwebtoken");
const { User } = require("./models");
require("dotenv").config();

const helmetConfig = helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      styleSrc: ["'self'", "https:"],
      scriptSrc: ["'self'"],
      imgSrc: ["'self'", "data:", "https:"],
      connectSrc: ["'self'"],
      objectSrc: ["'none'"],
    },
  },
  hsts: true,
  referrerPolicy: { policy: "no-referrer" },
  frameguard: true,
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: {
    message: "Trop de tentatives de connexion. Réessayez dans 15 minutes.",
  },
  standardHeaders: true,
  legacyHeaders: false,
});

const messageLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 100,
  message: {
    error: "Trop de messages envoyés.",
  },
});

const sanitizeMessage = (message) => {
  return message
    .trim()
    .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, "")
    .replace(/javascript:/gi, "")
    .replace(/on\w+\s*=\s*["'][^"']*["']/gi, "")
    .slice(0, 1000);
};

const securityLogger = (req, res, next) => {
  const timestamp = new Date().toISOString();
  const ip =
    req.ip || (req.connection && req.connection.remoteAddress) || "unknown";
  const userAgent = req.get("User-Agent") || "Unknown";

  console.log(
    `[${timestamp}] ${req.method} ${req.originalUrl} - IP: ${ip} - UserAgent: ${userAgent}`
  );

  if (req.originalUrl.includes("/login") && req.method === "POST") {
    res.on("finish", () => {
      if (res.statusCode === 401) {
        console.warn(
          `[SECURITY] Échec de connexion - IP: ${ip} - Email: ${req.body.email}`
        );
      }
    });
  }

  next();
};

const socketRateLimit = new Map();

const socketSecurityMiddleware = (socket, next) => {
  const clientIp =
    socket.handshake.address || socket.conn?.remoteAddress || "unknown";
  const now = Date.now();

  for (const [ip, data] of socketRateLimit.entries()) {
    if (now - data.firstRequest > 60000) {
      socketRateLimit.delete(ip);
    }
  }

  if (!socketRateLimit.has(clientIp)) {
    socketRateLimit.set(clientIp, {
      count: 1,
      firstRequest: now,
    });
  } else {
    const data = socketRateLimit.get(clientIp);
    data.count++;

    if (data.count > 100) {
      return next(new Error("Trop de requêtes"));
    } else {
      socketRateLimit.set(clientIp, data);
    }
  }

  next();
};

const authenticateSocket = async (socket, next) => {
  try {
    let token = socket.handshake.auth?.token;
    if (!token) {
      const authHeader = socket.handshake.headers?.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        token = authHeader.split(" ")[1];
      }
    }

    if (!token) {
      console.warn(
        "[SOCKET AUTH] Token manquant pour connexion socket",
        socket.id
      );
      return next(new Error("Token manquant"));
    }

    let payload;
    try {
      payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
      console.warn("[SOCKET AUTH] Token invalide:", err.message);
      return next(new Error("Token invalide"));
    }

    socket.userId = payload.id;
    socket.username = payload.username || payload.email || `user_${payload.id}`;

    const user = await User.findByPk(payload.id);
    if (!user) {
      console.warn(`[SOCKET AUTH] Utilisateur introuvable id=${payload.id}`);
      return next(new Error("Utilisateur introuvable"));
    }
    socket.role = user.role;

    return next();
  } catch (err) {
    console.error("[SOCKET AUTH] Erreur inattendue:", err);
    return next(new Error("Unauthorized"));
  }
};

const csrfProtection = (req, res, next) => {
  if (req.method !== "GET") {
    const origin = req.get("Origin");
    const allowedOrigins = process.env.ALLOWED_ORIGINS?.split(",") || [
      "http://localhost:5173",
    ];

    if (!origin || !allowedOrigins.includes(origin)) {
      return res.status(403).json({ message: "Origine non autorisée" });
    }
  }
  next();
};

module.exports = {
  helmetConfig,
  authLimiter,
  messageLimiter,
  authenticateSocket,
  sanitizeMessage,
  securityLogger,
  socketSecurityMiddleware,
  csrfProtection,
};
