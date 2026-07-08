# Node.js Microservices Architecture

A production-ready, enterprise-grade microservices platform built with Node.js, Express, MongoDB, and RabbitMQ. This project demonstrates best practices for distributed system design, scalability, event-driven architecture, and containerized deployment.

## 🎯 Project Overview

This is a complete event-driven microservices-based application that handles user management, task tracking, and notifications across three independent, scalable services. Each service is containerized, independently deployable, and communicates via REST APIs and asynchronous message queues (RabbitMQ).

**Perfect for:**
- Learning microservices architecture patterns
- Building scalable distributed systems
- Event-driven asynchronous communication
- Production deployment with Docker Compose
- Team collaboration on independent services
- Enterprise-grade application development

## 🏗️ System Architecture

```
                       ┌──────────────────────────────────────┐
                       │        CLIENT / API CONSUMER         │
                       └──────────────────┬───────────────────┘
                                          │
                                          │ HTTP REST Requests
                                          ▼
                       ┌──────────────────────────────────────┐
                       │       API GATEWAY (Port 3000)        │
                       │   • Rate Limiting                    │
                       │   • JWT Auth Verification            │
                       │   • Identity Header Propagation      │
                       └───────┬──────────┬──────────┬────────┘
                               │          │          │
                     Proxy     │          │          │     Proxy
                  ┌────────────┘          │          └────────────┐
                  ▼                       ▼                       ▼
      ┌──────────────────────┐ ┌──────────────────────┐ ┌──────────────────────┐
      │    USER-SERVICES     │ │    TASK-SERVICES     │ │NOTIFICATION-SERVICES │
      │     (Port 3001)      │ │     (Port 3002)      │ │     (Port 3003)      │
      │   • Register & Login │ │   • Task CRUD        │ │   • Event Listener   │
      │   • User Profile CRUD│ │   • Authorization    │ │   • Get Notifications│
      │   • MongoDB Backend  │ │   • MongoDB Backend  │ │   • MongoDB Backend  │
      └──────────┬───────────┘ └──────────┬───────────┘ └──────────┬───────────┘
                 │ Publish Events         │ Publish Events         │ Subscribe
                 │                        │                        │ to Events
                 └────────────────────────┼────────────────────────┘
                                          │
                                          ▼
                              ┌───────────────────────┐
                              │  RABBITMQ BROKER      │
                              ├───────────────────────┤
                              │ Exchanges:            │
                              │ • user_events (topic) │
                              │ • task_events (topic) │
                              │                       │
                              │ Queues:               │
                              │ • notification.user   │
                              │ • notification.task   │
                              └───────────────────────┘
                                          │
                              ┌───────────▼───────────┐
                              │     MONGODB LAYER     │
                              ├───────────────────────┤
                              │ • user-services-db    │
                              │ • task-services-db    │
                              │ • notification-db     │
                              └───────────────────────┘
```

## 📦 Project Structure

```
api-gateway/                             # Main Project Directory
├── gateway/                             # API Gateway Service (Port 3000)
│   ├── index.js                         # Rate limiting, Auth proxy & Header forwarding
│   ├── package.json                     # Gateway dependencies
│   ├── Dockerfile                       # Container definition
│   └── .env                             # Port & proxy service endpoints
│
├── dashboard/                           # React Dashboard Frontend (Port 5173)
│   ├── src/                             # React components & glassmorphic styles
│   ├── package.json                     # Vite & UI dependencies
│   ├── Dockerfile                       # Container definition
│   └── index.html                       # HTML template
│
├── user-services/                       # User Management Microservice (Port 3001)
│   ├── index.js                         # User schema, password hashing & JWT generation
│   ├── package.json                     # Dependencies (amqplib, bcryptjs, jwt)
│   ├── Dockerfile                       # Container definition
│   └── README.md                        # Service documentation
│
├── task-services/                       # Task Management Microservice (Port 3002)
│   ├── index.js                         # Task schema, context-aware user filters
│   ├── package.json                     # Dependencies
│   ├── Dockerfile                       # Container definition
│   └── README.md                        # Service documentation
│
├── notification-services/               # Notification Microservice (Port 3003)
│   ├── index.js                         # RabbitMQ consumer saving event logs
│   ├── package.json                     # Dependencies
│   ├── Dockerfile                       # Container definition
│   └── README.md                        # Service documentation
│
├── mongo-data/                          # MongoDB persistent storage
├── docker-compose.yml                   # Docker Compose orchestration
└── README.md                            # This file - Project overview
```

## 🚀 Quick Start

### Prerequisites

- **Docker & Docker Compose** (Recommended for production)
- **Node.js v16+** (For local development)
- **MongoDB** (Included in Docker Compose)
- **RabbitMQ** (Optional, for notification queue)
- **Git** (For version control)

### Option 1: Start with Docker Compose (Recommended)

```bash
# Start all services
docker-compose up -d

# Verify services are running
docker-compose ps

# Check logs
docker-compose logs -f
```

**Services will be available at:**
- **React Dashboard UI:** `http://localhost:5173`
- **API Gateway (Entry Point):** `http://localhost:3000`
- User Service (Internal): `http://localhost:3001`
- Task Service (Internal): `http://localhost:3002`
- Notification Service (Internal): `http://localhost:3003`
- MongoDB: `mongodb://mongo:27017`

### Option 2: Local Development Setup

```bash
# Install dependencies for each service
cd user-services && npm install
cd ../task-services && npm install
cd ../notification-services && npm install

# Create .env files for each service
cd user-services && cp .env.example .env
cd ../task-services && cp .env.example .env
cd ../notification-services && cp .env.example .env

# Start MongoDB locally
mongod  # or use Docker: docker run -d -p 27017:27017 mongodb/mongodb-community-server

# Start each service in separate terminals
cd user-services && npm start
cd task-services && npm start
cd notification-services && npm start
```

## 📋 Services Description

### 1️⃣ User Services (Port 3001)
**Responsibility:** User profile management and authentication

**Key Features:**
- Create and manage user accounts
- User profile information
- User listing and search
- MongoDB persistence

**Key Endpoints:**
- `GET /users` - List all users
- `POST /users` - Create new user
- `GET /users/:id` - Get user details
- `PUT /users/:id` - Update user
- `DELETE /users/:id` - Delete user

📖 [Detailed Documentation](user-services/README.md)

---

### 2️⃣ Task Services (Port 3002)
**Responsibility:** Task management and lifecycle tracking

**Key Features:**
- Create and manage tasks
- Assign tasks to users
- Task status tracking
- Timestamp tracking for task creation
- MongoDB persistence

**Key Endpoints:**
- `GET /tasks` - List all tasks
- `POST /tasks` - Create new task
- `GET /tasks/:id` - Get task details
- `PUT /tasks/:id` - Update task
- `DELETE /tasks/:id` - Delete task

📖 [Detailed Documentation](task-services/README.md)

---

### 3️⃣ Notification Services (Port 3003)
**Responsibility:** Event-driven notifications and messaging

**Key Features:**
- Event-based notification delivery
- Asynchronous message processing
- RabbitMQ/AMQP integration
- Notification persistence
- Health check endpoint

**Key Endpoints:**
- `GET /health` - Service health check
- `POST /notify` - Send notification
- `GET /notifications` - Retrieve notifications
- `PUT /notifications/:id/read` - Mark as read

📖 [Detailed Documentation](notification-services/README.md)

---

## 🛠 Technology Stack

| Component | Technology | Version |
|-----------|-----------|---------|
| **Runtime** | Node.js | v16+ |
| **Framework** | Express.js | ^5.2.1 |
| **Database** | MongoDB | Latest |
| **ODM** | Mongoose | ^9.7+ |
| **Container** | Docker | Latest |
| **Orchestration** | Docker Compose | Latest |
| **Message Queue** | RabbitMQ/AMQP | amqplib ^2.0.1 |
| **Environment** | dotenv | ^17.4.2 |
| **Package Manager** | npm | 8+ |

## 🐳 Docker Deployment

### Build All Services

```bash
docker-compose build
```

### Start Services

```bash
# Start in background
docker-compose up -d

# Start with logs visible
docker-compose up

# Stop services
docker-compose stop

# Restart services
docker-compose restart

# Remove containers and volumes
docker-compose down -v
```

### View Logs

```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f user-services
docker-compose logs -f task-services
docker-compose logs -f notification-services
```

### Scale Services

```bash
# Scale task-services to 3 instances
docker-compose up -d --scale task-services=3
```

## 📊 Service Communication

### REST API Communication
Services communicate via HTTP/REST:
```
User Service → Task Service
User Service → Notification Service
Task Service → Notification Service
```

### Asynchronous Messaging (AMQP)
For event-driven workflows:
```
Task Service → Message Queue → Notification Service
User Service → Message Queue → Notification Service
```

### Database Integration
- Each service has its own MongoDB database
- Services can query across databases via API calls
- No direct cross-database dependencies

## 🔐 Configuration & Secrets

### Environment Variables

Each service uses `.env.example` as a template:

```env
# MongoDB
MONGO_URI=mongodb://mongo:27017/service-name

# Service Port
PORT=3001

# Environment
NODE_ENV=development

# Logging
LOG_LEVEL=debug

# RabbitMQ (Notification Service only)
AMQP_URL=amqp://guest:guest@rabbitmq:5672
```

**⚠️ Important:** Never commit `.env` files. Use `.env.example` for templates.

### Security Best Practices

1. **Environment Variables:**
   - Store sensitive data in `.env` files
   - Use `.env.example` for templates
   - Never commit actual credentials

2. **MongoDB:**
   - Use authentication in production
   - Enable replica sets for high availability
   - Use connection pooling

3. **API Security:**
   - Implement JWT authentication
   - Add rate limiting
   - Use HTTPS in production
   - Validate all inputs

4. **Container Security:**
   - Use specific image versions
   - Implement health checks
   - Use non-root users in containers
   - Scan images for vulnerabilities

## 📈 API Documentation

### Base URLs
- **API Gateway (All requests):** `http://localhost:3000`
- User Service (Direct/Internal): `http://localhost:3001`
- Task Service (Direct/Internal): `http://localhost:3002`
- Notification Service (Direct/Internal): `http://localhost:3003`

### Example Requests

**1. Register a User (Public):**
```bash
curl -X POST http://localhost:3000/users/register \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Jane Doe",
    "email": "jane@example.com",
    "password": "securePassword123"
  }'
```

**2. Log In to acquire JWT (Public):**
```bash
curl -X POST http://localhost:3000/users/login \
  -H "Content-Type: application/json" \
  -d '{
    "email": "jane@example.com",
    "password": "securePassword123"
  }'
```
*Note: Save the token returned in the response for subsequent calls.*

**3. Get All Tasks (JWT Required):**
```bash
curl http://localhost:3000/tasks \
  -H "Authorization: Bearer <JWT_TOKEN>"
```

**4. Create a Task (JWT Required - Gateway populates and forwards User ID):**
```bash
curl -X POST http://localhost:3000/tasks \
  -H "Authorization: Bearer <JWT_TOKEN>" \
  -H "Content-Type: application/json" \
  -d '{
    "title": "Buy groceries",
    "description": "Milk, bread, eggs",
    "priority": "medium"
  }'
```

## 📚 Documentation Structure

```
api-gateway/
├── README.md                       # This file - Project overview
├── gateway/                        # Gateway configurations and proxy routing
├── user-services/README.md         # User Service docs
├── task-services/README.md         # Task Service docs
├── notification-services/README.md # Notification Service docs
└── docker-compose.yml              # Service orchestration
```

Each service README includes:
- Installation & setup
- API endpoints with examples
- Database schemas
- Docker instructions
- Troubleshooting
- Performance tips

## 🧪 Testing Services & E2E Validation

### Run Automated E2E Test Suite
A comprehensive testing suite has been written that simulates the entire lifecycle (Gateway authorization, security rejection, token generation, user context propagation, asynchronous RabbitMQ communication, and notification generation):

```bash
# Ensure services are running first (docker-compose up -d)
# Then run:
node test.js
```

### Manual Testing with HTTP Client
You can also use the structured [test.http](file:///C:/Users/abhi7/OneDrive/Desktop/node-js-microservices/api-gateway/test.http) file in your IDE to execute API calls step-by-step.

### Direct Service Endpoint Testing (Bypassing Gateway)

If you need to test individual microservices directly (e.g. for developer isolation):

```bash
# User Service health
curl http://localhost:3001/health

# Task Service health
curl http://localhost:3002/health

# Notification Service health
curl http://localhost:3003/health
```

## 🚨 Troubleshooting

### MongoDB Connection Issues
```bash
# Check MongoDB container
docker ps | grep mongo

# View MongoDB logs
docker-compose logs mongo

# Verify connection
mongosh mongodb://localhost:27017
```

### Service Won't Start
```bash
# Rebuild images
docker-compose build --no-cache

# Check logs
docker-compose logs [service-name]

# Restart service
docker-compose restart [service-name]
```

### Port Conflicts
```bash
# Find process using port
lsof -i :3001

# Kill process
kill -9 <PID>

# Or modify port in .env
PORT=3010
```

## 📈 Performance Optimization

### Database Optimization
- Create indexes on frequently queried fields
- Use pagination for large result sets
- Implement connection pooling
- Monitor slow queries

### Application Optimization
- Implement caching (Redis)
- Use compression middleware
- Optimize database queries
- Monitor memory usage

### Deployment Optimization
- Use load balancing for multiple instances
- Implement auto-scaling
- Use CDN for static content
- Monitor service metrics

## 🔄 CI/CD Integration

### Git Workflow
```bash
# Clone repository
git clone <repo-url>
cd api-gateway

# Create feature branch
git checkout -b feature/amazing-feature

# Make changes
# ... commit and push ...

# Create pull request
```

### Deployment Pipeline
```
Code → Git → Build → Test → Docker Build → Push → Deploy
```

## 🤝 Contributing

1. **Create a feature branch**
   ```bash
   git checkout -b feature/amazing-feature
   ```

2. **Make your changes**
   - Follow service-specific guidelines
   - Test thoroughly
   - Update documentation

3. **Commit with clear messages**
   ```bash
   git commit -m "feat: add new feature"
   ```

4. **Push and create pull request**
   ```bash
   git push origin feature/amazing-feature
   ```

### Microservices Architecture
- [Microservices Patterns](https://microservices.io/)
- [Service Communication Patterns](https://microservices.io/patterns/communication-style/messaging.html)
- [Database per Service Pattern](https://microservices.io/patterns/data/database-per-service.html)

### Technologies
- [Express.js Guide](https://expressjs.com/)
- [MongoDB Documentation](https://docs.mongodb.com/)
- [Docker Documentation](https://docs.docker.com/)
- [Docker Compose Guide](https://docs.docker.com/compose/)

### Best Practices
- [12 Factor App](https://12factor.net/)
- [Node.js Best Practices](https://github.com/goldbergyoni/nodebestpractices)
- [Docker Best Practices](https://docs.docker.com/develop/dev-best-practices/)
