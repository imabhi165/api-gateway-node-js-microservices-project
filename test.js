const http = require('http');

const GATEWAY_URL = 'http://localhost:3000';

function makeRequest(url, method = 'GET', data = null, headers = {}) {
  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const postData = data ? JSON.stringify(data) : '';

    const options = {
      hostname: urlObj.hostname,
      port: urlObj.port,
      path: urlObj.pathname + urlObj.search,
      method: method,
      headers: {
        'Content-Type': 'application/json',
        ...headers
      }
    };

    if (postData) {
      options.headers['Content-Length'] = Buffer.byteLength(postData);
    }

    const req = http.request(options, (res) => {
      let body = '';
      res.on('data', chunk => body += chunk);
      res.on('end', () => {
        let parsed = {};
        try {
          parsed = JSON.parse(body || '{}');
        } catch (e) {
          parsed = { raw: body };
        }
        resolve({
          statusCode: res.statusCode,
          headers: res.headers,
          body: parsed
        });
      });
    });

    req.on('error', reject);
    if (postData) req.write(postData);
    req.end();
  });
}

async function runTests() {
  console.log('🧪 Starting Microservices E2E Integration Tests (via API Gateway)...\n');
  let jwtToken = '';
  let testUserId = '';
  let createdTaskId = '';

  const uniqueEmail = `test_${Date.now()}@example.com`;

  try {
    // 1. Verify Gateway health
    console.log('Step 1: Checking API Gateway status...');
    const health = await makeRequest(`${GATEWAY_URL}/health`);
    if (health.statusCode === 200) {
      console.log('  ✓ API Gateway is healthy!\n');
    } else {
      throw new Error(`Gateway is unhealthy (status ${health.statusCode})`);
    }

    // 2. Security Test: Unauthorized access to tasks
    console.log('Step 2: Testing Authentication security on /tasks...');
    const unauthTasks = await makeRequest(`${GATEWAY_URL}/tasks`);
    if (unauthTasks.statusCode === 401) {
      console.log('  ✓ Security check passed: Request rejected with 401 Unauthorized as expected!\n');
    } else {
      throw new Error(`Security vulnerability: Request to /tasks succeeded without JWT (status ${unauthTasks.statusCode})`);
    }

    // 3. Register user
    console.log('Step 3: Registering a new user via API Gateway (requires OTP)...');
    const registerRes = await makeRequest(`${GATEWAY_URL}/users/register`, 'POST', {
      name: 'John E2E Doe',
      email: uniqueEmail,
      password: 'mypassword123',
      phone: '123-456-7890',
      role: 'user'
    });

    if (registerRes.statusCode === 201 && registerRes.body._id) {
      testUserId = registerRes.body._id;
      console.log(`  ✓ Inactive user registered! User ID: ${testUserId}`);
      console.log(`    Generated OTP for verification: ${registerRes.body.otp}`);
    } else {
      throw new Error(`Registration failed: ${JSON.stringify(registerRes.body)}`);
    }

    // 3b. Verify OTP
    console.log('Step 3b: Verifying user account via OTP...');
    const verifyRes = await makeRequest(`${GATEWAY_URL}/users/verify-otp`, 'POST', {
      email: uniqueEmail,
      otp: registerRes.body.otp
    });

    if (verifyRes.statusCode === 200) {
      console.log('  ✓ User account verified and activated successfully!\n');
    } else {
      throw new Error(`OTP Verification failed: ${JSON.stringify(verifyRes.body)}`);
    }

    // 4. Log in to get JWT
    console.log('Step 4: Logging in user to obtain JWT...');
    const loginRes = await makeRequest(`${GATEWAY_URL}/users/login`, 'POST', {
      email: uniqueEmail,
      password: 'mypassword123'
    });

    if (loginRes.statusCode === 200 && loginRes.body.token) {
      jwtToken = loginRes.body.token;
      console.log('  ✓ Login successful! JWT Token acquired.\n');
    } else {
      throw new Error(`Login failed: ${JSON.stringify(loginRes.body)}`);
    }

    const authHeaders = { 'Authorization': `Bearer ${jwtToken}` };

    // 5. Retrieve Tasks (Should be empty for new user)
    console.log('Step 5: Querying tasks for new user...');
    const initialTasks = await makeRequest(`${GATEWAY_URL}/tasks`, 'GET', null, authHeaders);
    if (initialTasks.statusCode === 200 && Array.isArray(initialTasks.body)) {
      console.log(`  ✓ Successfully queried tasks. Found ${initialTasks.body.length} tasks.\n`);
    } else {
      throw new Error(`Failed to query tasks: ${JSON.stringify(initialTasks.body)}`);
    }

    // 6. Create Task (Gateway propagates JWT user ID to Task Service)
    console.log('Step 6: Creating a new task via API Gateway...');
    const createTaskRes = await makeRequest(`${GATEWAY_URL}/tasks`, 'POST', {
      title: 'Submit Interview Assignment',
      description: 'Finish the E2E verification workflow',
      priority: 'high'
    }, authHeaders);

    if (createTaskRes.statusCode === 201 && createTaskRes.body._id) {
      createdTaskId = createTaskRes.body._id;
      console.log(`  ✓ Task created successfully! Task ID: ${createdTaskId}`);
      console.log(`    Assigned User ID in task: ${createTaskRes.body.userId}`);
      if (createTaskRes.body.userId !== testUserId) {
        throw new Error('Task userId does not match the authenticated User ID! Context propagation failed.');
      }
      console.log('    ✓ Gateway correctly propagated User ID context!\n');
    } else {
      throw new Error(`Task creation failed: ${JSON.stringify(createTaskRes.body)}`);
    }

    // 7. Verify Asynchronous Notification Generation via RabbitMQ
    console.log('Step 7: Verifying async event processing via RabbitMQ (waiting 2.5s for message propagation)...');
    await new Promise(resolve => setTimeout(resolve, 2500));

    console.log('Step 8: Fetching notifications for user...');
    const notificationsRes = await makeRequest(`${GATEWAY_URL}/notifications?userId=${testUserId}`, 'GET', null, authHeaders);
    if (notificationsRes.statusCode === 200 && Array.isArray(notificationsRes.body)) {
      console.log(`  Found ${notificationsRes.body.length} notifications.`);
      const taskCreatedNotif = notificationsRes.body.find(n => n.type === 'task.created');
      
      if (taskCreatedNotif) {
        console.log(`  ✓ Notification received: "${taskCreatedNotif.message}"`);
        console.log('  ✓ Asynchronous event loop working perfectly (Task Service -> RabbitMQ -> Notification Service -> Database)!\n');
      } else {
        throw new Error('No task.created notification found. RabbitMQ routing or consumer may be broken.');
      }
    } else {
      throw new Error(`Failed to query notifications: ${JSON.stringify(notificationsRes.body)}`);
    }

    // 9. Complete the task
    console.log('Step 9: Completing the task via API Gateway...');
    const completeRes = await makeRequest(`${GATEWAY_URL}/tasks/${createdTaskId}/complete`, 'PUT', null, authHeaders);
    if (completeRes.statusCode === 200) {
      console.log('  ✓ Task marked as complete!\n');
    } else {
      throw new Error(`Failed to complete task: ${JSON.stringify(completeRes.body)}`);
    }

    // 10. Verify completion notification
    console.log('Step 10: Waiting for completion notification (waiting 2.5s)...');
    await new Promise(resolve => setTimeout(resolve, 2500));

    console.log('Step 11: Querying notifications for completion message...');
    const secondNotifRes = await makeRequest(`${GATEWAY_URL}/notifications?userId=${testUserId}`, 'GET', null, authHeaders);
    if (secondNotifRes.statusCode === 200 && Array.isArray(secondNotifRes.body)) {
      const taskCompletedNotif = secondNotifRes.body.find(n => n.type === 'task.completed');
      if (taskCompletedNotif) {
        console.log(`  ✓ Notification received: "${taskCompletedNotif.message}"`);
        console.log('  ✓ Task completion event successfully processed async!\n');
      } else {
        throw new Error('No task.completed notification found.');
      }
    }

    console.log('🎉 SUCCESS: All E2E Integration tests passed! The microservices are secure, integrated, and fully functional!');
  } catch (error) {
    console.error('\n❌ TEST SUITE FAILED:', error.message);
  }
}

runTests();
