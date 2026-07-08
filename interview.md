# 🚀 Technical Interview Guide: Node.js Microservices Architecture

This guide explains the architecture, responsibilities, technical flows, design decisions, and engineering lessons of this microservices project. It is structured to help you discuss this project confidently in system design and coding interviews.

---

## 🎙️ The 30-Second Elevator Pitch

> *"This project is a production-ready, event-driven microservices platform built using **Node.js, Express, MongoDB, and RabbitMQ**. I designed and implemented a **centralized API Gateway** that handles rate limiting, request logging, and JWT authentication. It offloads token validation from downstream services and propagates user identity using shared custom headers. For asynchronous communication, the services publish events to **RabbitMQ topic exchanges**, which are consumed by an event-driven **Notification Service** to generate real-time user alerts. The entire stack is containerized and orchestrated using **Docker Compose** with custom database and broker health checks to guarantee startup order stability. To prove its reliability, I built a comprehensive **E2E integration test suite** verifying the entire HTTP-to-Queue lifecycle."*

---

## 🏗️ Service Responsibilities & Topology

| Service | Port | Database / Broker | Key Responsibilities |
| :--- | :--- | :--- | :--- |
| **API Gateway** | `3000` | N/A | Reverse proxy routing, rate limiting, JWT validation, request logging, user context propagation. |
| **User Service** | `3001` | `user-services` (MongoDB) | User registration, login authentication, password hashing, and profile CRUD. |
| **Task Service** | `3002` | `task-services` (MongoDB) | Task CRUD operations, authorization checks (filtering tasks by owner unless requested by an Admin). |
| **Notification Service** | `3003` | `notification-services` (MongoDB) | Consumes RabbitMQ events, persists notification logs, exposes endpoints to mark notifications as read. |

---

## 🔄 Core Flows Explained Simply

### 1. The Synchronous Authentication & Request Flow
When a user wants to create a task, the request follows this pathway:

```
[ Client ] 
    │ (POST /tasks + Authorization Bearer Token)
    ▼
[ API Gateway (Port 3000) ]
    │ 1. Rates check (limiter passes)
    │ 2. Extracts JWT from Authorization header
    │ 3. Verifies token signature using shared secret
    │ 4. Decodes payload: { userId: "123", role: "user" }
    │ 5. Appends headers: X-User-Id = "123", X-User-Role = "user"
    ▼ (Proxies request to internal port 3002)
[ Task Service ]
    │ 1. Reads X-User-Id ("123") and X-User-Role ("user") headers
    │ 2. Stores the task in MongoDB, setting task.userId = "123"
    │ 3. Publishes "task.created" event to RabbitMQ
    ▼
[ Client Response (201 Created) ]
```

### 1b. The OTP Verification & Activation Flow
To prevent spam registrations and ensure valid email ownership, users are created in an inactive state:

```
[ Client ]
    │ (POST /users/register)
    ▼
[ API Gateway ] ──(Proxy)──► [ User Service ]
                                  │ 1. Password hashed
                                  │ 2. User saved in MongoDB as active: false
                                  │ 3. 6-digit OTP code generated & saved to OTP collection
                                  │    (TTL index configured to delete OTP in 5 mins)
                                  ▼
[ Client enters 6-digit code on UI ]
    │ (POST /users/verify-otp + OTP code)
    ▼
[ API Gateway ] ──(Proxy)──► [ User Service ]
                                  │ 1. Verifies code matches active OTP record
                                  │ 2. Updates User status in MongoDB to active: true
                                  │ 3. Deletes OTP record
                                  │ 4. Publishes "user.created" event to RabbitMQ
```



### 2. The Asynchronous Event-Driven Flow
Decoupled event propagation happens in the background:

```
[ Task Service ] 
    │ (Publishes "task.created" to exchange "task_events" with routing key "task.created")
    ▼
[ RabbitMQ Message Broker ]
    │ (Routes event to queue "notification.task.queue" based on routing key "task.#")
    ▼ (Pushes event message)
[ Notification Service ]
    │ 1. Consumes event data: { taskId: "abc", title: "Submit project", userId: "123" }
    │ 2. Formats a user-friendly alert message
    │ 3. Saves notification document { userId: "123", message: "...", read: false } to MongoDB
    │ 4. Acknowledges (Ack) the message in RabbitMQ
```

---

## 🧠 Key Design Decisions & Tradeoffs

### 1. Centralized API Gateway vs. Direct Service Exposure
* **Decision:** Routing all external client traffic through a single entry point (API Gateway on Port 3000) instead of exposing ports 3001, 3002, and 3003 directly.
* **Tradeoff:** It introduces a single point of failure (if the Gateway crashes, the entire system is inaccessible), but it drastically simplifies client logic, centralizes security (SSL, CORS, Rate Limiting), and hides internal network topology.

### 2. Token Offloading / Shared-Secret Header Propagation
* **Decision:** The API Gateway validates the JWT token once. If valid, it decodes user details and forwards them to downstream microservices using custom HTTP headers (`X-User-Id`, `X-User-Role`).
* **Tradeoff:** Internal microservices do not need to duplicate JWT verification logic or connect to the user database. This makes them lighter and faster. The tradeoff is that downstream services must trust that any incoming request with `X-User-*` headers was pre-validated by the Gateway. In a production cloud environment, these services would be placed in a private subnet accessible only from the Gateway's security group.

### 3. RabbitMQ Topic Exchanges over Direct/Fanout Exchanges
* **Decision:** Used topic exchanges (`user_events` and `task_events`) with wildcard routing keys (e.g. `task.#` and `user.#`).
* **Tradeoff:** Slightly more overhead than a simple Direct exchange, but highly extensible. If we want to add an Email Service or an Analytics Service later, we can bind new queues to the same exchange without changing any publisher code.

### 4. Database-per-Service Pattern
* **Decision:** Each service maintains its own isolated database instance (`user-services-db`, `task-services-db`, `notification-services-db`).
* **Tradeoff:** Eliminates tight database coupling, allowing services to scale independently. However, it means we cannot run SQL-style joins across tables; we must gather related data through API calls or event aggregation.

---

## 📈 Technical Impact

1. **Robust Startup Order:** Using custom health checks (`mongosh` for MongoDB and `rabbitmq-diagnostics` for RabbitMQ) under Docker Compose ensures microservices never crash during boot due to unavailable resources.
2. **Rate Limiting Protection:** Protects backend services from Denial of Service (DoS) attacks and brute-force attempts at the edge.
3. **Role-Based Access Control (RBAC):** Downstream microservices enforce security context. For instance, `GET /tasks` automatically filters and returns only the logged-in user's tasks unless they possess the "admin" role header.
4. **Message Safety & Reliability:** RabbitMQ queues are asserted with `durable: true`, and messages are processed using manual acknowledgements (`channel.ack`). If a notification consumer crashes mid-process, RabbitMQ keeps the message and redelivers it when the service recovers.

---

## 🎓 How This Project Helps Me Grow as a Software Engineer

1. **Distributed System Mindset:** I learned to design and code with failure in mind. In a microservices architecture, services must handle network timeouts, database retries, and broker restarts gracefully.
2. **Understanding Decoupling:** Instead of writing a monolith where all functions share the same memory heap and database transaction, I learned how to separate concerns and handle eventual consistency across distributed nodes.
3. **Advanced Async Testing:** I gained experience writing E2E integration tests that assert asynchronous queues. Waiting for messages to propagate through RabbitMQ before asserting database writes is a critical real-world skill.
4. **Clean Code and Security First:** Implementing password hashing with `bcrypt` and route guarding at the gateway level shifted my focus from just writing working code to writing *secure and defendable* code.
