const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const amqp = require("amqplib");

const app = express();
const PORT = process.env.PORT || 3001;
let channel;

app.use(bodyParser.json());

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
  name: String,
  email: { type: String, required: true, unique: true },
  phone: String,
  role: { type: String, default: "user", enum: ["admin", "user", "moderator"] },
  active: { type: Boolean, default: true },
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const User = mongoose.model("User", UserSchema);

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
  const { name, email, phone, role } = req.body;
  try {
    // Validate required fields
    if (!name || !email) {
      return res.status(400).json({ error: "Name and email are required" });
    }

    const user = new User({ name, email, phone, role });
    await user.save();

    // Publish event
    publishEvent("user.created", {
      userId: user._id,
      name: user.name,
      email: user.email,
      role: user.role,
    });

    res.status(201).json(user);
  } catch (err) {
    if (err.code === 11000) {
      res.status(400).json({ error: "Email already exists" });
    } else {
      res.status(500).json({ error: err.message });
    }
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
