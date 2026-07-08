const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const amqp = require("amqplib");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3003;

app.use(bodyParser.json());

// MongoDB Connection
const MONGO_URI = process.env.MONGO_URI || "mongodb://mongo:27017/notification-services";

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("✓ Connected to MongoDB (Notification Service)"))
  .catch((err) => console.error("Failed to connect to MongoDB:", err.message));

// Schema Definition
const NotificationSchema = new mongoose.Schema({
  userId: { type: String, required: true },
  type: { type: String, required: true },
  message: { type: String, required: true },
  data: { type: mongoose.Schema.Types.Mixed },
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

const Notification = mongoose.model("Notification", NotificationSchema);

// RabbitMQ Connection and Consumer Setup
const AMQP_URL = process.env.AMQP_URL || process.env.RABBITMQ_URI || "amqp://admin:password123@rabbitmq:5672";
let connection;
let channel;

async function connectRabbitMQ(retries = 5, delay = 5000) {
  while (retries) {
    try {
      connection = await amqp.connect(AMQP_URL);
      channel = await connection.createChannel();
      
      // Setup Exchanges (Topic Exchanges)
      await channel.assertExchange("user_events", "topic", { durable: true });
      await channel.assertExchange("task_events", "topic", { durable: true });

      // Setup and Bind Notification User Queue
      const userQueue = "notification.user.queue";
      await channel.assertQueue(userQueue, { durable: true });
      await channel.bindQueue(userQueue, "user_events", "user.#");

      // Setup and Bind Notification Task Queue
      const taskQueue = "notification.task.queue";
      await channel.assertQueue(taskQueue, { durable: true });
      await channel.bindQueue(taskQueue, "task_events", "task.#");

      console.log("✓ Connected to RabbitMQ (Notification Service)");

      // Consume User Events
      channel.consume(userQueue, async (msg) => {
        if (msg !== null) {
          try {
            const eventType = msg.fields.routingKey;
            const data = JSON.parse(msg.content.toString());
            console.log(`Received user event: ${eventType}`, data);
            
            let messageText = `User event triggered: ${eventType}`;
            if (eventType === "user.created") {
              messageText = `Welcome to the platform, ${data.name}! Your account has been successfully created.`;
            } else if (eventType === "user.updated") {
              messageText = `Your profile information has been updated, ${data.name}.`;
            } else if (eventType === "user.deleted") {
              messageText = `The user account for ${data.name} has been deleted.`;
            }

            const notification = new Notification({
              userId: data.userId || "system",
              type: eventType,
              message: messageText,
              data: data
            });

            await notification.save();
            channel.ack(msg);
            console.log("✓ Notification saved for user event");
          } catch (err) {
            console.error("Error processing user event:", err.message);
            // Nack the message and don't requeue if payload is malformed
            channel.nack(msg, false, false);
          }
        }
      });

      // Consume Task Events
      channel.consume(taskQueue, async (msg) => {
        if (msg !== null) {
          try {
            const eventType = msg.fields.routingKey;
            const data = JSON.parse(msg.content.toString());
            console.log(`Received task event: ${eventType}`, data);
            
            let messageText = `Task event triggered: ${eventType}`;
            if (eventType === "task.created") {
              messageText = `A new task "${data.title}" was assigned to you with ${data.priority} priority.`;
            } else if (eventType === "task.updated") {
              messageText = `Task "${data.title}" details have been updated. Status: ${data.status || 'unknown'}.`;
            } else if (eventType === "task.completed") {
              messageText = `Great job! Your task "${data.title}" has been completed.`;
            } else if (eventType === "task.deleted") {
              messageText = `The task "${data.title}" was deleted.`;
            }

            const notification = new Notification({
              userId: data.userId || "system",
              type: eventType,
              message: messageText,
              data: data
            });

            await notification.save();
            channel.ack(msg);
            console.log("✓ Notification saved for task event");
          } catch (err) {
            console.error("Error processing task event:", err.message);
            channel.nack(msg, false, false);
          }
        }
      });

      return;
    } catch (err) {
      console.error(`Failed to connect to RabbitMQ (attempt ${6 - retries}/5):`, err.message);
      await new Promise((resolve) => setTimeout(resolve, delay));
      retries--;
    }
  }
  console.error("Could not establish connection to RabbitMQ. Service will run without messaging integration.");
}

// ==================== ENDPOINTS ====================

// Health check
app.get("/health", (req, res) => {
  res.json({
    status: "healthy",
    service: "notification-services",
    timestamp: new Date()
  });
});

// Create manual notification
app.post("/notify", async (req, res) => {
  const { userId, type, message, data } = req.body;
  try {
    if (!userId || !type || !message) {
      return res.status(400).json({ error: "userId, type, and message are required" });
    }

    const notification = new Notification({ userId, type, message, data });
    await notification.save();
    res.status(201).json(notification);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get notifications for a user
app.get("/notifications", async (req, res) => {
  try {
    const { userId } = req.query;
    const query = {};
    if (userId) {
      query.userId = userId;
    }
    
    const notifications = await Notification.find(query).sort({ createdAt: -1 });
    res.json(notifications);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Mark notification as read
app.put("/notifications/:id/read", async (req, res) => {
  try {
    const notification = await Notification.findByIdAndUpdate(
      req.params.id,
      { read: true },
      { new: true }
    );
    if (!notification) {
      return res.status(404).json({ error: "Notification not found" });
    }
    res.json(notification);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Start service
app.listen(PORT, async () => {
  console.log(`✓ Notification Service running on port ${PORT}`);
  await connectRabbitMQ();
});
