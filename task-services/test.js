const request = require("supertest");
const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");

// Mock RabbitMQ
jest.mock("amqplib", () => ({
  connect: jest.fn().mockResolvedValue({
    createChannel: jest.fn().mockResolvedValue({
      assertExchange: jest.fn().mockResolvedValue({}),
      publish: jest.fn(),
    }),
  }),
}));

const app = express();
app.use(bodyParser.json());

// ==================== SETUP (copied from index.js) ====================

let channel;
const RABBITMQ_URI = "amqp://admin:password123@rabbitmq:5672";

async function connectRabbitMQ() {
  try {
    const amqp = require("amqplib");
    const connection = await amqp.connect(RABBITMQ_URI);
    channel = await connection.createChannel();
    await channel.assertExchange("task_events", "topic", { durable: true });
  } catch (err) {
    console.error("Failed to connect to RabbitMQ:", err.message);
  }
}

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

// ==================== ROUTES ====================

app.get("/tasks", async (req, res) => {
  try {
    const tasks = await Task.find().select("-__v").sort({ createdAt: -1 });
    res.json(tasks);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.post("/tasks", async (req, res) => {
  const { title, description, userId, priority, dueDate, tags, assignedBy } = req.body;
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

app.delete("/tasks/:id", async (req, res) => {
  try {
    const task = await Task.findByIdAndDelete(req.params.id);
    if (!task) {
      return res.status(404).json({ error: "Task not found" });
    }

    publishEvent("task.deleted", {
      taskId: task._id,
      title: task.title,
    });

    res.json({ message: "Task deleted successfully", task });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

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

app.get("/health", (req, res) => {
  res.json({ status: "healthy", service: "task-service", port: 3002 });
});

// ==================== TESTS ====================

describe("Task Service API", () => {
  beforeAll(async () => {
    const MONGO_URI = process.env.MONGO_TEST_URI || "mongodb://localhost:27017/task-services-test";
    await mongoose.connect(MONGO_URI, { useNewUrlParser: true, useUnifiedTopology: true });
  });

  afterAll(async () => {
    await Task.deleteMany({});
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await Task.deleteMany({});
  });

  describe("POST /tasks", () => {
    test("should create a new task", async () => {
      const taskData = {
        title: "Test Task",
        description: "Test Description",
        userId: "user123",
        priority: "high",
        tags: ["urgent", "important"],
      };

      const response = await request(app)
        .post("/tasks")
        .send(taskData)
        .expect(201);

      expect(response.body).toHaveProperty("_id");
      expect(response.body.title).toBe(taskData.title);
      expect(response.body.userId).toBe(taskData.userId);
      expect(response.body.status).toBe("pending");
      expect(response.body.priority).toBe("high");
    });

    test("should return 400 if title is missing", async () => {
      const taskData = {
        description: "Test Description",
        userId: "user123",
      };

      const response = await request(app)
        .post("/tasks")
        .send(taskData)
        .expect(400);

      expect(response.body).toHaveProperty("error");
      expect(response.body.error).toContain("Title and userId are required");
    });

    test("should return 400 if userId is missing", async () => {
      const taskData = {
        title: "Test Task",
        description: "Test Description",
      };

      const response = await request(app)
        .post("/tasks")
        .send(taskData)
        .expect(400);

      expect(response.body).toHaveProperty("error");
    });
  });

  describe("GET /tasks", () => {
    test("should return all tasks", async () => {
      await Task.create({
        title: "Task 1",
        userId: "user123",
      });
      await Task.create({
        title: "Task 2",
        userId: "user456",
      });

      const response = await request(app)
        .get("/tasks")
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(2);
    });

    test("should return empty array if no tasks", async () => {
      const response = await request(app)
        .get("/tasks")
        .expect(200);

      expect(Array.isArray(response.body)).toBe(true);
      expect(response.body.length).toBe(0);
    });
  });

  describe("GET /tasks/:id", () => {
    test("should return task by id", async () => {
      const task = await Task.create({
        title: "Test Task",
        userId: "user123",
      });

      const response = await request(app)
        .get(`/tasks/${task._id}`)
        .expect(200);

      expect(response.body._id).toEqual(task._id.toString());
      expect(response.body.title).toBe("Test Task");
    });

    test("should return 404 for non-existent task", async () => {
      const fakeId = new mongoose.Types.ObjectId();

      const response = await request(app)
        .get(`/tasks/${fakeId}`)
        .expect(404);

      expect(response.body).toHaveProperty("error");
    });
  });

  describe("PUT /tasks/:id", () => {
    test("should update task", async () => {
      const task = await Task.create({
        title: "Original Title",
        userId: "user123",
        status: "pending",
      });

      const updateData = {
        title: "Updated Title",
        status: "in-progress",
        priority: "high",
      };

      const response = await request(app)
        .put(`/tasks/${task._id}`)
        .send(updateData)
        .expect(200);

      expect(response.body.title).toBe("Updated Title");
      expect(response.body.status).toBe("in-progress");
      expect(response.body.priority).toBe("high");
    });

    test("should return 404 for non-existent task", async () => {
      const fakeId = new mongoose.Types.ObjectId();

      const response = await request(app)
        .put(`/tasks/${fakeId}`)
        .send({ title: "Updated" })
        .expect(404);

      expect(response.body).toHaveProperty("error");
    });
  });

  describe("DELETE /tasks/:id", () => {
    test("should delete task", async () => {
      const task = await Task.create({
        title: "Test Task",
        userId: "user123",
      });

      const response = await request(app)
        .delete(`/tasks/${task._id}`)
        .expect(200);

      expect(response.body.message).toContain("deleted successfully");

      const deletedTask = await Task.findById(task._id);
      expect(deletedTask).toBeNull();
    });

    test("should return 404 for non-existent task", async () => {
      const fakeId = new mongoose.Types.ObjectId();

      const response = await request(app)
        .delete(`/tasks/${fakeId}`)
        .expect(404);

      expect(response.body).toHaveProperty("error");
    });
  });

  describe("PUT /tasks/:id/complete", () => {
    test("should mark task as complete", async () => {
      const task = await Task.create({
        title: "Test Task",
        userId: "user123",
        status: "in-progress",
      });

      const response = await request(app)
        .put(`/tasks/${task._id}/complete`)
        .expect(200);

      expect(response.body.task.status).toBe("completed");
      expect(response.body.task).toHaveProperty("completedAt");
    });
  });

  describe("GET /user/:userId", () => {
    test("should return tasks by user", async () => {
      await Task.create({ title: "Task 1", userId: "user123" });
      await Task.create({ title: "Task 2", userId: "user123" });
      await Task.create({ title: "Task 3", userId: "user456" });

      const response = await request(app)
        .get("/user/user123")
        .expect(200);

      expect(response.body.length).toBe(2);
      expect(response.body[0].userId).toBe("user123");
    });
  });

  describe("GET /status/:status", () => {
    test("should return tasks by status", async () => {
      await Task.create({ title: "Task 1", userId: "user123", status: "pending" });
      await Task.create({ title: "Task 2", userId: "user123", status: "completed" });
      await Task.create({ title: "Task 3", userId: "user456", status: "pending" });

      const response = await request(app)
        .get("/status/pending")
        .expect(200);

      expect(response.body.length).toBe(2);
      expect(response.body[0].status).toBe("pending");
    });
  });

  describe("GET /priority/:priority", () => {
    test("should return tasks by priority", async () => {
      await Task.create({ title: "Task 1", userId: "user123", priority: "high" });
      await Task.create({ title: "Task 2", userId: "user123", priority: "low" });
      await Task.create({ title: "Task 3", userId: "user456", priority: "high" });

      const response = await request(app)
        .get("/priority/high")
        .expect(200);

      expect(response.body.length).toBe(2);
      expect(response.body[0].priority).toBe("high");
    });
  });

  describe("GET /filter", () => {
    test("should filter tasks by userId and status", async () => {
      await Task.create({ title: "Task 1", userId: "user123", status: "pending" });
      await Task.create({ title: "Task 2", userId: "user123", status: "completed" });
      await Task.create({ title: "Task 3", userId: "user456", status: "pending" });

      const response = await request(app)
        .get("/filter?userId=user123&status=pending")
        .expect(200);

      expect(response.body.length).toBe(1);
      expect(response.body[0].userId).toBe("user123");
      expect(response.body[0].status).toBe("pending");
    });

    test("should filter tasks by tags", async () => {
      await Task.create({ title: "Task 1", userId: "user123", tags: ["urgent"] });
      await Task.create({ title: "Task 2", userId: "user123", tags: ["normal"] });
      await Task.create({ title: "Task 3", userId: "user456", tags: ["urgent"] });

      const response = await request(app)
        .get("/filter?tags=urgent")
        .expect(200);

      expect(response.body.length).toBe(2);
    });
  });

  describe("GET /search", () => {
    test("should search tasks by title", async () => {
      await Task.create({ title: "Important Meeting", userId: "user123" });
      await Task.create({ title: "Buy Groceries", userId: "user123" });

      const response = await request(app)
        .get("/search?q=meeting")
        .expect(200);

      expect(response.body.length).toBe(1);
      expect(response.body[0].title).toContain("Meeting");
    });

    test("should search tasks by description", async () => {
      await Task.create({
        title: "Task 1",
        description: "Urgent meeting with client",
        userId: "user123",
      });
      await Task.create({
        title: "Task 2",
        description: "Regular daily standup",
        userId: "user123",
      });

      const response = await request(app)
        .get("/search?q=client")
        .expect(200);

      expect(response.body.length).toBe(1);
    });

    test("should search with userId filter", async () => {
      await Task.create({ title: "Test", userId: "user123" });
      await Task.create({ title: "Test", userId: "user456" });

      const response = await request(app)
        .get("/search?q=test&userId=user123")
        .expect(200);

      expect(response.body.length).toBe(1);
      expect(response.body[0].userId).toBe("user123");
    });
  });

  describe("GET /stats/summary", () => {
    test("should return task statistics", async () => {
      await Task.create({ title: "Task 1", userId: "user123", status: "pending" });
      await Task.create({ title: "Task 2", userId: "user123", status: "completed" });
      await Task.create({ title: "Task 3", userId: "user456", status: "in-progress", priority: "high" });

      const response = await request(app)
        .get("/stats/summary")
        .expect(200);

      expect(response.body.totalTasks).toBe(3);
      expect(response.body.pendingTasks).toBe(1);
      expect(response.body.completedTasks).toBe(1);
      expect(response.body.inProgressTasks).toBe(1);
      expect(response.body.highPriorityTasks).toBe(1);
      expect(response.body).toHaveProperty("completionRate");
    });
  });

  describe("GET /stats/user/:userId", () => {
    test("should return user task statistics", async () => {
      await Task.create({ title: "Task 1", userId: "user123", status: "pending" });
      await Task.create({ title: "Task 2", userId: "user123", status: "completed" });
      await Task.create({ title: "Task 3", userId: "user456", status: "pending" });

      const response = await request(app)
        .get("/stats/user/user123")
        .expect(200);

      expect(response.body.userId).toBe("user123");
      expect(response.body.totalTasks).toBe(2);
      expect(response.body.completedTasks).toBe(1);
      expect(response.body.pendingTasks).toBe(1);
    });
  });

  describe("GET /health", () => {
    test("should return health status", async () => {
      const response = await request(app)
        .get("/health")
        .expect(200);

      expect(response.body.status).toBe("healthy");
      expect(response.body.service).toBe("task-service");
    });
  });
});
