# User Services Microservice

User Services is a microservice responsible for managing user profiles, authentication, and user-related operations within the node-js-microservices ecosystem.

## 📋 Overview

This service handles all user management operations including:
- User registration and profile creation
- User data retrieval and listing
- User profile updates
- User deletion

## 🏗️ Architecture

```
user-services/
├── index.js              # Main application file
├── package.json          # Dependencies and scripts
├── .env.example          # Environment variables template
├── .gitignore            # Git ignore rules
├── Dockerfile            # Docker container definition
├── logger/               # Logging utilities (extensible)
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
   cd api-gateway/user-services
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

The service will start on `http://localhost:3001`

## 📦 Dependencies

- **express** (^5.2.1) - Web framework for Node.js
- **mongoose** (^9.7.1) - MongoDB object modeling
- **dotenv** (^17.4.2) - Environment variable management
- **body-parser** - Middleware for parsing request bodies

## 🔧 Configuration

### Environment Variables

| Variable | Description | Default | Required |
|----------|-------------|---------|----------|
| `PORT` | Service port | `3001` | No |
| `MONGO_URI` | MongoDB connection string | `mongodb://localhost:27017/user-services` | No |
| `NODE_ENV` | Application environment | `development` | No |
| `LOG_LEVEL` | Logging level | `debug` | No |

Example `.env` file:
```env
PORT=3001
MONGO_URI=mongodb://mongo:27017/user-services
NODE_ENV=development
LOG_LEVEL=debug
SERVICE_NAME=user-services
```

## 📡 API Endpoints

### Get All Users
```bash
GET /users
```
**Response:**
```json
[
  {
    "_id": "507f1f77bcf86cd799439011",
    "name": "John Doe",
    "email": "john@example.com"
  }
]
```

### Create User
```bash
POST /users
Content-Type: application/json

{
  "name": "Jane Smith",
  "email": "jane@example.com"
}
```

**Response (201 Created):**
```json
{
  "_id": "507f1f77bcf86cd799439012",
  "name": "Jane Smith",
  "email": "jane@example.com"
}
```

### Get User by ID
```bash
GET /users/:id
```

### Update User
```bash
PUT /users/:id
Content-Type: application/json

{
  "name": "Jane Doe",
  "email": "jane.doe@example.com"
}
```

### Delete User
```bash
DELETE /users/:id
```

## 💾 Data Model

### User Schema

```javascript
{
  _id: ObjectId,           // MongoDB auto-generated ID
  name: String,            // User's full name
  email: String            // User's email address
}
```

**Mongoose Definition:**
```javascript
const UserSchema = new mongoose.Schema({
  name: String,
  email: String
});
```

## 🐳 Docker

### Build Docker Image
```bash
docker build -t user-services:latest .
```

### Run in Docker Container
```bash
docker run -d \
  --name user-services \
  -p 3001:3001 \
  -e MONGO_URI=mongodb://mongo:27017/user-services \
  -e NODE_ENV=production \
  user-services:latest
```

### Using Docker Compose
```bash
cd api-gateway
docker-compose up -d user-services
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

**users** collection:
```javascript
db.users.find()
[
  {
    "_id": ObjectId("507f1f77bcf86cd799439011"),
    "name": "John Doe",
    "email": "john@example.com"
  }
]
```

## 🔐 Security Considerations

- **Input Validation**: Implement validation for user input
- **Error Handling**: Avoid exposing sensitive error details
- **Authentication**: Add JWT/OAuth for production use
- **Rate Limiting**: Implement rate limiting on endpoints
- **HTTPS**: Use HTTPS in production
- **MongoDB Security**: Enable authentication and use connection string credentials

## 🚨 Common Issues

### MongoDB Connection Error
**Problem:** `Error: connect ECONNREFUSED 127.0.0.1:27017`

**Solution:**
1. Ensure MongoDB is running
2. Check `MONGO_URI` in `.env`
3. For Docker: Use `mongodb://mongo:27017` instead of `localhost`

```bash
# Verify MongoDB is running
mongosh

# Or check Docker container
docker ps | grep mongo
```

### Port Already in Use
**Problem:** `Error: listen EADDRINUSE: address already in use :::3001`

**Solution:**
```bash
# Find process using port 3001
lsof -i :3001

# Kill the process
kill -9 <PID>

# Or change PORT in .env
PORT=3010
```

### Missing Dependencies
**Problem:** `Cannot find module 'express'`

**Solution:**
```bash
npm install
npm list  # Verify installation
```

## 📈 Performance Tips

- Create database indexes for frequently queried fields
- Use pagination for large result sets
- Implement caching strategies
- Monitor MongoDB performance
- Use connection pooling

## 📚 Related Documentation

- [Main Project README](../../README.md)
- [Express.js Documentation](https://expressjs.com/)
- [Mongoose Documentation](https://mongoosejs.com/)
- [MongoDB Documentation](https://docs.mongodb.com/)

## 🤝 Contributing

1. Create a feature branch
2. Implement changes with proper error handling
3. Test thoroughly
4. Submit pull request

## 📄 License

ISC License - See LICENSE file in root directory

---

**Service Name:** User Services  
**Service Port:** 3001  
**Database:** MongoDB (user-services)  
**Last Updated:** 2026-06-18