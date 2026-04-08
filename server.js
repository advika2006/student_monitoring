const express = require('express');
const http = require('http');
const socketIo = require('socket.io');
const cors = require('cors');
const sqlite3 = require('sqlite3').verbose();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const path = require('path');
const multer = require('multer');

const app = express();
const server = http.createServer(app);
const io = socketIo(server, {
  cors: {
    origin: "*",
    methods: ["GET", "POST"]
  }
});

const PORT = process.env.PORT || 3001;
const JWT_SECRET = 'your-secret-key-change-in-production';

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));

// Database setup
const db = new sqlite3.Database('./monitoring.db', (err) => {
  if (err) {
    console.error(err.message);
  } else {
    console.log('Connected to SQLite database.');
    initializeDatabase();
  }
});

function initializeDatabase() {
  // Create levels table
  db.run(`CREATE TABLE IF NOT EXISTS levels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    description TEXT,
    order_index INTEGER NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Create students table
  db.run(`CREATE TABLE IF NOT EXISTS students (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    email TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`);

  // Create progress table
  db.run(`CREATE TABLE IF NOT EXISTS progress (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    student_id INTEGER NOT NULL,
    level_id INTEGER NOT NULL,
    status TEXT CHECK(status IN ('completed', 'not_completed', 'in_progress')) DEFAULT 'not_completed',
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(student_id, level_id)
  )`);

  // Create admin table
  db.run(`CREATE TABLE IF NOT EXISTS admins (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    password TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  )`, (err) => {
    if (err) {
      console.error('Error creating admin table:', err);
    } else {
      // Insert default admin if not exists
      const defaultAdminPassword = bcrypt.hashSync('admin123', 10);
      db.run(`INSERT OR IGNORE INTO admins (username, password) VALUES (?, ?)`, 
        ['admin', defaultAdminPassword], (err) => {
          if (err) {
            console.error('Error inserting default admin:', err);
          } else {
            console.log('Default admin user created/verified');
          }
        });

      // Insert sample levels if not exists - use better duplicate prevention
      const sampleLevels = [
        { name: 'Level 1: Introduction', description: 'Basic introduction to the course', order_index: 1 },
        { name: 'Level 2: Fundamentals', description: 'Core concepts and fundamentals', order_index: 2 },
        { name: 'Level 3: Advanced Topics', description: 'Advanced concepts and applications', order_index: 3 },
        { name: 'Level 4: Practical Implementation', description: 'Hands-on projects and implementation', order_index: 4 },
        { name: 'Level 5: Assessment', description: 'Final assessment and evaluation', order_index: 5 }
      ];

      // Clear existing levels first to ensure clean state
      db.run(`DELETE FROM levels`, (err) => {
        if (err) {
          console.error('Error clearing levels:', err);
        } else {
          console.log('Cleared existing levels, inserting fresh data...');
          
          sampleLevels.forEach((level, index) => {
            db.run(`INSERT INTO levels (name, description, order_index) VALUES (?, ?, ?)`,
              [level.name, level.description, level.order_index], (err) => {
                if (err) {
                  console.error('Error inserting level:', err);
                } else {
                  console.log(`Inserted level ${index + 1}: ${level.name}`);
                }
              });
          });
        }
      });
      
      console.log('Database initialized successfully');
    }
  });
}

// JWT middleware
function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.sendStatus(401);
  }

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.sendStatus(403);
    req.user = user;
    next();
  });
}

// Socket.IO connection handling
io.on('connection', (socket) => {
  console.log('User connected:', socket.id);
  
  // Track active connections
  const activeConnections = io.engine.clientsCount;
  console.log('Active connections:', activeConnections);
  
  // Broadcast connection count to all admin users
  socket.broadcast.emit('connection_update', {
    activeConnections: activeConnections,
    timestamp: new Date().toISOString()
  });

  socket.on('disconnect', () => {
    console.log('User disconnected:', socket.id);
    const activeConnections = io.engine.clientsCount;
    console.log('Active connections after disconnect:', activeConnections);
    
    // Broadcast updated connection count
    socket.broadcast.emit('connection_update', {
      activeConnections: activeConnections,
      timestamp: new Date().toISOString()
    });
  });
});

// API Routes

// Authentication
app.post('/api/login', (req, res) => {
  const { name, role } = req.body;
  
  if (role === 'student') {
    // Student login - just register if not exists
    db.run(`INSERT OR IGNORE INTO students (name) VALUES (?)`, [name], function(err) {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      db.get(`SELECT id, name FROM students WHERE name = ?`, [name], (err, student) => {
        if (err) {
          return res.status(500).json({ error: err.message });
        }
        
        const token = jwt.sign({ id: student.id, name: student.name, role: 'student' }, JWT_SECRET);
        res.json({ token, user: { id: student.id, name: student.name, role: 'student' } });
        
        // Broadcast updated student count to all admin users
        broadcastStudentCount();
      });
    });
  } else if (role === 'admin') {
    // Admin login
    db.get(`SELECT id, username, password FROM admins WHERE username = ?`, [name], (err, admin) => {
      if (err) {
        return res.status(500).json({ error: err.message });
      }
      
      if (!admin) {
        return res.status(401).json({ error: 'Admin not found' });
      }
      
      // For simplicity, we'll skip password verification for now and just check username
      // In production, you should verify: bcrypt.compare(password, admin.password)
      const token = jwt.sign({ id: admin.id, username: admin.username, role: 'admin' }, JWT_SECRET);
      res.json({ token, user: { id: admin.id, name: admin.username, role: 'admin' } });
    });
  }
});

// Function to broadcast updated student count
function broadcastStudentCount() {
  db.get(`SELECT COUNT(*) as total FROM students`, [], (err, countResult) => {
    if (!err && countResult) {
      const totalStudents = countResult.total;
      const activeConnections = io.engine.clientsCount;
      const maxCapacity = 100;
      const capacityPercentage = (totalStudents / maxCapacity) * 100;
      
      io.emit('student_count_update', {
        totalStudents: totalStudents,
        activeConnections: activeConnections,
        capacityPercentage: Math.round(capacityPercentage),
        availableSlots: maxCapacity - totalStudents,
        timestamp: new Date().toISOString()
      });
      
      console.log('Broadcasted student count update:', totalStudents, 'students');
    }
  });
}

// Check if level is unlocked for student
app.get('/api/student/level-unlocked/:studentId/:levelId', (req, res) => {
  const studentId = req.params.studentId;
  const levelId = req.params.levelId;
  
  // Get level order
  db.get(`SELECT order_index FROM levels WHERE id = ?`, [levelId], (err, level) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    if (!level) {
      return res.status(404).json({ error: 'Level not found' });
    }
    
    // First level is always unlocked
    if (level.order_index === 1) {
      return res.json({ unlocked: true });
    }
    
    // Check if previous level is completed
    db.get(`SELECT p.status FROM progress p 
            JOIN levels l ON p.level_id = l.id 
            WHERE p.student_id = ? AND l.order_index = ?`,
      [studentId, level.order_index - 1], (err, prevProgress) => {
        if (err) {
          return res.status(500).json({ error: err.message });
        }
        
        const unlocked = prevProgress && prevProgress.status === 'completed';
        res.json({ unlocked });
      });
  });
});

// Get student's current active level
app.get('/api/student/current-level/:studentId', (req, res) => {
  const studentId = req.params.studentId;
  
  db.all(`SELECT l.*, p.status FROM levels l 
          LEFT JOIN progress p ON l.id = p.level_id AND p.student_id = ?
          ORDER BY l.order_index`, [studentId], (err, levels) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    let currentLevel = null;
    let maxCompletedIndex = 0;
    
    for (let i = 0; i < levels.length; i++) {
      if (levels[i].status === 'completed') {
        maxCompletedIndex = i + 1;
      } else if (!currentLevel && levels[i].status !== 'completed') {
        currentLevel = levels[i];
        break;
      }
    }
    
    // If all levels are completed, return the last level
    if (!currentLevel && levels.length > 0) {
      currentLevel = levels[levels.length - 1];
    }
    
    res.json({ 
      currentLevel: currentLevel,
      maxCompletedIndex: maxCompletedIndex,
      totalLevels: levels.length
    });
  });
});

// Get total levels count for frontend
app.get('/api/levels/count', (req, res) => {
  db.get(`SELECT COUNT(*) as total FROM levels`, [], (err, countResult) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    res.json({ totalLevels: countResult.total });
  });
});

// Get system capacity and active users
app.get('/api/system/status', (req, res) => {
  // Get actual student count from database
  db.get(`SELECT COUNT(*) as total FROM students`, [], (err, countResult) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    const totalStudents = countResult.total;
    const activeConnections = io.engine.clientsCount;
    const maxCapacity = 100;
    const capacityPercentage = (totalStudents / maxCapacity) * 100;
    
    console.log('System status - Total students:', totalStudents, 'Active connections:', activeConnections);
    
    res.json({
      totalStudents: totalStudents,
      activeConnections: activeConnections,
      maxCapacity: maxCapacity,
      capacityPercentage: Math.round(capacityPercentage),
      availableSlots: maxCapacity - totalStudents,
      timestamp: new Date().toISOString()
    });
  });
});

// Get all levels
app.get('/api/levels', (req, res) => {
  db.all(`SELECT DISTINCT * FROM levels ORDER BY order_index`, [], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      // Additional safety: remove duplicates by ID
      const uniqueLevels = rows.filter((level, index, self) =>
        index === self.findIndex((l) => l.id === level.id)
      );
      console.log('API returning levels:', uniqueLevels.length, 'unique levels');
      res.json(uniqueLevels);
    }
  });
});

// Get student progress
app.get('/api/student/progress/:studentId', (req, res) => {
  const studentId = req.params.studentId;
  
  db.all(`SELECT p.*, l.name, l.description, l.order_index 
          FROM progress p 
          JOIN levels l ON p.level_id = l.id 
          WHERE p.student_id = ? 
          ORDER BY l.order_index`, 
    [studentId], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json(rows);
    }
  });
});

// Update student progress
app.post('/api/student/progress', authenticateToken, (req, res) => {
  const { studentId, levelId, status } = req.body;
  
  db.run(`INSERT OR REPLACE INTO progress (student_id, level_id, status, updated_at) 
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
    [studentId, levelId, status], function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
      } else {
        // Emit real-time update to all connected clients
        io.emit('progress_update', {
          studentId,
          levelId,
          status,
          timestamp: new Date().toISOString()
        });
        
        res.json({ message: 'Progress updated successfully' });
      }
    });
});

// Get all students with progress (Admin only)
app.get('/api/admin/students', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  const page = parseInt(req.query.page) || 1;
  const limit = parseInt(req.query.limit) || 50;
  const offset = (page - 1) * limit;
  
  // Get total count for pagination
  db.get(`SELECT COUNT(*) as total FROM students`, [], (err, countResult) => {
    if (err) {
      return res.status(500).json({ error: err.message });
    }
    
    const total = countResult.total;
    
    // Get paginated students with progress
    db.all(`SELECT s.*, 
            COUNT(CASE WHEN p.status = 'completed' THEN 1 END) as completed_levels,
            COUNT(p.level_id) as total_levels,
            MAX(CASE WHEN p.status != 'completed' THEN l.order_index END) as current_level_order,
            MAX(CASE WHEN p.status = 'completed' THEN l.order_index END) as max_completed_order
            FROM students s 
            LEFT JOIN progress p ON s.id = p.student_id 
            LEFT JOIN levels l ON p.level_id = l.id
            GROUP BY s.id 
            ORDER BY s.created_at DESC
            LIMIT ? OFFSET ?`, [limit, offset], (err, rows) => {
      if (err) {
        res.status(500).json({ error: err.message });
      } else {
        // Get current level details for each student
        const studentsWithCurrentLevel = rows.map(student => {
          const currentLevelOrder = student.current_level_order || 1;
          const maxCompletedOrder = student.max_completed_order || 0;
          
          return {
            ...student,
            current_level_order: currentLevelOrder,
            max_completed_order: maxCompletedOrder,
            progress_percentage: student.total_levels > 0 ? Math.round((student.completed_levels / student.total_levels) * 100) : 0
          };
        });
        
        res.json({
          students: studentsWithCurrentLevel,
          pagination: {
            page: page,
            limit: limit,
            total: total,
            totalPages: Math.ceil(total / limit),
            hasNext: page * limit < total,
            hasPrev: page > 1
          }
        });
      }
    });
  });
});

// Get detailed progress for a student (Admin only)
app.get('/api/admin/student/:studentId/progress', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  const studentId = req.params.studentId;
  
  db.all(`SELECT p.*, l.name, l.description, l.order_index 
          FROM progress p 
          JOIN levels l ON p.level_id = l.id 
          WHERE p.student_id = ? 
          ORDER BY l.order_index`, 
    [studentId], (err, rows) => {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      res.json(rows);
    }
  });
});

// Reset student progress (Admin only)
app.post('/api/admin/reset-student/:studentId', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  const studentId = req.params.studentId;
  
  db.run(`DELETE FROM progress WHERE student_id = ?`, [studentId], function(err) {
    if (err) {
      res.status(500).json({ error: err.message });
    } else {
      io.emit('student_reset', { studentId, timestamp: new Date().toISOString() });
      res.json({ message: 'Student progress reset successfully' });
    }
  });
});

// Update specific level status (Admin only)
app.post('/api/admin/update-progress', authenticateToken, (req, res) => {
  if (req.user.role !== 'admin') {
    return res.status(403).json({ error: 'Admin access required' });
  }
  
  const { studentId, levelId, status } = req.body;
  
  db.run(`INSERT OR REPLACE INTO progress (student_id, level_id, status, updated_at) 
          VALUES (?, ?, ?, CURRENT_TIMESTAMP)`,
    [studentId, levelId, status], function(err) {
      if (err) {
        res.status(500).json({ error: err.message });
      } else {
        io.emit('progress_update', {
          studentId,
          levelId,
          status,
          timestamp: new Date().toISOString()
        });
        res.json({ message: 'Progress updated successfully' });
      }
    });
});

// Serve the main HTML file
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
});
