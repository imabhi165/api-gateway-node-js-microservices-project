const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const amqp = require("amqplib");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const app = express();
const JWT_SECRET = process.env.JWT_SECRET || "your_jwt_secret_key_12345";
const PORT = process.env.PORT || 3001;
let channel;

app.use(bodyParser.json());
app.use((req, res, next) => {
  console.log(`[User Service] ${req.method} ${req.url} - Body: ${JSON.stringify(req.body)}`);
  next();
});

// RabbitMQ Connection
const RABBITMQ_URI = process.env.RABBITMQ_URI || "amqp://admin:password123@rabbitmq:5672";

async function connectRabbitMQ() {
  try {
    const connection = await amqp.connect(RABBITMQ_URI);
    channel = await connection.createChannel();
    await channel.assertExchange("user_events", "topic", { durable: true });
    console.log("✓ Connected to RabbitMQ");
  } catch (err) {
    console.error("Failed to connect to RabbitMQ:", err.message);
    setTimeout(connectRabbitMQ, 5000);
  }
}

const MONGO_URI =
  process.env.MONGO_URI || "mongodb://mongo:27017/user-services";
mongoose
  .connect(MONGO_URI, {})
  .then(() => {
    console.log("✓ Connected to MongoDB");
  })
  .catch((err) => {
    console.error("Failed to connect to MongoDB", err);
  });

const UserSchema = new mongoose.Schema({
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  password: { type: String, required: true, select: false },
  phone: String,
  role: { type: String, default: "user", enum: ["admin", "user", "moderator"] },
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const User = mongoose.model("User", UserSchema);

const OTPSchema = new mongoose.Schema({
  email: { type: String, required: true },
  code: { type: String, required: true },
  createdAt: { type: Date, default: Date.now, expires: 300 } // TTL index: deletes after 5 mins
});
const OTP = mongoose.model("OTP", OTPSchema);

// Helper function to publish events
function publishEvent(eventType, data) {
  if (channel) {
    channel.publish(
      "user_events",
      eventType,
      Buffer.from(JSON.stringify({
        ...data,
        timestamp: new Date(),
      }))
    );
  }
}

// ==================== ENDPOINTS ====================

// Get all users
app.get("/users", async (req, res) => {
  try {
    const users = await User.find().select("-__v");
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create new user
app.post("/users", async (req, res) => {
  const { name, email, phone, role, password } = req.body;
  try {
    // Validate required fields
    if (!name || !email) {
      return res.status(400).json({ error: "Name and email are required" });
    }

    const rawPassword = password || "password123";
    const hashedPassword = await bcrypt.hash(rawPassword, 10);

    const user = new User({ name, email, password: hashedPassword, phone, role });
    await user.save();

    // Publish event
    publishEvent("user.created", {
      userId: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    const userResponse = user.toObject();
    delete userResponse.password;

    res.status(201).json(userResponse);
  } catch (err) {
    if (err.code === 11000) {
      res.status(400).json({ error: "Email already exists" });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

// Register a new user
app.post("/register", async (req, res) => {
  const { name, email, password, phone, role } = req.body;
  try {
    if (!name || !email || !password) {
      return res.status(400).json({ error: "Name, email, and password are required" });
    }

    // Check if user already exists
    const existingUser = await User.findOne({ email });
    if (existingUser) {
      if (existingUser.active) {
        return res.status(400).json({ error: "Email already exists" });
      } else {
        // Remove inactive user to re-register
        await User.deleteOne({ email, active: false });
      }
    }

    const hashedPassword = await bcrypt.hash(password, 10);
    const user = new User({
      name,
      email,
      password: hashedPassword,
      phone,
      role,
      active: false // Inactive until OTP verification
    });
    await user.save();

    // Generate random 6-digit OTP
    const otpCode = Math.floor(100000 + Math.random() * 900000).toString();
    
    // Save OTP to DB
    await OTP.deleteMany({ email }); // Delete any prior OTPs
    const otpRecord = new OTP({ email, code: otpCode });
    await otpRecord.save();

    // Print OTP in Console for verification
    console.log("\n========================================");
    console.log(`✉️  DEVELOPMENT OTP CODE FOR ${email}: ${otpCode}`);
    console.log("========================================\n");

    res.status(201).json({
      message: "Registration successful. Please verify the OTP sent to your email.",
      email,
      _id: user._id,
      // For E2E tests, return the OTP directly in response in development mode
      otp: process.env.NODE_ENV !== "production" ? otpCode : undefined
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Verify OTP
app.post("/verify-otp", async (req, res) => {
  const { email, otp } = req.body;
  try {
    if (!email || !otp) {
      return res.status(400).json({ error: "Email and OTP code are required" });
    }

    const record = await OTP.findOne({ email, code: otp });
    if (!record) {
      return res.status(400).json({ error: "Invalid or expired OTP" });
    }

    // Activate the user
    const user = await User.findOneAndUpdate(
      { email },
      { active: true },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ error: "User profile not found" });
    }

    // Delete the verified OTP
    await OTP.deleteOne({ _id: record._id });

    // Publish event now that user is verified!
    publishEvent("user.created", {
      userId: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    res.json({
      message: "Account verified successfully! You can now log in.",
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// User Login
app.post("/login", async (req, res) => {
  const { email, password } = req.body;
  try {
    if (!email || !password) {
      return res.status(400).json({ error: "Email and password are required" });
    }

    // Only allow verified (active: true) users to log in
    const user = await User.findOne({ email }).select("+password");
    if (!user) {
      return res.status(401).json({ error: "Invalid credentials" });
    }
    
    if (!user.active) {
      return res.status(403).json({ error: "Account not verified. Please verify using OTP first." });
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ error: "Invalid credentials" });
    }

    const token = jwt.sign(
      { userId: user._id, email: user.email, role: user.role },
      JWT_SECRET,
      { expiresIn: "24h" }
    );

    res.json({
      token,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user by ID
app.get("/users/:id", async (req, res) => {
  try {
    const user = await User.findById(req.params.id).select("-__v");
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }
    res.json(user);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update user
app.put("/users/:id", async (req, res) => {
  try {
    const { name, email, phone, role, active } = req.body;
    const user = await User.findByIdAndUpdate(
      req.params.id,
      {
        name,
        email,
        phone,
        role,
        active,
        updatedAt: new Date(),
      },
      { new: true, runValidators: true }
    );

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Publish event
    publishEvent("user.updated", {
      userId: user._id,
      name: user.name,
      email: user.email,
    });

    res.json(user);
  } catch (err) {
    if (err.code === 11000) {
      res.status(400).json({ error: "Email already exists" });
    } else {
      res.status(500).json({ error: err.message });
    }
  }
});

// Delete user
app.delete("/users/:id", async (req, res) => {
  try {
    const user = await User.findByIdAndDelete(req.params.id);
    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    // Publish event
    publishEvent("user.deleted", {
      userId: user._id,
      name: user.name,
      email: user.email,
    });

    res.json({ message: "User deleted successfully", user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search users
app.get("/search", async (req, res) => {
  try {
    const { q, role, active } = req.query;
    const query = {};

    if (q) {
      query.$or = [
        { name: { $regex: q, $options: "i" } },
        { email: { $regex: q, $options: "i" } },
      ];
    }

    if (role) {
      query.role = role;
    }

    if (active !== undefined) {
      query.active = active === "true";
    }

    const users = await User.find(query).select("-__v");
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get users by role
app.get("/role/:role", async (req, res) => {
  try {
    const users = await User.find({ role: req.params.role }).select("-__v");
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get active users only
app.get("/active/status", async (req, res) => {
  try {
    const users = await User.find({ active: true }).select("-__v");
    res.json(users);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Deactivate user
app.put("/users/:id/deactivate", async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { active: false, updatedAt: new Date() },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    publishEvent("user.deactivated", {
      userId: user._id,
      email: user.email,
    });

    res.json({ message: "User deactivated successfully", user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Activate user
app.put("/users/:id/activate", async (req, res) => {
  try {
    const user = await User.findByIdAndUpdate(
      req.params.id,
      { active: true, updatedAt: new Date() },
      { new: true }
    );

    if (!user) {
      return res.status(404).json({ error: "User not found" });
    }

    publishEvent("user.activated", {
      userId: user._id,
      email: user.email,
    });

    res.json({ message: "User activated successfully", user });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user count
app.get("/stats/count", async (req, res) => {
  try {
    const totalUsers = await User.countDocuments();
    const activeUsers = await User.countDocuments({ active: true });
    const adminUsers = await User.countDocuments({ role: "admin" });

    res.json({
      totalUsers,
      activeUsers,
      adminUsers,
      inactiveUsers: totalUsers - activeUsers,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "healthy", service: "user-service", port: PORT });
});

// Start server
app.listen(PORT, async () => {
  await connectRabbitMQ();
  console.log(`✓ User Service running on port ${PORT}`);
});
