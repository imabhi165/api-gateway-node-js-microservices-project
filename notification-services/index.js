const express = require("express");
const mongoose = require("mongoose");
const bodyParser = require("body-parser");
const amqp = require('amqplib')

const app = express();
const PORT = process.env.PORT || 3003;

app.use(bodyParser.json());
const MONGO_URI =
  process.env.MONGO_URI || "mongodb://mongo:27017/task-services";

mongoose
  .connect(MONGO_URI)
  .then(() => console.log("Connected to MongoDB"))
  .catch((err) => console.error("Failed to connect", err));
/*
mongoose
  .connect("mongodb://localhost:27017/task-services", {
    // useNewUrlParser: true,
    // useUnifiedTopology: true,
  })
  .then(() => {
    console.log("connected to mongoDB");
  })
  .catch((err) => {
    console.error("failed to connect to mongDB", err);
  });
*/

const TaskSchema = new mongoose.Schema({
  title: String,
  description: String,
  userId: String,
  createdAt: { type: Date, default: Date.now },
});

const Task = mongoose.model("Task", TaskSchema);
let channel, connection;

async function connectRabbitMQRetries(retries = 5, delay = 3000) {
  while(retries){
    try {
      connection = await amqp.connect('amqp://rabbitmq');
      channel = await connection.createChannel();
      await channel.assertQueue('task_created');
      console.log("connected to RabbitMQ");
      return;
    } catch (err) {
      console.error(`Failed to connect to RabbitMQ, attempt ${retries}/${retries}`, err);
      await new Promise((resolve) => setTimeout(resolve, delay));
      retries--;
    }
  }
  throw new Error("Failed to connect to RabbitMQ after retries");
}

app.get("/tasks", async (req, res) => {
  const tasks = await Task.find();
  res.json(tasks);
});

app.post("/tasks", async (req, res) => {
  const { title, description, userId } = req.body;
  try {
    const task = new Task({ title, description, userId });
    await task.save();
    const message = { taskId: task._id, userId, title }
    if (!channel) {
      return res.status(500).json({ error: "RabbitMQ not connected" });
    }
    channel.sendToQueue('task_created', Buffer.from(JSON.stringify(message)));
    res.status(201).json(task);
  } catch (err) {
    res.status(500).json({ error: "Internal Server Error" });
  }
});

app.listen(PORT, () => {
  console.log(`Task Service running on ${PORT}`);
  connectRabbitMQRetries();
});
