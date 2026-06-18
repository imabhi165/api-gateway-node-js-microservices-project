# Notification Services Microservice

Notification Services is an event-driven microservice responsible for managing notifications, handling async messaging, and coordinating communication across other services in the node-js-microservices ecosystem.

## 📋 Overview

This service handles all notification-related operations including:
- Event-driven notification delivery
- Asynchronous message processing
- RabbitMQ/AMQP integration
- Notification storage and retrieval
- Cross-service communication

## 🏗️ Architecture

```
notification-services/
├── index.js              # Main application file
├── package.json          # Dependencies and scripts
├── .env.example          # Environment variables template
├── .gitignore            # Git ignore rules
├── Dockerfile            # Docker container definition
└── README.md             # This file
```

## 🚀 Quick Start

### Prerequisites
- Node.js v16 or higher
- MongoDB instance
- RabbitMQ instance (for AMQP)
- Docker (optional)

### Installation

1. **Navigate to the service directory**
   ```bash
   cd api-gateway/notification-services
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Setup environment variables**
   ```bash
   cp .env.example .env
   nano .env  # Edit with your configuration
   ```

4. **Start the service**
   ```bash
   # Development mode
   npm start

   # Or run directly with Node
   node index.js
   ```

The service will start on `http://localhost:3003`

## 📦 Dependencies

- **express** (^5.2.1) - Web framework for Node.js
- **mongoose** (^9.7.1) - MongoDB object modeling
- **amqplib** (^2.0.1) - AMQP client library for RabbitMQ
- **dotenv** (^17.4.2) - Environment variable management
- **body-parser** - Middleware for parsing request bodies

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `PORT` | Service port | `3003` | No |
| `MONGO_URI` | MongoDB connection string | `mongodb://mongo:27017/notification-services` | No |
| `NODE_ENV` | Application environment | `development` | No |
| `AMQP_URL` | RabbitMQ connection URL | `amqp://guest:guest@localhost:5672` | No |
| `LOG_LEVEL` | Logging level | `debug` | No |

Example `.env` file:
```env
PORT=3003
MONGO_URI=mongodb://mongo:27017/notification-services
AMQP_URL=amqp://guest:guest@rabbitmq:5672
NODE_ENV=development
LOG_LEVEL=debug
SERVICE_NAME=notification-services
```

## 📡 API Endpoints

### Health Check
```bash
GET /health
```
**Response (200 OK):**
```json
{
  "status": "healthy",
  "service": "notification-services",
  "timestamp": "2026-06-18T10:30:00.000Z"
}
```

### Send Notification
```bash
POST /notify
Content-Type: application/json

{
  "userId": "507f1f77bcf86cd799439010",
  "type": "task-created",
  "message": "Your task has been created",
  "data": {
    "taskId": "507f1f77bcf86cd799439011"
  }
}
```

**Response (201 Created):**
```json
{
  "_id": "507f1f77bcf86cd799439012",
  "userId": "507f1f77bcf86cd799439010",
  "type": "task-created",
  "message": "Your task has been created",
  "data": {
    "taskId": "507f1f77bcf86cd799439011"
  },
  "read": false,
  "createdAt": "2026-06-18T10:35:00.000Z"
}
```

### Get Notifications
```bash
GET /notifications?userId=507f1f77bcf86cd799439010
```

**Response:**
```json
[
  {
    "_id": "507f1f77bcf86cd799439012",
    "userId": "507f1f77bcf86cd799439010",
    "type": "task-created",
    "message": "Your task has been created",
    "read": false,
    "createdAt": "2026-06-18T10:35:00.000Z"
  }
]
```

### Mark Notification as Read
```bash
PUT /notifications/:id/read
```

## 💾 Data Model

### Notification Schema

```javascript
{
  _id: ObjectId,           // MongoDB auto-generated ID
  userId: String,          // Target user ID
  type: String,            // Notification type (task-created, user-updated, etc.)
  message: String,         // Human-readable message
  data: Object,            // Additional notification data
  read: Boolean,           // Read status
  createdAt: Date          // Timestamp of creation
}
```

**Mongoose Definition:**
```javascript
const NotificationSchema = new mongoose.Schema({
  userId: String,
  type: String,
  message: String,
  data: Object,
  read: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});
```

## 🔄 Message Queue Integration

### RabbitMQ Setup

The service uses RabbitMQ for asynchronous event processing:

1. **Queue Types:**
   - `notifications.user-events` - User-related events
   - `notifications.task-events` - Task-related events
   - `notifications.general` - General notifications

2. **Event Publishing:**
   ```javascript
   // Other services publish events
   await channel.assertQueue('notifications.task-events');
   await channel.sendToQueue('notifications.task-events', 
     Buffer.from(JSON.stringify(taskData))
   );
   ```

3. **Event Consumption:**
   ```javascript
   // Notification service subscribes
   await channel.assertQueue('notifications.task-events');
   await channel.consume('notifications.task-events', (msg) => {
     const data = JSON.parse(msg.content.toString());
     // Process notification
   });
   ```

## 🐳 Docker

### Build Docker Image
```bash
docker build -t notification-services:latest .
```

### Run in Docker Container
```bash
docker run -d \
  --name notification-services \
  -p 3003:3003 \
  -e MONGO_URI=mongodb://mongo:27017/notification-services \
  -e AMQP_URL=amqp://guest:guest@rabbitmq:5672 \
  -e NODE_ENV=production \
  notification-services:latest
```

### Using Docker Compose
```bash
cd api-gateway
docker-compose up -d notification-services
```

## 🧪 Testing

```bash
# Run tests
npm test

# Run with coverage
npm run test:coverage
```

### Testing Notifications

```bash
# Test health endpoint
curl http://localhost:3003/health

# Create a notification
curl -X POST http://localhost:3003/notify \
  -H "Content-Type: application/json" \
  -d '{
    "userId": "user123",
    "type": "test",
    "message": "Test notification"
  }'

# Get user notifications
curl http://localhost:3003/notifications?userId=user123
```

## 📊 Database Schema

### MongoDB Collections

**notifications** collection:
```javascript
db.notifications.find()
[
  {
    "_id": ObjectId("507f1f77bcf86cd799439012"),
    "userId": "507f1f77bcf86cd799439010",
    "type": "task-created",
    "message": "Your task has been created",
    "read": false,
    "createdAt": ISODate("2026-06-18T10:35:00.000Z")
  }
]
```

### Recommended Indexes

```javascript
// Query notifications by user
db.notifications.createIndex({ "userId": 1 })

// Sort by creation date
db.notifications.createIndex({ "createdAt": -1 })

// Compound index for efficient user+date queries
db.notifications.createIndex({ "userId": 1, "createdAt": -1 })

// Find unread notifications for user
db.notifications.createIndex({ "userId": 1, "read": 1 })
```

## 🔐 Security Considerations

- **Input Validation**: Validate notification payload
- **User Authorization**: Verify user owns notifications
- **Message Queue Security**: Use credentials for RabbitMQ
- **Error Handling**: Avoid exposing sensitive details
- **Rate Limiting**: Prevent notification spam
- **HTTPS**: Use HTTPS in production
- **Authentication**: Implement JWT for API access

## 🚨 Common Issues

### RabbitMQ Connection Error
**Problem:** `Error: connect ECONNREFUSED localhost:5672`

**Solution:**
```bash
# Verify RabbitMQ is running
docker ps | grep rabbitmq

# Check AMQP_URL in .env
AMQP_URL=amqp://guest:guest@rabbitmq:5672

# Start RabbitMQ locally
docker run -d -p 5672:5672 rabbitmq:latest
```

### MongoDB Connection Error
**Problem:** `Error: connect ECONNREFUSED`

**Solution:**
```bash
# Ensure MongoDB is running
mongosh

# Check MONGO_URI in .env
MONGO_URI=mongodb://mongo:27017/notification-services
```

### Port Already in Use
**Problem:** `Error: listen EADDRINUSE: address already in use :::3003`

**Solution:**
```bash
# Change port in .env
PORT=3010

# Or kill existing process
lsof -i :3003
kill -9 <PID>
```

## 📈 Performance Tips

- Create database indexes on userId, createdAt, and read status
- Implement pagination for notification retrieval
- Use message queues for high-volume events
- Archive old notifications for performance
- Monitor RabbitMQ queue depth
- Implement dead-letter queues for failed messages

## 🔔 Event Types

Common notification event types:

| Event Type | Trigger | Description |
|-----------|---------|-------------|
| `user-created` | User registration | New user account created |
| `task-created` | Task creation | Task assigned to user |
| `task-updated` | Task modification | Task details changed |
| `task-completed` | Task completion | Task marked as done |
| `user-updated` | Profile change | User profile modified |
| `system-alert` | System event | System-level notifications |

## 📚 Related Documentation

- [Main Project README](../../README.md)
- [Express.js Documentation](https://expressjs.com/)
- [Mongoose Documentation](https://mongoosejs.com/)
- [RabbitMQ Documentation](https://www.rabbitmq.com/documentation.html)
- [AMQP Library](https://github.com/amqp-node/amqplib)

## 🤝 Contributing

1. Create a feature branch
2. Implement event handlers properly
3. Test event processing
4. Submit pull request with test results

## 📄 License

ISC License - See LICENSE file in root directory

---

**Service Name:** Notification Services  
**Service Port:** 3003  
**Database:** MongoDB (notification-services)  
**Message Queue:** RabbitMQ (AMQP)  
**Last Updated:** 2026-06-18
