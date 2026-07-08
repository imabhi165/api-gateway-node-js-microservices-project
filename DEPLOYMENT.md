# 🌐 Microservices Production Deployment Guide: Railway & Render

This guide outlines the production deployment strategy for this multi-service architecture (API Gateway, User Service, Task Service, Notification Service, MongoDB, and RabbitMQ) using **Railway** and **Render**.

---

## ⚖️ Railway vs. Render for Microservices

| Feature | Railway (Recommended) | Render |
| :--- | :--- | :--- |
| **Monorepo Support** | Native (Root directory config per service). | Native (Root directory config per service). |
| **RabbitMQ Provisioning** | **Built-in** (Deploy in one click). | **None** (Requires external CloudAMQP setup). |
| **MongoDB Provisioning** | **Built-in** (Deploy in one click). | **None** (Requires external MongoDB Atlas setup). |
| **Private Networking** | **Yes** (Services communicate internally via private URLs). | **Yes** (Private service routing). |
| **Free/Hobby Tier** | Usage-based credits. | Free instance spinning (sleeps after 15 mins of inactivity). |

---

## 🛠️ Option 1: Deploying on Railway (Recommended)

Railway is highly recommended because it can provision both the MongoDB database and the RabbitMQ broker directly within your project space, connecting them using secure internal networking.

### Step 1: Create a Railway Project
1. Go to [Railway.app](https://railway.app/) and log in with your GitHub account.
2. Click **New Project** $\to$ **Provision MongoDB**.
3. In the same project canvas, click **New** $\to$ **Database** $\to$ **Add RabbitMQ**.

### Step 2: Connect Your GitHub Repository
1. Click **New** $\to$ **GitHub Repo**.
2. Select your `api-gateway-node-js-microservices-project` repository.
3. Railway will ask you to configure the service. Do this for the **API Gateway** first:
   * **Name the service:** `gateway`
   * **Root Directory:** `/gateway` (This tells Railway to build inside the gateway folder).
   * **Build Command:** `npm install`
   * **Start Command:** `node index.js`

### Step 3: Deploy the Remaining Microservices
Repeat the **GitHub Repo** import step four more times to create services for each folder:
1. **User Service:**
   * Root Directory: `/user-services`
   * Name: `user-services`
2. **Task Service:**
   * Root Directory: `/task-services`
   * Name: `task-services`
3. **Notification Service:**
   * Root Directory: `/notification-services`
   * Name: `notification-services`
4. **React Dashboard (Exposed):**
   * Root Directory: `/dashboard`
   * Name: `dashboard`

### Step 4: Configure Internal Environment Variables

In Railway, services can communicate securely using private network URLs (e.g. `http://user-services.railway.internal:3001`). Configure the environment variables in the **Variables** tab of each service:

#### 1. API Gateway Variables (`gateway` service):
* `PORT`: `3000`
* `NODE_ENV`: `production`
* `JWT_SECRET`: `generate_a_secure_production_key_here`
* `USER_SERVICE_URL`: `${{user-services.RAILWAY_PRIVATE_DOMAIN}}:3001` (Or copy the private domain URL from the User Service settings).
* `TASK_SERVICE_URL`: `${{task-services.RAILWAY_PRIVATE_DOMAIN}}:3002`
* `NOTIFICATION_SERVICE_URL`: `${{notification-services.RAILWAY_PRIVATE_DOMAIN}}:3003`

*In the settings of the `gateway` service, click **Generate Domain** to expose the API Gateway to the public internet. Take note of the generated public domain (e.g. `https://gateway.up.railway.app`).*

#### 1b. React Dashboard Variables (`dashboard` service):
* `PORT`: `5173`
* `VITE_GATEWAY_URL`: `<YOUR_API_GATEWAY_PUBLIC_URL>` (e.g. `https://gateway.up.railway.app`)

*In the settings of the `dashboard` service, click **Generate Domain** to expose the React Dashboard to the public internet.*

#### 2. User Service Variables (`user-services` service):
* `PORT`: `3001`
* `NODE_ENV`: `production`
* `MONGO_URI`: `${{MONGODB_URL}}` (Railway automatically injects the MongoDB URI).
* `RABBITMQ_URI`: `${{RABBITMQ_URL}}` (Railway automatically injects the RabbitMQ URI).
* `JWT_SECRET`: `generate_a_secure_production_key_here` (Must match the Gateway secret).

#### 3. Task Service Variables (`task-services` service):
* `PORT`: `3002`
* `NODE_ENV`: `production`
* `MONGO_URI`: `${{MONGODB_URL}}`
* `RABBITMQ_URI`: `${{RABBITMQ_URL}}`

#### 4. Notification Service Variables (`notification-services` service):
* `PORT`: `3003`
* `NODE_ENV`: `production`
* `MONGO_URI`: `${{MONGODB_URL}}`
* `AMQP_URL`: `${{RABBITMQ_URL}}`

---

## 🛠️ Option 2: Deploying on Render

Since Render does not host database containers or RabbitMQ brokers directly on their platform, you must provision them using external cloud providers and hook them up via connection strings.

### Step 1: Provision External Dependencies
1. **MongoDB Database:** Create a free shared cluster on [MongoDB Atlas](https://www.mongodb.com/products/platform/atlas-database) and obtain your connection string (e.g., `mongodb+srv://...`).
2. **RabbitMQ Broker:** Sign up at [CloudAMQP](https://www.cloudamqp.com/) (select the free Little Lemur plan) and copy the `AMQP URL` from your dashboard (e.g., `amqps://...`).

### Step 2: Deploy Services on Render
1. Go to [Render.com](https://render.com/) and click **New** $\to$ **Web Service**.
2. Connect your GitHub repository.
3. Deploy each service separately:

#### 1. API Gateway:
* **Name:** `api-gateway`
* **Root Directory:** `gateway`
* **Runtime:** `Node`
* **Build Command:** `npm install`
* **Start Command:** `node index.js`
* *Make this service public. Render will provide a public URL like `https://api-gateway.onrender.com`.*

#### 2. User Service:
* **Name:** `user-services`
* **Root Directory:** `user-services`
* **Runtime:** `Node`
* **Build Command:** `npm install`
* **Start Command:** `node index.js`
* *Make this a **Private Service** (Render prevents external internet access, exposing it only internally on the private network).*

#### 3. Task Service:
* **Name:** `task-services`
* **Root Directory:** `task-services`
* **Runtime:** `Node`
* **Build Command:** `npm install`
* **Start Command:** `node index.js`
* *Make this a **Private Service**.*

#### 4. Notification Service:
* **Name:** `notification-services`
* **Root Directory:** `notification-services`
* **Runtime:** `Node`
* **Build Command:** `npm install`
* **Start Command:** `node index.js`
* *Make this a **Private Service**.*

#### 5. React Dashboard:
* In Render dashboard, click **New** $\to$ **Static Site**.
* **Name:** `dashboard`
* **Root Directory:** `dashboard`
* **Build Command:** `npm install && npm run build`
* **Publish Directory:** `dist`
* *Make this service public. Render will generate a public URL like `https://dashboard.onrender.com`.*

### Step 3: Configure Render Environment Variables

Add environment variables in the dashboard for each Web Service:

#### 1. API Gateway:
* `PORT`: `3000` (Render binds this automatically).
* `NODE_ENV`: `production`
* `JWT_SECRET`: `<your_secure_jwt_secret>`
* `USER_SERVICE_URL`: `http://user-services:3001` (Or the internal host address provided by Render).
* `TASK_SERVICE_URL`: `http://task-services:3002`
* `NOTIFICATION_SERVICE_URL`: `http://notification-services:3003`

#### 1b. React Dashboard (Static Site):
* Under **Environment Variables**, add:
  * `VITE_GATEWAY_URL`: `<YOUR_API_GATEWAY_PUBLIC_URL>` (e.g. `https://api-gateway.onrender.com`).

#### 2. User Service:
* `PORT`: `3001`
* `NODE_ENV`: `production`
* `MONGO_URI`: `<your_atlas_connection_string>/user-services`
* `RABBITMQ_URI`: `<your_cloudamqp_amqps_url>`
* `JWT_SECRET`: `<your_secure_jwt_secret>`

#### 3. Task Service:
* `PORT`: `3002`
* `NODE_ENV`: `production`
* `MONGO_URI`: `<your_atlas_connection_string>/task-services`
* `RABBITMQ_URI`: `<your_cloudamqp_amqps_url>`

#### 4. Notification Service:
* `PORT`: `3003`
* `NODE_ENV`: `production`
* `MONGO_URI`: `<your_atlas_connection_string>/notification-services`
* `AMQP_URL`: `<your_cloudamqp_amqps_url>`

---

## 🔒 Post-Deployment Security Check

1. Ensure **only the API Gateway** has a public URL. All other microservices (`user-services`, `task-services`, `notification-services`) should be strictly **private** or unexposed to the public internet.
2. In production, always use `amqps://` (SSL-secured AMQP) for CloudAMQP connections, and enforce Mongoose SSL options if required by your cloud MongoDB provider.
