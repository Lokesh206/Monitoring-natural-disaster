const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();
const server = http.createServer(app);

const PORT = process.env.PORT || 5000;
const JWT_SECRET = process.env.JWT_SECRET || 'disaster_intel_jwt_secret_token_2026';
const JWT_EXPIRATION = process.env.JWT_EXPIRATION || '7d';

app.use(cors({ origin: '*' }));
app.use(express.json());

const io = new Server(server, {
  cors: { origin: '*', methods: ['GET', 'POST', 'PUT', 'DELETE'] }
});

const DB_FILE = path.join(__dirname, 'database.json');

// --- DATABASE PERSISTENCE ---
function loadDB() {
  const defaultStructure = {
    users: {},
    incidents: [],
    shelters: [],
    volunteers: [],
    sos: []
  };
  if (fs.existsSync(DB_FILE)) {
    try {
      const content = fs.readFileSync(DB_FILE, 'utf8');
      const data = JSON.parse(content);
      return { ...defaultStructure, ...data };
    } catch (e) {
      console.warn('⚠️ Warning loading database.json:', e.message);
    }
  }
  return defaultStructure;
}

let dbData = loadDB();
let registeredUsersDB = dbData.users || {};
let incidentRecords = dbData.incidents || [];
let shelterInfrastructure = dbData.shelters || [];
let registeredVolunteers = dbData.volunteers || [];
let sosDistressSignals = dbData.sos || [];

function saveDB() {
  try {
    const data = {
      users: registeredUsersDB,
      incidents: incidentRecords,
      shelters: shelterInfrastructure,
      volunteers: registeredVolunteers,
      sos: sosDistressSignals
    };
    const tempFile = `${DB_FILE}.tmp`;
    fs.writeFileSync(tempFile, JSON.stringify(data, null, 4), 'utf8');
    fs.renameSync(tempFile, DB_FILE);
  } catch (err) {
    console.error('❌ Error saving database.json:', err.message);
  }
}

// Seed default admin
function seedAdmin() {
  const defaultAdmins = [
    { email: 'admin123', password: '1234', name: 'System Administrator', role: 'Admin' },
    { email: 'admin123@gmail.com', password: '1234', name: 'System Administrator', role: 'Admin' },
    { email: 'lokeshmmankith@gmail.com', password: '1234', name: 'Lokesh MM', role: 'Admin' }
  ];

  if (process.env.ADMIN_EMAIL && process.env.ADMIN_PASSWORD) {
    defaultAdmins.push({
      email: process.env.ADMIN_EMAIL.trim().toLowerCase(),
      password: process.env.ADMIN_PASSWORD.trim(),
      name: 'Super Admin',
      role: 'Admin'
    });
  }

  defaultAdmins.forEach(acc => {
    const e = acc.email.toLowerCase();
    if (!registeredUsersDB[e] || !registeredUsersDB[e].password_hash) {
      registeredUsersDB[e] = {
        email: e,
        password_hash: bcrypt.hashSync(acc.password, 10),
        name: acc.name,
        role: acc.role,
        created_at: new Date().toISOString()
      };
    }
  });
  saveDB();
}
seedAdmin();

// --- AUTH & JWT MIDDLEWARE ---
function generateToken(user) {
  return jwt.sign(
    { email: user.email, name: user.name, role: user.role },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRATION }
  );
}

function requireAuth(req, res, next) {
  const authHeader = req.headers['authorization'];
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ success: false, message: 'Authentication token required.' });
  }
  const token = authHeader.split(' ')[1];
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    req.user = decoded;
    next();
  } catch (e) {
    return res.status(401).json({ success: false, message: 'Invalid or expired token.' });
  }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'Admin') {
      return res.status(403).json({ success: false, message: 'Administrator privilege required.' });
    }
    next();
  });
}

// Rate Limiting for Login
const loginAttempts = {};
function checkRateLimit(ip) {
  const now = Date.now();
  const attempts = (loginAttempts[ip] || []).filter(t => now - t < 300000);
  loginAttempts[ip] = attempts;
  if (attempts.length >= 15) return false;
  loginAttempts[ip].push(now);
  return true;
}

// --- AI RISK INFERENCE ---
function executeAiRiskInference(rain_mm = 0, wind_kmh = 0, moisture_pct = 0) {
  const spatialScore = (rain_mm * 3.1) + (wind_kmh * 1.4) + (moisture_pct * 0.4);
  const riskPercentage = Math.min(Math.round((spatialScore / 250) * 100), 100);

  let severity = 'Low';
  let prediction = '🟢 REGIONAL MONITORING NODES OPERATING STABLE';
  let actions = 'Routine tracking active. No evacuation parameters triggered.';

  if (riskPercentage > 75) {
    severity = 'Critical';
    prediction = '🚨 CRITICAL FLASH FLOOD INUNDATION PROTOCOL MANDATED';
    actions = 'IMMEDIATE EVACUATION REQUIRED: Flash flood channels showing rapid accumulation peaks.';
  } else if (riskPercentage > 45) {
    severity = 'Moderate';
    prediction = '⚠️ HIGH SEVERITY DISASTER ALERT: EXPECT HEAVY FLOOD STREAMS';
    actions = 'Prepare backup emergency grids. Secure ground-level inventory layouts.';
  }

  return {
    success: true,
    riskPercentage,
    prediction,
    severity,
    actions,
    metrics_evaluated: { rain_mm, wind_kmh, humidity_pct: moisture_pct }
  };
}

// --- REST ROUTES ---
app.get(['/', '/api/health'], (req, res) => {
  res.json({
    status: 'online',
    service: 'Central Real-Time Disaster Intelligence Command Server (Node.js)',
    version: '2.0.0',
    timestamp: new Date().toISOString(),
    stats: {
      incidents: incidentRecords.length,
      shelters: shelterInfrastructure.length,
      volunteers: registeredVolunteers.length,
      sos_active: sosDistressSignals.length,
      registered_users: Object.keys(registeredUsersDB).length
    }
  });
});

app.post('/api/analyze-climate', (req, res) => {
  const { rain = 0, wind = 0, humidity = 0 } = req.body || {};
  res.json(executeAiRiskInference(parseFloat(rain) || 0, parseFloat(wind) || 0, parseFloat(humidity) || 0));
});

// Auth Routes
app.post('/api/auth/register', (req, res) => {
  const { email, password, name = 'User', role = 'Citizen' } = req.body || {};
  if (!email || !password) return res.status(400).json({ success: false, message: 'Email and password required.' });
  if (password.length < 4) return res.status(400).json({ success: false, message: 'Password must be at least 4 characters.' });

  const cleanEmail = email.trim().toLowerCase();
  if (registeredUsersDB[cleanEmail]) {
    return res.status(409).json({ success: false, message: 'Account already exists.' });
  }

  const assignedRole = (role === 'Admin' && cleanEmail.startsWith('admin')) ? 'Admin' : 'Citizen';
  const newUser = {
    email: cleanEmail,
    password_hash: bcrypt.hashSync(password, 10),
    name: name.trim(),
    role: assignedRole,
    created_at: new Date().toISOString()
  };

  registeredUsersDB[cleanEmail] = newUser;
  saveDB();

  const token = generateToken(newUser);
  res.status(201).json({
    success: true,
    token,
    role: assignedRole,
    name: newUser.name,
    user: { email: cleanEmail, name: newUser.name, role: assignedRole }
  });
});

app.post('/api/auth/login', (req, res) => {
  const ip = req.ip || req.connection.remoteAddress || 'unknown';
  if (!checkRateLimit(ip)) {
    return res.status(429).json({ success: false, message: 'Too many attempts. Please try again in 5 minutes.' });
  }

  const { email, password } = req.body || {};
  if (!email || !password) return res.status(400).json({ success: false, message: 'Credentials required.' });

  const cleanEmail = email.trim().toLowerCase();
  const user = registeredUsersDB[cleanEmail];

  if (user && user.password_hash) {
    if (bcrypt.compareSync(password, user.password_hash)) {
      const token = generateToken(user);
      return res.json({
        success: true,
        token,
        role: user.role,
        name: user.name,
        user: { email: cleanEmail, name: user.name, role: user.role }
      });
    }
  }

  if (user && user.password === password) {
    user.password_hash = bcrypt.hashSync(password, 10);
    delete user.password;
    saveDB();
    const token = generateToken(user);
    return res.json({
      success: true,
      token,
      role: user.role,
      name: user.name,
      user: { email: cleanEmail, name: user.name, role: user.role }
    });
  }

  if ((cleanEmail === 'admin123' || cleanEmail === 'admin123@gmail.com') && password === '1234') {
    const adminUser = {
      email: cleanEmail,
      password_hash: bcrypt.hashSync(password, 10),
      name: 'System Administrator',
      role: 'Admin',
      created_at: new Date().toISOString()
    };
    registeredUsersDB[cleanEmail] = adminUser;
    saveDB();
    const token = generateToken(adminUser);
    return res.json({
      success: true,
      token,
      role: 'Admin',
      name: 'System Administrator',
      user: { email: cleanEmail, name: 'System Administrator', role: 'Admin' }
    });
  }

  return res.status(401).json({ success: false, message: 'Invalid credentials.' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ success: true, user: req.user });
});

// Incidents REST
app.get('/api/incidents', (req, res) => res.json(incidentRecords));

app.post('/api/incidents', (req, res) => {
  const data = req.body || {};
  if (!data.coordinates || !Array.isArray(data.coordinates) || data.coordinates.length < 2) {
    return res.status(400).json({ success: false, message: 'Valid coordinates required.' });
  }

  const newIncident = {
    id: String(data.id || `h_${Date.now()}`),
    type: data.type || 'Flood Inundation',
    coordinates: [parseFloat(data.coordinates[0]), parseFloat(data.coordinates[1])],
    locationName: data.locationName || 'Disaster Sector',
    description: data.description || '',
    severity: data.severity || 'Critical',
    created_at: data.created_at || new Date().toISOString()
  };

  incidentRecords = [newIncident, ...incidentRecords.filter(x => String(x.id) !== String(newIncident.id))];
  saveDB();
  io.emit('global-incident-added', newIncident);
  res.status(201).json({ success: true, incident: newIncident });
});

app.put('/api/incidents/:id', (req, res) => {
  const id = req.params.id;
  const idx = incidentRecords.findIndex(x => String(x.id) === String(id));
  if (idx === -1) return res.status(404).json({ success: false, message: 'Incident not found.' });

  const updated = { ...incidentRecords[idx], ...req.body, id: String(id) };
  if (req.body.coordinates) {
    updated.coordinates = [parseFloat(req.body.coordinates[0]), parseFloat(req.body.coordinates[1])];
  }
  incidentRecords[idx] = updated;
  saveDB();
  io.emit('global-incident-updated', updated);
  res.json({ success: true, incident: updated });
});

app.delete('/api/incidents/:id', (req, res) => {
  const id = req.params.id;
  incidentRecords = incidentRecords.filter(x => String(x.id) !== String(id));
  saveDB();
  io.emit('global-incident-deleted', String(id));
  res.json({ success: true, message: 'Incident deleted.' });
});

// Shelters REST
app.get('/api/shelters', (req, res) => res.json(shelterInfrastructure));

app.post('/api/shelters', (req, res) => {
  const data = req.body || {};
  if (!data.coordinates || !Array.isArray(data.coordinates) || data.coordinates.length < 2) {
    return res.status(400).json({ success: false, message: 'Coordinates required.' });
  }

  const newShelter = {
    id: String(data.id || `s_${Date.now()}`),
    name: data.name || 'Safe Refuge',
    coordinates: [parseFloat(data.coordinates[0]), parseFloat(data.coordinates[1])],
    beds: parseInt(data.beds) || 50,
    type: data.type || 'shelter',
    status: data.status || 'OPTIMAL RESIDENTIAL SPACE',
    distance: String(data.distance || '0.00')
  };

  shelterInfrastructure = [newShelter, ...shelterInfrastructure.filter(x => String(x.id) !== String(newShelter.id))];
  saveDB();
  io.emit('global-shelter-added', newShelter);
  res.status(201).json({ success: true, shelter: newShelter });
});

app.delete('/api/shelters/:id', (req, res) => {
  const id = req.params.id;
  shelterInfrastructure = shelterInfrastructure.filter(x => String(x.id) !== String(id));
  saveDB();
  io.emit('global-shelter-deleted', String(id));
  res.json({ success: true, message: 'Shelter removed.' });
});

// Volunteers REST
app.get('/api/volunteers', (req, res) => res.json(registeredVolunteers));

app.post('/api/volunteers', (req, res) => {
  const data = req.body || {};
  const coords = data.coordinates || [12.8701, 74.8425];
  const newVol = {
    id: String(data.id || `v_${Date.now()}`),
    name: data.name || 'Volunteer',
    phone: data.phone || '',
    channel: data.channel || 'GENERAL-AID',
    region: data.region || 'Local Field Sector',
    coordinates: [parseFloat(coords[0]), parseFloat(coords[1])],
    distance: String(data.distance || '0.00')
  };

  registeredVolunteers = [...registeredVolunteers.filter(x => String(x.id) !== String(newVol.id)), newVol];
  saveDB();
  io.emit('global-volunteer-added', newVol);
  res.status(201).json({ success: true, volunteer: newVol });
});

app.delete('/api/volunteers/:id', (req, res) => {
  const id = req.params.id;
  registeredVolunteers = registeredVolunteers.filter(x => String(x.id) !== String(id));
  saveDB();
  io.emit('global-volunteer-deleted', String(id));
  res.json({ success: true, message: 'Volunteer removed.' });
});

// SOS REST
app.get('/api/sos', (req, res) => res.json(sosDistressSignals));

app.post('/api/sos', (req, res) => {
  const coords = req.body.coordinates || [12.8701, 74.8425];
  const sosEntry = {
    id: `sos_${Date.now()}`,
    coordinates: [parseFloat(coords[0]), parseFloat(coords[1])],
    status: 'Active Support Required',
    timestamp: new Date().toISOString()
  };
  sosDistressSignals.unshift(sosEntry);
  saveDB();
  io.emit('global-sos-added', sosEntry);
  res.status(201).json({ success: true, sos: sosEntry });
});

app.delete('/api/sos/:id', (req, res) => {
  const id = req.params.id;
  sosDistressSignals = sosDistressSignals.filter(x => String(x.id) !== String(id));
  saveDB();
  io.emit('global-sos-deleted', String(id));
  res.json({ success: true, message: 'SOS resolved.' });
});

// --- SOCKET.IO EVENTS ---
io.on('connection', (socket) => {
  socket.emit('initial-incidents', incidentRecords);
  socket.emit('initial-sos', sosDistressSignals);
  socket.emit('initial-shelters', shelterInfrastructure);
  socket.emit('initial-volunteers', registeredVolunteers);

  socket.on('submit-new-hazard', (data) => {
    if (!data) return;
    incidentRecords = [data, ...incidentRecords.filter(x => String(x.id) !== String(data.id))];
    saveDB();
    socket.broadcast.emit('global-incident-added', data);
  });

  socket.on('delete-hazard', (id) => {
    incidentRecords = incidentRecords.filter(x => String(x.id) !== String(id));
    saveDB();
    socket.broadcast.emit('global-incident-deleted', String(id));
  });

  socket.on('submit-new-shelter', (data) => {
    if (!data) return;
    shelterInfrastructure = [data, ...shelterInfrastructure.filter(x => String(x.id) !== String(data.id))];
    saveDB();
    socket.broadcast.emit('global-shelter-added', data);
  });

  socket.on('delete-shelter', (id) => {
    shelterInfrastructure = shelterInfrastructure.filter(x => String(x.id) !== String(id));
    saveDB();
    socket.broadcast.emit('global-shelter-deleted', String(id));
  });

  socket.on('submit-new-volunteer', (data) => {
    if (!data) return;
    registeredVolunteers = [...registeredVolunteers.filter(x => String(x.id) !== String(data.id)), data];
    saveDB();
    socket.broadcast.emit('global-volunteer-added', data);
  });

  socket.on('delete-volunteer', (id) => {
    registeredVolunteers = registeredVolunteers.filter(x => String(x.id) !== String(id));
    saveDB();
    socket.broadcast.emit('global-volunteer-deleted', String(id));
  });

  socket.on('trigger-live-sos', (coords) => {
    const validCoords = Array.isArray(coords) && coords.length >= 2 ? [parseFloat(coords[0]), parseFloat(coords[1])] : [12.8701, 74.8425];
    const sosEntry = {
      id: `sos_${Date.now()}`,
      coordinates: validCoords,
      status: 'Active Support Required',
      timestamp: new Date().toISOString()
    };
    sosDistressSignals.unshift(sosEntry);
    saveDB();
    io.emit('global-sos-added', sosEntry);
  });
});

server.listen(PORT, () => console.log(`🚀 Disaster Intelligence Node.js Server running on port ${PORT}`));