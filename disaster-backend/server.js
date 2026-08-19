const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: "*" } });

const registeredUsers = {
    "lokeshmmankith@gmail.com": { password: "1234", name: "Lokesh MM", role: "Admin" }
};
let incidents = [];
let sosAlerts = [];
let tasks = [
    { id: "t1", title: "📦 Deploy Secondary Sandbag Barriers", description: "Reinforce river walls.", status: "Unassigned" }
];
let shelters = [
    { id: "sh1", name: "Govt. School Haven (Hassan)", coordinates: [13.008, 76.102], beds: 42, food: "Optimal", status: "OPTIMAL SPACE" }
];

app.post('/api/analyze-climate', (req, res) => {
    res.json({ riskPercentage: 92, prediction: "⚠️ CRITICAL FLOOD THREAT REGION", severity: "Critical", actions: "Evacuate instantly." });
});

app.post('/api/auth/register', (req, res) => {
    const { email, password, name, role } = req.body;
    registeredUsers[email.toLowerCase()] = { password, name, role };
    res.json({ success: true, role });
});

app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body;
    const user = registeredUsers[email.toLowerCase()];
    if (!user || user.password !== password) return res.status(401).json({ success: false, message: "Invalid credentials." });
    res.json({ success: true, role: user.role, name: user.name });
});

io.on('connection', (socket) => {
    socket.emit('initial-incidents', incidents);
    socket.emit('initial-sos', sosAlerts);
    socket.emit('initial-tasks', tasks);
    socket.emit('initial-shelters', shelters);

    socket.on('submit-new-hazard', (data) => {
        const item = { id: `inc_${Date.now()}`, ...data, status: "Pending", severity: "High" };
        incidents.push(item);
        io.emit('global-incident-added', item);
    });

    socket.on('trigger-live-sos', (coords) => {
        const item = { id: `sos_${Date.now()}`, coordinates: coords, status: "Active" };
        sosAlerts.push(item);
        io.emit('global-sos-added', item);
    });
});

server.listen(5000, () => console.log('🚀 Node.js backend running on port 5000'));