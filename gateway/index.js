const express = require("express");
const proxy = require("express-http-proxy");
const rateLimit = require("express-rate-limit");
const morgan = require("morgan");
const jwt = require("jsonwebtoken");
const dotenv = require("dotenv");
const cors = require("cors");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3000;
const JWT_SECRET = process.env.JWT_SECRET || "your_jwt_secret_key_12345";

// Service URLs (support Docker Compose dns names or localhost)
const USER_SERVICE_URL = process.env.USER_SERVICE_URL || "http://localhost:3001";
const TASK_SERVICE_URL = process.env.TASK_SERVICE_URL || "http://localhost:3002";
const NOTIFICATION_SERVICE_URL = process.env.NOTIFICATION_SERVICE_URL || "http://localhost:3003";

// Request Logging
app.use(morgan("dev"));

// Enable Cross-Origin Resource Sharing (CORS)
app.use(cors());

// Global Rate Limiting (max 100 requests per 15 minutes)
const limiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: { error: "Too many requests from this IP, please try again after 15 minutes" },
  standardHeaders: true,
  legacyHeaders: false,
});
app.use(limiter);

// No express.json() here as it consumes the request body stream, which breaks proxy forwarding.

// JWT Verification Middleware
function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader) {
    return res.status(401).json({ error: "Access token is required. Please authenticate at /users/login or /users/register" });
  }

  const token = authHeader.split(" ")[1];
  if (!token) {
    return res.status(401).json({ error: "Access token format must be: Bearer <token>" });
  }

  jwt.verify(token, JWT_SECRET, (err, decoded) => {
    if (err) {
      return res.status(403).json({ error: "Invalid or expired token" });
    }
    req.user = decoded;
    next();
  });
}

// Public/Private Path Auth filter
const publicPaths = [
  { path: "/users/login", method: "POST" },
  { path: "/users/register", method: "POST" },
  { path: "/users/verify-otp", method: "POST" },
  { path: "/users/health", method: "GET" },
  { path: "/tasks/health", method: "GET" },
  { path: "/notifications/health", method: "GET" },
  { path: "/health", method: "GET" },
  { path: "/", method: "GET" }
];

function authFilter(req, res, next) {
  const isPublic = publicPaths.some(p => {
    if (p.method && req.method !== p.method) return false;
    return req.path === p.path;
  });

  if (isPublic) {
    return next();
  }

  return authenticateJWT(req, res, next);
}

// Apply Auth Filter to all routed requests
app.use(authFilter);

// Proxy Decorator to forward user context to downstreams
function proxyDecorator(proxyReqOpts, srcReq) {
  if (srcReq.user) {
    proxyReqOpts.headers["X-User-Id"] = srcReq.user.userId;
    proxyReqOpts.headers["X-User-Role"] = srcReq.user.role;
    proxyReqOpts.headers["X-User-Email"] = srcReq.user.email;
  }
  return proxyReqOpts;
}

// ==================== REVERSE PROXY ROUTING ====================

// Route users
app.use("/users", proxy(USER_SERVICE_URL, {
  proxyReqOptDecorator: proxyDecorator,
  proxyReqPathResolver: function (req) {
    if (req.url === "/" || req.url === "") {
      return "/users";
    }
    // Forward directly for special endpoints in user-service root
    if (
      req.url.startsWith("/login") ||
      req.url.startsWith("/register") ||
      req.url.startsWith("/verify-otp") ||
      req.url.startsWith("/health") ||
      req.url.startsWith("/search") ||
      req.url.startsWith("/role") ||
      req.url.startsWith("/active") ||
      req.url.startsWith("/stats")
    ) {
      return req.url;
    }
    return "/users" + req.url;
  }
}));

// Route tasks
app.use("/tasks", proxy(TASK_SERVICE_URL, {
  proxyReqOptDecorator: proxyDecorator,
  proxyReqPathResolver: function (req) {
    if (req.url === "/" || req.url === "") {
      return "/tasks";
    }
    if (
      req.url.startsWith("/user") ||
      req.url.startsWith("/status") ||
      req.url.startsWith("/priority") ||
      req.url.startsWith("/filter") ||
      req.url.startsWith("/overdue") ||
      req.url.startsWith("/upcoming") ||
      req.url.startsWith("/search") ||
      req.url.startsWith("/stats") ||
      req.url.startsWith("/health")
    ) {
      return req.url;
    }
    return "/tasks" + req.url;
  }
}));

// Route notifications
app.use("/notifications", proxy(NOTIFICATION_SERVICE_URL, {
  proxyReqOptDecorator: proxyDecorator,
  proxyReqPathResolver: function (req) {
    if (req.url === "/" || req.url === "") {
      return "/notifications";
    }
    if (req.url.startsWith("/health") || req.url.startsWith("/notify")) {
      return req.url;
    }
    return "/notifications" + req.url;
  }
}));

// Gateway Root Endpoint
app.get("/", (req, res) => {
  res.json({
    message: "✓ API Gateway is running",
    endpoints: {
      auth: {
        register: "POST /users/register",
        login: "POST /users/login"
      },
      users: "GET/POST/PUT/DELETE /users",
      tasks: "GET/POST/PUT/DELETE /tasks (Auth Required)",
      notifications: "GET /notifications (Auth Required)"
    }
  });
});

app.get("/health", (req, res) => {
  res.json({ status: "healthy", service: "api-gateway", port: PORT });
});

// Start Gateway
app.listen(PORT, () => {
  console.log(`✓ API Gateway running on port ${PORT}`);
  console.log(`  └─ Proxying /users -> ${USER_SERVICE_URL}`);
  console.log(`  └─ Proxying /tasks -> ${TASK_SERVICE_URL}`);
  console.log(`  └─ Proxying /notifications -> ${NOTIFICATION_SERVICE_URL}`);
});
