import React, { useState, useEffect } from 'react';
import { 
  LogOut, 
  Plus, 
  Check, 
  Trash2, 
  Bell, 
  User, 
  ListTodo, 
  CheckCircle2, 
  Mail, 
  Phone, 
  Shield, 
  Clock, 
  AlertCircle
} from 'lucide-react';

const GATEWAY_URL = import.meta.env.VITE_GATEWAY_URL || 'http://localhost:3000';

function App() {
  // Auth State
  const [user, setUser] = useState(null);
  const [authTab, setAuthTab] = useState('login'); // login | register
  
  // Form States
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState('user');
  
  // OTP Verification States
  const [otpEmail, setOtpEmail] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [devOtp, setDevOtp] = useState('');
  
  // Tasks Form State
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskPriority, setTaskPriority] = useState('medium');

  // App Data States
  const [tasks, setTasks] = useState([]);
  const [notifications, setNotifications] = useState([]);
  
  // UI States
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);

  // Auto-Login on Mount
  useEffect(() => {
    const savedUser = localStorage.getItem('hub_user');
    if (savedUser) {
      try {
        const parsed = JSON.parse(savedUser);
        setUser(parsed);
        fetchDashboardData(parsed.token, parsed.user.id);
      } catch (e) {
        localStorage.removeItem('hub_user');
      }
    }
  }, []);

  // Poll for new notifications every 4 seconds when logged in
  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      quietFetchNotifications(user.token, user.user.id);
    }, 4000);
    return () => clearInterval(interval);
  }, [user]);

  const showSuccess = (msg) => {
    setSuccess(msg);
    setError('');
    setTimeout(() => setSuccess(''), 5000);
  };

  const showError = (msg) => {
    setError(msg);
    setSuccess('');
    setTimeout(() => setError(''), 5000);
  };

  // Auth Operations
  const handleRegister = async (e) => {
    e.preventDefault();
    if (!name || !email || !password) {
      return showError('Please fill in Name, Email, and Password');
    }

    setLoading(true);
    try {
      const res = await fetch(`${GATEWAY_URL}/users/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, password, phone, role })
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Registration failed');
      
      showSuccess('Registration successful! Please verify the OTP code.');
      setOtpEmail(email);
      if (data.otp) {
        setDevOtp(data.otp);
      }
      
      // Clear registration form fields
      setName('');
      setPhone('');
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyOtp = async (e) => {
    e.preventDefault();
    if (!otpCode) return showError('Please enter the 6-digit OTP code');

    setLoading(true);
    try {
      const res = await fetch(`${GATEWAY_URL}/users/verify-otp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: otpEmail, otp: otpCode })
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'OTP Verification failed');
      
      showSuccess('Account verified successfully! You can now log in.');
      setAuthTab('login');
      setOtpEmail('');
      setOtpCode('');
      setDevOtp('');
      setEmail('');
      setPassword('');
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogin = async (e) => {
    e.preventDefault();
    if (!email || !password) {
      return showError('Please enter Email and Password');
    }

    setLoading(true);
    try {
      const res = await fetch(`${GATEWAY_URL}/users/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Login failed');
      
      setUser(data);
      localStorage.setItem('hub_user', JSON.stringify(data));
      showSuccess(`Welcome back, ${data.user.name}!`);
      
      // Fetch data
      fetchDashboardData(data.token, data.user.id);
    } catch (err) {
      showError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = () => {
    setUser(null);
    setTasks([]);
    setNotifications([]);
    localStorage.removeItem('hub_user');
    showSuccess('Successfully logged out.');
  };

  // Fetch Dashboard Data
  const fetchDashboardData = async (token, userId) => {
    setLoading(true);
    try {
      const headers = { 'Authorization': `Bearer ${token}` };
      
      // Fetch tasks
      const tasksRes = await fetch(`${GATEWAY_URL}/tasks`, { headers });
      const tasksData = await tasksRes.json();
      if (tasksRes.ok) setTasks(tasksData);

      // Fetch notifications
      const notifRes = await fetch(`${GATEWAY_URL}/notifications?userId=${userId}`, { headers });
      const notifData = await notifRes.json();
      if (notifRes.ok) setNotifications(notifData);
    } catch (err) {
      showError('Failed to fetch dashboard data.');
    } finally {
      setLoading(false);
    }
  };

  const quietFetchNotifications = async (token, userId) => {
    try {
      const res = await fetch(`${GATEWAY_URL}/notifications?userId=${userId}`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) setNotifications(data);
    } catch (e) {
      // Fail silently for background polling
    }
  };

  // Task Operations
  const handleCreateTask = async (e) => {
    e.preventDefault();
    if (!taskTitle) return showError('Task title is required');

    try {
      const res = await fetch(`${GATEWAY_URL}/tasks`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${user.token}`
        },
        body: JSON.stringify({
          title: taskTitle,
          description: taskDesc,
          priority: taskPriority
        })
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create task');
      
      showSuccess(`Task "${taskTitle}" created!`);
      setTasks([data, ...tasks]);
      setTaskTitle('');
      setTaskDesc('');
      setTaskPriority('medium');
      
      // Async refresh notification in 1.5 seconds to let RabbitMQ process
      setTimeout(() => quietFetchNotifications(user.token, user.user.id), 1500);
    } catch (err) {
      showError(err.message);
    }
  };

  const handleCompleteTask = async (taskId) => {
    try {
      const res = await fetch(`${GATEWAY_URL}/tasks/${taskId}/complete`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${user.token}` }
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to complete task');
      
      showSuccess('Task marked as complete!');
      setTasks(tasks.map(t => t._id === taskId ? { ...t, status: 'completed', completedAt: new Date() } : t));
      
      setTimeout(() => quietFetchNotifications(user.token, user.user.id), 1500);
    } catch (err) {
      showError(err.message);
    }
  };

  const handleDeleteTask = async (taskId) => {
    if (!window.confirm('Are you sure you want to delete this task?')) return;
    
    try {
      const res = await fetch(`${GATEWAY_URL}/tasks/${taskId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${user.token}` }
      });
      
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to delete task');
      
      showSuccess('Task deleted successfully.');
      setTasks(tasks.filter(t => t._id !== taskId));
      
      setTimeout(() => quietFetchNotifications(user.token, user.user.id), 1500);
    } catch (err) {
      showError(err.message);
    }
  };

  // Notification Operations
  const handleMarkNotificationRead = async (id) => {
    try {
      const res = await fetch(`${GATEWAY_URL}/notifications/${id}/read`, {
        method: 'PUT',
        headers: { 'Authorization': `Bearer ${user.token}` }
      });
      
      if (!res.ok) throw new Error('Failed to update notification');
      setNotifications(notifications.map(n => n._id === id ? { ...n, read: true } : n));
    } catch (err) {
      showError(err.message);
    }
  };

  // Calculate local statistics for metrics panel
  const totalTasksCount = tasks.length;
  const completedTasksCount = tasks.filter(t => t.status === 'completed').length;
  const pendingTasksCount = tasks.filter(t => t.status === 'pending').length;
  const completionPercentage = totalTasksCount > 0 ? Math.round((completedTasksCount / totalTasksCount) * 100) : 0;

  // Unauthenticated UI
  if (!user) {
    return (
      <div className="auth-container">
        <div className="glass-panel auth-card">
          <div className="auth-header">
            <div className="auth-logo">AG Microservices</div>
            <p style={{ color: 'var(--text-muted)', fontSize: '0.9rem' }}>
              Production-Ready API Gateway & Event-Driven Control Panel
            </p>
          </div>
          
          {otpEmail ? (
            <div>
              <h3 style={{ marginBottom: '16px', textAlign: 'center', fontFamily: 'var(--font-title)' }}>
                Verify Your Account
              </h3>
              <p style={{ color: 'var(--text-muted)', fontSize: '0.85rem', marginBottom: '20px', textAlign: 'center', lineHeight: '1.4' }}>
                We generated a security OTP code for <strong>{otpEmail}</strong>. 
                {devOtp ? (
                  <span style={{ display: 'block', marginTop: '10px', color: 'var(--success)' }}>
                    🔧 Dev Mode Auto-OTP: <strong>{devOtp}</strong> (Printed to user-services logs)
                  </span>
                ) : (
                  <span style={{ display: 'block', marginTop: '10px' }}>
                    Check your microservice console logs (`docker logs user-services`) to retrieve it.
                  </span>
                )}
              </p>

              {error && <div className="alert alert-error"><AlertCircle size={18} style={{ marginRight: '8px' }} />{error}</div>}
              {success && <div className="alert alert-success"><CheckCircle2 size={18} style={{ marginRight: '8px' }} />{success}</div>}

              <form onSubmit={handleVerifyOtp}>
                <div className="form-group">
                  <label className="form-label">Enter 6-Digit OTP</label>
                  <input 
                    type="text" 
                    className="form-input" 
                    placeholder="123456" 
                    maxLength="6"
                    value={otpCode}
                    onChange={(e) => setOtpCode(e.target.value)}
                    style={{ textAlign: 'center', fontSize: '1.4rem', letterSpacing: '0.2em', fontFamily: 'var(--font-title)' }}
                  />
                </div>

                <button type="submit" className="btn-primary" disabled={loading} style={{ marginBottom: '16px' }}>
                  {loading ? 'Verifying...' : 'Verify & Activate Account'}
                </button>

                <p style={{ textAlign: 'center', fontSize: '0.85rem' }}>
                  <a 
                    href="#back" 
                    onClick={(e) => { e.preventDefault(); setOtpEmail(''); setDevOtp(''); }}
                    style={{ color: 'var(--accent-cyan)', textDecoration: 'none' }}
                  >
                    ← Back to Registration
                  </a>
                </p>
              </form>
            </div>
          ) : (
            <>
              <div className="auth-tabs">
                <button 
                  className={`auth-tab ${authTab === 'login' ? 'active' : ''}`}
                  onClick={() => setAuthTab('login')}
                >
                  Sign In
                </button>
                <button 
                  className={`auth-tab ${authTab === 'register' ? 'active' : ''}`}
                  onClick={() => setAuthTab('register')}
                >
                  Register
                </button>
              </div>

              {error && <div className="alert alert-error"><AlertCircle size={18} style={{ marginRight: '8px' }} />{error}</div>}
              {success && <div className="alert alert-success"><CheckCircle2 size={18} style={{ marginRight: '8px' }} />{success}</div>}

              {authTab === 'login' ? (
                <form onSubmit={handleLogin}>
                  <div className="form-group">
                    <label className="form-label">Email Address</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="email" 
                        className="form-input" 
                        placeholder="name@example.com" 
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <Mail size={16} style={{ position: 'absolute', right: '16px', top: '14px', color: 'var(--text-dim)' }} />
                    </div>
                  </div>
                  
                  <div className="form-group">
                    <label className="form-label">Password</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="password" 
                        className="form-input" 
                        placeholder="••••••••" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <Shield size={16} style={{ position: 'absolute', right: '16px', top: '14px', color: 'var(--text-dim)' }} />
                    </div>
                  </div>

                  <button type="submit" className="btn-primary" disabled={loading}>
                    {loading ? 'Authenticating...' : 'Sign In to Control Panel'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleRegister}>
                  <div className="form-group">
                    <label className="form-label">Full Name</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="John Doe" 
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                      <User size={16} style={{ position: 'absolute', right: '16px', top: '14px', color: 'var(--text-dim)' }} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Email Address</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="email" 
                        className="form-input" 
                        placeholder="name@example.com" 
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                      <Mail size={16} style={{ position: 'absolute', right: '16px', top: '14px', color: 'var(--text-dim)' }} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Password</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="password" 
                        className="form-input" 
                        placeholder="Choose secure password" 
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                      />
                      <Shield size={16} style={{ position: 'absolute', right: '16px', top: '14px', color: 'var(--text-dim)' }} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">Phone Number (Optional)</label>
                    <div style={{ position: 'relative' }}>
                      <input 
                        type="text" 
                        className="form-input" 
                        placeholder="555-555-5555" 
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                      />
                      <Phone size={16} style={{ position: 'absolute', right: '16px', top: '14px', color: 'var(--text-dim)' }} />
                    </div>
                  </div>

                  <div className="form-group">
                    <label className="form-label">System Role</label>
                    <select 
                      className="form-select"
                      value={role}
                      onChange={(e) => setRole(e.target.value)}
                    >
                      <option value="user">Standard User</option>
                      <option value="admin">Administrator</option>
                      <option value="moderator">Moderator</option>
                    </select>
                  </div>

                  <button type="submit" className="btn-primary" disabled={loading}>
                    {loading ? 'Creating Account...' : 'Register Account'}
                  </button>
                </form>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // Authenticated UI
  return (
    <div className="dashboard-layout">
      {/* Navbar */}
      <nav className="nav-bar">
        <div className="nav-logo">
          <ListTodo size={24} style={{ color: 'var(--accent-cyan)' }} />
          Control Hub
        </div>
        <div className="nav-user">
          <div className="user-badge">
            <span className="user-dot"></span>
            <span className="user-name">{user.user.name} ({user.user.role})</span>
          </div>
          <button className="btn-icon" onClick={handleLogout} title="Log Out">
            <LogOut size={20} />
          </button>
        </div>
      </nav>

      {/* Main Container */}
      <main className="main-content">
        {error && <div className="alert alert-error"><AlertCircle size={18} style={{ marginRight: '8px' }} />{error}</div>}
        {success && <div className="alert alert-success"><CheckCircle2 size={18} style={{ marginRight: '8px' }} />{success}</div>}

        {/* Metrics Grid */}
        <div className="stats-grid">
          <div className="glass-panel stat-card">
            <div>
              <div className="stat-label">Total Assigned Tasks</div>
              <div className="stat-value" style={{ color: 'var(--text-main)' }}>{totalTasksCount}</div>
            </div>
            <div className="stat-icon cyan">
              <ListTodo size={24} />
            </div>
          </div>
          
          <div className="glass-panel stat-card">
            <div>
              <div className="stat-label">Tasks Pending</div>
              <div className="stat-value" style={{ color: 'var(--warning)' }}>{pendingTasksCount}</div>
            </div>
            <div className="stat-icon purple">
              <Clock size={24} />
            </div>
          </div>

          <div className="glass-panel stat-card">
            <div>
              <div className="stat-label">Completion Efficiency</div>
              <div className="stat-value" style={{ color: 'var(--success)' }}>{completionPercentage}%</div>
            </div>
            <div className="stat-icon emerald">
              <CheckCircle2 size={24} />
            </div>
          </div>
        </div>

        {/* Main Dashboard Section Split */}
        <div className="dashboard-grid">
          
          {/* Left Panel - Tasks Area */}
          <div className="glass-panel glow-card">
            <h2 className="section-title">
              <ListTodo size={20} style={{ color: 'var(--accent-cyan)' }} />
              Manage Task Board
            </h2>

            {/* Create Task Form */}
            <form onSubmit={handleCreateTask} className="task-form">
              <div className="form-group">
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="What task needs to be completed?" 
                  value={taskTitle}
                  onChange={(e) => setTaskTitle(e.target.value)}
                />
              </div>
              
              <div className="inline-form-row">
                <input 
                  type="text" 
                  className="form-input" 
                  placeholder="Description (Optional)" 
                  value={taskDesc}
                  onChange={(e) => setTaskDesc(e.target.value)}
                />
                
                <select 
                  className="form-select"
                  value={taskPriority}
                  onChange={(e) => setTaskPriority(e.target.value)}
                >
                  <option value="low">Low Priority</option>
                  <option value="medium">Medium Priority</option>
                  <option value="high">High Priority</option>
                </select>

                <button type="submit" className="btn-primary" style={{ padding: '0 16px' }}>
                  <Plus size={18} style={{ marginRight: '6px', verticalAlign: 'middle' }} />
                  Add Task
                </button>
              </div>
            </form>

            {/* Task list items */}
            <div className="task-list">
              {tasks.length === 0 ? (
                <div className="empty-state">No tasks assigned. Create one above to begin.</div>
              ) : (
                tasks.map(task => (
                  <div 
                    key={task._id} 
                    className={`task-card ${task.status === 'completed' ? 'completed' : 'pending'} ${task.priority === 'high' ? 'high-prio' : ''}`}
                  >
                    <div className="task-info">
                      <div className="task-title-row">
                        <span className="task-title">{task.title}</span>
                        <span className={`badge badge-${task.priority}`}>{task.priority}</span>
                      </div>
                      {task.description && <div className="task-desc">{task.description}</div>}
                    </div>
                    
                    <div className="task-actions">
                      {task.status !== 'completed' && (
                        <button 
                          className="btn-icon" 
                          onClick={() => handleCompleteTask(task._id)}
                          style={{ color: 'var(--success)', background: 'var(--success-glow)' }}
                          title="Mark Complete"
                        >
                          <Check size={16} />
                        </button>
                      )}
                      
                      <button 
                        className="btn-icon btn-danger-icon" 
                        onClick={() => handleDeleteTask(task._id)}
                        title="Delete Task"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Right Panel - Event-driven notifications logs */}
          <div className="glass-panel">
            <h2 className="section-title">
              <Bell size={20} style={{ color: 'var(--accent-purple)' }} />
              Live Events Log (RabbitMQ $\to$ Mongo)
            </h2>

            <div className="notifications-hub">
              {notifications.length === 0 ? (
                <div className="empty-state">No events received. Events show up when users or tasks change.</div>
              ) : (
                notifications.map(notif => (
                  <div 
                    key={notif._id} 
                    className={`notification-item ${!notif.read ? 'unread' : ''}`}
                    onClick={() => !notif.read && handleMarkNotificationRead(notif._id)}
                    style={{ cursor: !notif.read ? 'pointer' : 'default' }}
                  >
                    <div className="notif-text">{notif.message}</div>
                    <div className="notif-time-row">
                      <span>{new Date(notif.createdAt).toLocaleTimeString()}</span>
                      {!notif.read ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                          <span className="unread-dot"></span>
                          <span style={{ color: 'var(--accent-purple)' }}>Unread</span>
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-dim)' }}>Read</span>
                      )}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
          
        </div>
      </main>
    </div>
  );
}

export default App;
