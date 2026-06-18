# Task Services Microservice

Task Services is a microservice dedicated to managing tasks, tracking task status, and associating tasks with users within the node-js-microservices ecosystem.

## 📋 Overview

This service manages all task-related operations including:
- Task creation and management
- Task retrieval and filtering
- Task updates and status changes
- User-task association
- Task lifecycle tracking with timestamps

## 🏗️ Architecture

```
task-services/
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
- Docker (optional)

### Installation

1. **Navigate to the service directory**
   ```bash
   cd api-gateway/task-services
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

The service will start on `http://localhost:3002`

## 📦 Dependencies

- **express** (^5.2.1) - Web framework for Node.js
- **mongoose** (^9.7.0) - MongoDB object modeling
- **body-parser** - Middleware for parsing request bodies

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `PORT` | Service port | `3002` | No |
| `MONGO_URI` | MongoDB connection string | `mongodb://mongo:27017/task-services` | No |
| `NODE_ENV` | Application environment | `development` | No |
| `LOG_LEVEL` | Logging level | `debug` | No |

Example `.env` file:
```env
PORT=3002
MONGO_URI=mongodb://mongo:27017/task-services
NODE_ENV=development
LOG_LEVEL=debug
SERVICE_NAME=task-services
```

## 📡 API Endpoints

### Get All Tasks
```bash
GET /tasks
```
**Response:**
```json
[
  {
    "_id": "507f1f77bcf86cd799439011",
    "title": "Complete project",
    "description": "Finish the microservices project",
    "userId": "507f1f77bcf86cd799439010",
    "createdAt": "2026-06-18T10:30:00.000Z"
  }
]
```

### Create Task
```bash
POST /tasks
Content-Type: application/json

{
  "title": "Write documentation",
  "description": "Create comprehensive API documentation",
  "userId": "507f1f77bcf86cd799439010"
}
```

**Response (201 Created):**
```json
{
  "_id": "507f1f77bcf86cd799439012",
  "title": "Write documentation",
  "description": "Create comprehensive API documentation",
  "userId": "507f1f77bcf86cd799439010",
  "createdAt": "2026-06-18T10:35:00.000Z"
}
```

### Get Task by ID
```bash
GET /tasks/:id
```

### Update Task
```bash
PUT /tasks/:id
Content-Type: application/json

{
  "title": "Updated task title",
  "description": "Updated description",
  "userId": "507f1f77bcf86cd799439010"
}
```

### Delete Task
```bash
DELETE /tasks/:id
```

## 💾 Data Model

### Task Schema

```javascript
{
  _id: ObjectId,           // MongoDB auto-generated ID
  title: String,           // Task title
  description: String,     // Task description
  userId: String,          // Associated user ID
  createdAt: Date          // Timestamp of creation
}
```

**Mongoose Definition:**
```javascript
const TaskSchema = new mongoose.Schema({
  title: String,
  description: String,
  userId: String,
  createdAt: { type: Date, default: Date.now }
});
```

## 🐳 Docker

### Build Docker Image
```bash
docker build -t task-services:latest .
```

### Run in Docker Container
```bash
docker run -d \
  --name task-services \
  -p 3002:3002 \
  -e MONGO_URI=mongodb://mongo:27017/task-services \
  -e NODE_ENV=production \
  task-services:latest
```

### Using Docker Compose
```bash
cd api-gateway
docker-compose up -d task-services
```

## 🧪 Testing

```bash
# Run tests
npm test

# Run with coverage
npm run test:coverage
```

Current test setup uses placeholder. See `package.json` for test scripts.

## 📊 Database Schema

### MongoDB Collections

**tasks** collection:
```javascript
db.tasks.find()
[
  {
    "_id": ObjectId("507f1f77bcf86cd799439011"),
    "title": "Complete project",
    "description": "Finish the microservices project",
    "userId": "507f1f77bcf86cd799439010",
    "createdAt": ISODate("2026-06-18T10:30:00.000Z")
  }
]
```

### Recommended Indexes

For optimal query performance, create the following indexes:

```javascript
// Index for user-based task queries
db.tasks.createIndex({ "userId": 1 })

// Index for creation date sorting
db.tasks.createIndex({ "createdAt": -1 })

// Compound index for user and date
db.tasks.createIndex({ "userId": 1, "createdAt": -1 })
```

## 🔐 Security Considerations

- **Input Validation**: Validate task title and description
- **User Verification**: Verify user exists before creating task
- **Error Handling**: Avoid exposing MongoDB error details
- **Authentication**: Implement JWT/OAuth for production
- **Rate Limiting**: Add rate limiting to prevent abuse
- **HTTPS**: Use HTTPS in production
- **Authorization**: Ensure users can only access their tasks

## 🚨 Common Issues

### MongoDB Connection Error
**Problem:** `Error: connect ECONNREFUSED`

**Solution:**
```bash
# For Docker setup
docker ps | grep mongo

# Check MONGO_URI in .env
MONGO_URI=mongodb://mongo:27017/task-services
```

### Port Already in Use
**Problem:** `Error: listen EADDRINUSE: address already in use :::3002`

**Solution:**
```bash
# Change port in .env
PORT=3010

# Or kill existing process
lsof -i :3002
kill -9 <PID>
```

### Tasks Not Found
**Problem:** Querying `/tasks` returns empty array

**Solution:**
1. Verify MongoDB connection is successful
2. Check if tasks exist in database:
   ```bash
   # Connect to MongoDB
   mongosh
   use task-services
   db.tasks.find()
   ```

## 📈 Performance Tips

- Create indexes on frequently queried fields (userId, createdAt)
- Implement pagination for large task lists
- Use aggregation pipelines for complex queries
- Cache frequently accessed tasks
- Monitor MongoDB slow query logs

## 📈 Scaling Strategies

- Deploy multiple task-services instances behind a load balancer
- Use MongoDB replica sets for high availability
- Implement caching layer (Redis)
- Use database connection pooling
- Monitor service metrics with APM tools

## 📚 Related Documentation

- [Main Project README](../../README.md)
- [Express.js Documentation](https://expressjs.com/)
- [Mongoose Documentation](https://mongoosejs.com/)
- [MongoDB Documentation](https://docs.mongodb.com/)

## 🤝 Contributing

1. Create a feature branch
2. Implement changes with proper validation
3. Test all endpoints
4. Submit pull request with test results

## 📄 License

ISC License - See LICENSE file in root directory

---

**Service Name:** Task Services  
**Service Port:** 3002  
**Database:** MongoDB (task-services)  
**Last Updated:** 2026-06-18
