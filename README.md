# 🛡️ Central Real-Time Disaster Intelligence Command System

An enterprise real-time disaster tracking, natural calamity monitoring, and emergency evacuation intelligence system built with React, Leaflet, Socket.IO, and Python/Node.js.

---

## 🌟 Key Features

1. **⚡ Ultra-Fast 3-Tier Geolocation Engine**:
   - 0ms instant startup from local cache
   - High-accuracy GPS with fast 3.5s timeout
   - Resilient multi-provider IP geolocation fallback (`ipwho.is`, `geojs.io`, `ipapi.co`)
   - One-touch "📍 Locate Me" button

2. **🛠️ Admin Disaster Deployment & Real-Time Map Updates**:
   - Instant optimistic map rendering with pulsing danger radius circles (Critical, High, Moderate)
   - Non-blocking background reverse geocoding
   - **Interactive Map Click Location Picker**: Click anywhere on the map to set disaster or shelter coordinates
   - "📍 Use My Live Location" quick autofill button
   - Live synchronization across all connected citizen nodes via Socket.IO

3. **🧭 User Panel Evacuation Routing & Directions**:
   - Automatic road network route calculation to safe shelters and hospitals (OSRM engine)
   - Glowing evacuation polyline rendered on tactical dark map
   - **Live Navigation HUD**: Displays distance (km), driving ETA, walking ETA, and step guidance
   - One-click **"🗺️ Open in Google Maps"** for real-time mobile turn-by-turn navigation

4. **🔒 Enterprise-Grade Security & Authentication**:
   - **Bcrypt** password hashing
   - **JWT (JSON Web Tokens)** with persistent session auto-resumption (`localStorage`)
   - Role-Based Access Control (RBAC): Admin vs Citizen roles
   - Protected REST API endpoints & Socket.IO auth
   - Brute-force rate limiting protection

5. **🤖 AI Climate Horizon & Risk Forecast**:
   - Live telemetry feed: Temperature, Humidity, Wind Speed, and Rain Precipitation (Open-Meteo)
   - Spatial risk scoring algorithm
   - Multilingual AI Emergency Assistant (Flood, Landslide, Cyclone, Earthquake survival rules)

6. **📄 PDF Crisis Intelligence Exporter**:
   - Generates official situation reports with live weather, active danger zones, shelter capacities, and hotlines.

7. **🌐 Multilingual Interface**:
   - English, Kannada (ಕನ್ನಡ), and Hindi (हिंदी).

---

## 🚀 Quick Start (Local Development)

### 1. Start the Backend Server

You can run either the **Python** or **Node.js** backend:

#### Option A: Python Backend (Flask + Socket.IO)
```powershell
cd disaster-backend
pip install -r requirements.txt
python server.py
```

#### Option B: Node.js Backend (Express + Socket.IO)
```powershell
cd disaster-backend
npm install
node server.js
```

> **Default Admin Account:**
> - Email: `admin123` or `admin123@gmail.com`
> - Password: `1234`

### 2. Start the Frontend Application

```powershell
cd disaster-frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## 🧪 Automated Testing

Run the automated backend test suite covering Auth, JWT, Security, Incidents, Shelters, and AI analytics:

```powershell
cd disaster-backend
python test_backend.py
```

---

## 🌐 Real Server & Production Deployment

### Backend Environment Variables (`.env`)
```ini
PORT=5000
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRATION_HOURS=168
ADMIN_EMAIL=admin123@gmail.com
ADMIN_PASSWORD=your_secure_password
CORS_ORIGIN=*
NODE_ENV=production
```

### Frontend Environment Variables (`.env`)
```ini
VITE_BACKEND_URL=https://your-backend-domain.com
```

### Production Build
```powershell
cd disaster-frontend
npm run build
```
The compiled production bundle is located in `disaster-frontend/dist`.

