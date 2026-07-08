const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const amqp = require("amqplib");

const app = express();
const PORT = process.env.PORT || 3002;
let channel;

app.use(bodyParser.json());

// RabbitMQ Connection
const RABBITMQ_URI = process.env.RABBITMQ_URI || "amqp://admin:password123@rabbitmq:5672";

async function connectRabbitMQ() {
  try {
    const connection = await amqp.connect(RABBITMQ_URI);
    channel = await connection.createChannel();
    await channel.assertExchange("task_events", "topic", { durable: true });
    console.log("✓ Connected to RabbitMQ");
  } catch (err) {
    console.error("Failed to connect to RabbitMQ:", err.message);
    setTimeout(connectRabbitMQ, 5000);
  }
}

const MONGO_URI =
  process.env.MONGO_URI || "mongodb://mongo:27017/task-services";

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("✓ Connected to MongoDB"))
  .catch((err) => console.error("Failed to connect to MongoDB", err));

const TaskSchema = new mongoose.Schema({
  title: { type: String, required: true },
  description: String,
  userId: { type: String, required: true },
  status: {
    type: String,
    enum: ["pending", "in-progress", "completed", "cancelled"],
    default: "pending",
  },
  priority: {
    type: String,
    enum: ["low", "medium", "high"],
    default: "medium",
  },
  dueDate: Date,
  tags: [String],
  assignedBy: String,
  completedAt: Date,
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now },
});

const Task = mongoose.model("Task", TaskSchema);

// Helper function to publish events
function publishEvent(eventType, data) {
  if (channel) {
    channel.publish(
      "task_events",
      eventType,
      Buffer.from(JSON.stringify({
        ...data,
        timestamp: new Date(),
      }))
    );
  }
}

// ==================== ENDPOINTS ====================

// Get all tasks
app.get("/tasks", async (req, res) => {
  try {
    const headerUserId = req.headers["x-user-id"];
    const headerUserRole = req.headers["x-user-role"];
    const query = {};

    // If request comes through API Gateway and user is not an admin, filter tasks by their user ID
    if (headerUserId && headerUserRole !== "admin") {
      query.userId = headerUserId;
    }

    const tasks = await Task.find(query).select("-__v").sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Create new task
app.post("/tasks", async (req, res) => {
  const { title, description, priority, dueDate, tags, assignedBy } = req.body;
  // Resolve userId from gateway headers or fallback to request body for backward compatibility
  const userId = req.headers["x-user-id"] || req.body.userId;
  
  try {
    if (!title || !userId) {
      return res.status(400).json({ error: "Title and userId are required" });
    }

    const task = new Task({
      title,
      description,
      userId,
      priority,
      dueDate,
      tags,
      assignedBy,
    });
    await task.save();

    // Publish event
    publishEvent("task.created", {
      taskId: task._id,
      title: task.title,
      userId: task.userId,
      priority: task.priority,
    });

    res.status(201).json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get task by ID
app.get("/tasks/:id", async (req, res) => {
  try {
    const task = await Task.findById(req.params.id).select("-__v");
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }
    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update task
app.put("/tasks/:id", async (req, res) => {
  try {
    const { title, description, status, priority, dueDate, tags } = req.body;
    const task = await Task.findByIdAndUpdate(
      req.params.id,
      {
        title,
        description,
        status,
        priority,
        dueDate,
        tags,
        updatedAt: new Date(),
      },
      { new: true, runValidators: true }
    );

    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    // Publish event
    publishEvent("task.updated", {
      taskId: task._id,
      title: task.title,
      status: task.status,
    });

    res.json(task);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete task
app.delete("/tasks/:id", async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    // Publish event
    publishEvent("task.deleted", {
      taskId: task._id,
      title: task.title,
    });

    res.json({ message: "Task deleted successfully", task });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark task as complete
app.put("/tasks/:id/complete", async (req, res) => {
  try {
    const task = await Task.findByIdAndUpdate(
      req.params.id,
      {
        status: "completed",
        completedAt: new Date(),
        updatedAt: new Date(),
      },
      { new: true }
    );

    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    // Publish event
    publishEvent("task.completed", {
      taskId: task._id,
      title: task.title,
      userId: task.userId,
      completedAt: task.completedAt,
    });

    res.json({ message: "Task marked as complete", task });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get tasks by user
app.get("/user/:userId", async (req, res) => {
  try {
    const tasks = await Task.find({ userId: req.params.userId })
      .select("-__v")
      .sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get tasks by status
app.get("/status/:status", async (req, res) => {
  try {
    const tasks = await Task.find({ status: req.params.status })
      .select("-__v")
      .sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get tasks by priority
app.get("/priority/:priority", async (req, res) => {
  try {
    const tasks = await Task.find({ priority: req.params.priority })
      .select("-__v")
      .sort({ dueDate: 1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Filter tasks
app.get("/filter", async (req, res) => {
  try {
    const { userId, status, priority, tags } = req.query;
    const query = {};

    if (userId) query.userId = userId;
    if (status) query.status = status;
    if (priority) query.priority = priority;
    if (tags) {
      query.tags = { $in: tags.split(",") };
    }

    const tasks = await Task.find(query).select("-__v").sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get overdue tasks
app.get("/overdue/list", async (req, res) => {
  try {
    const tasks = await Task.find({
      dueDate: { $lt: new Date() },
      status: { $ne: "completed" },
    })
      .select("-__v")
      .sort({ dueDate: 1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get upcoming tasks (next 7 days)
app.get("/upcoming/list", async (req, res) => {
  try {
    const now = new Date();
    const weekFromNow = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000);

    const tasks = await Task.find({
      dueDate: { $gte: now, $lte: weekFromNow },
      status: { $ne: "completed" },
    })
      .select("-__v")
      .sort({ dueDate: 1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Search tasks
app.get("/search", async (req, res) => {
  try {
    const { q, userId } = req.query;
    const query = {
      $or: [
        { title: { $regex: q, $options: "i" } },
        { description: { $regex: q, $options: "i" } },
      ],
    };

    if (userId) {
      query.userId = userId;
    }

    const tasks = await Task.find(query).select("-__v");
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get task statistics
app.get("/stats/summary", async (req, res) => {
  try {
    const totalTasks = await Task.countDocuments();
    const pendingTasks = await Task.countDocuments({ status: "pending" });
    const inProgressTasks = await Task.countDocuments({
      status: "in-progress",
    });
    const completedTasks = await Task.countDocuments({ status: "completed" });
    const highPriorityTasks = await Task.countDocuments({ priority: "high" });

    res.json({
      totalTasks,
      pendingTasks,
      inProgressTasks,
      completedTasks,
      cancelledTasks: totalTasks - pendingTasks - inProgressTasks - completedTasks,
      highPriorityTasks,
      completionRate: Math.round((completedTasks / totalTasks) * 100) || 0,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get user task statistics
app.get("/stats/user/:userId", async (req, res) => {
  try {
    const userId = req.params.userId;
    const totalTasks = await Task.countDocuments({ userId });
    const completedTasks = await Task.countDocuments({
      userId,
      status: "completed",
    });
    const pendingTasks = await Task.countDocuments({
      userId,
      status: "pending",
    });

    res.json({
      userId,
      totalTasks,
      completedTasks,
      pendingTasks,
      inProgressTasks: totalTasks - completedTasks - pendingTasks,
      completionRate: Math.round((completedTasks / totalTasks) * 100) || 0,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Health check
app.get("/health", (req, res) => {
  res.json({ status: "healthy", service: "task-service", port: PORT });
});

// Start server
app.listen(PORT, async () => {
  await connectRabbitMQ();
  console.log(`✓ Task Service running on port ${PORT}`);
});
