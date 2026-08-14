const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const http = require('http');
const { Server } = require('socket.io');

const User = require('./models/User');
const Task = require('./models/Task');

const app = express();
const server = http.createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*'
  }
});

app.use(cors());
app.use(express.json());

app.get('/', (req, res) => {
  res.json({
    name: 'TaskFlow Backend API',
    status: 'Online',
    message: 'Task Management API is running successfully 🚀',
    database: 'MongoDB',
    endpoints: {
      register: 'POST /api/auth/register',
      login: 'POST /api/auth/login',
      userCount: 'GET /api/auth/count',
      getTasks: 'GET /api/tasks',
      createTask: 'POST /api/tasks',
      updateTask: 'PUT /api/tasks/:id',
      deleteTask: 'DELETE /api/tasks/:id'
    }
  });
});

app.get('/api/users', async (req, res) => {
  try {
    const users = await User.find().select('-password');

    res.json(users);
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

const PORT = 5000;

const MONGO_URI =
  'mongodb://purnimatatina24_db_user:Leela12345@ac-fu5xkm2-shard-00-00.zcpo10k.mongodb.net:27017,ac-fu5xkm2-shard-00-01.zcpo10k.mongodb.net:27017,ac-fu5xkm2-shard-00-02.zcpo10k.mongodb.net:27017/task-management?ssl=true&replicaSet=atlas-q4yihl-shard-0&authSource=admin&appName=Cluster0';

const JWT_SECRET = 'your_super_secret_jwt_key';

mongoose
  .connect(MONGO_URI)
  .then(() => console.log('MongoDB Connected'))
  .catch((err) => console.log('MongoDB Connection Error:', err));

const auth = (req, res, next) => {
  const token = req.header('Authorization');

  if (!token) {
    return res.status(401).json({
      message: 'Access Denied. No token provided.'
    });
  }

  try {
    const verified = jwt.verify(
      token.replace('Bearer ', ''),
      JWT_SECRET
    );

    req.user = verified;
    next();
  } catch (err) {
    res.status(400).json({
      message: 'Invalid Token'
    });
  }
};

app.post('/api/auth/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;

    const hashedPassword = await bcrypt.hash(password, 10);

    const user = new User({
      username,
      email,
      password: hashedPassword
    });

    await user.save();

    res.status(201).json({
      message: 'User registered successfully'
    });
  } catch (err) {
    res.status(400).json({
      error: err.message
    });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });

    if (
      !user ||
      !(await bcrypt.compare(password, user.password))
    ) {
      return res.status(400).json({
        message: 'Invalid credentials'
      });
    }

    const token = jwt.sign(
      { id: user._id },
      JWT_SECRET,
      { expiresIn: '1d' }
    );

    res.json({
      token,
      username: user.username
    });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

app.get('/api/auth/count', async (req, res) => {
  try {
    const count = await User.countDocuments();

    res.json({
      totalUsers: count
    });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

app.get('/api/tasks', auth, async (req, res) => {
  try {
    const tasks = await Task.find({
      userId: req.user.id
    });

    res.json(tasks);
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

app.post('/api/tasks', auth, async (req, res) => {
  try {
    const {
      title,
      description,
      status,
      dueDate
    } = req.body;

    const task = new Task({
      userId: req.user.id,
      title,
      description,
      status,
      dueDate
    });

    await task.save();

    io.emit('taskUpdated');

    res.status(201).json(task);
  } catch (err) {
    res.status(400).json({
      error: err.message
    });
  }
});

app.put('/api/tasks/:id', auth, async (req, res) => {
  try {
    const task = await Task.findOneAndUpdate(
      {
        _id: req.params.id,
        userId: req.user.id
      },
      req.body,
      {
        new: true
      }
    );

    if (!task) {
      return res.status(404).json({
        message: 'Task not found'
      });
    }

    io.emit('taskUpdated');

    res.json(task);
  } catch (err) {
    res.status(400).json({
      error: err.message
    });
  }
});

app.delete('/api/tasks/:id', auth, async (req, res) => {
  try {
    const task = await Task.findOneAndDelete({
      _id: req.params.id,
      userId: req.user.id
    });

    if (!task) {
      return res.status(404).json({
        message: 'Task not found'
      });
    }

    io.emit('taskUpdated');

    res.json({
      message: 'Task deleted successfully'
    });
  } catch (err) {
    res.status(500).json({
      error: err.message
    });
  }
});

io.on('connection', (socket) => {
  console.log(
    'A user connected via WebSocket:',
    socket.id
  );

  socket.on('disconnect', () => {
    console.log(
      'A user disconnected:',
      socket.id
    );
  });
});

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});
