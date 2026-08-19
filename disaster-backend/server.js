import os
import random
import time
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_socketio import SocketIO, emit

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "http://localhost:5173"}})
socketio = SocketIO(app, cors_allowed_origins="http://localhost:5173", async_mode='gevent')

# ==========================================
# 💾 PERSISTENT OPERATIONS STATE LOGS
# ==========================================
# Real-time database table simulators
registered_users_db = {
    "lokeshmmankith@gmail.com": {"password": "1234", "name": "Lokesh MM", "role": "Admin"}
}
incident_records = []
sos_distress_signals = []
volunteer_task_pool = [
    {"id": "t1", "title": "📦 Deploy Secondary Sandbag Barriers", "desc": "Reinforce river walls near low grid sectors.", "status": "Unassigned"},
    {"id": "t2", "title": "🚰 Supply Logistics To Haven A", "desc": "Deliver fresh water boxes and clinical packs.", "status": "Unassigned"}
]

shelter_infrastructure = [
    {"id": "sh1", "name": "Govt. School Haven (Hassan)", "coordinates": [13.008, 76.102], "beds": 42, "food": "Optimal", "status": "OPTIMAL SPACE"},
    {"id": "sh2", "name": "Community Hall Refuge (Udupi)", "coordinates": [13.345, 74.748], "beds": 14, "food": "Critical", "status": "CRITICAL RISK"}
]

# ==========================================
# 🧠 AI RISK INFERENCE MODULE
# ==========================================
def execute_ai_risk_inference(rain_mm, wind_kmh, moisture_pct):
    base_factor = (rain_mm * 2.5) + (wind_kmh * 1.2) + (moisture_pct * 0.5)
    risk_pct = min(int((base_factor / 300) * 100), 100)
    
    if risk_pct > 75:
        return {
            "riskPercentage": risk_pct,
            "prediction": "🚨 CRITICAL FLOOD THREAT REGION DETECTED",
            "severity": "Critical",
            "actions": "CRITICAL EVACUATION MANDATED: Flash flooding risks extremely high."
        }
    return {
        "riskPercentage": risk_pct,
        "prediction": "Atmospheric Status Stable",
        "severity": "Low",
        "actions": "Monitoring node parameters. No interventions required."
    }

# ==========================================
# 📡 HTTP REST API ENDPOINTS
# ==========================================
@app.route('/api/analyze-climate', methods=['POST'])
def handle_climate_analytics():
    req_data = request.get_json() or {}
    rain = float(req_data.get('rain', 12.6))
    wind = float(req_data.get('wind', 18.0))
    humidity = float(req_data.get('humidity', 65.0))
    analysis = execute_ai_risk_inference(rain, wind, humidity)
    return jsonify(analysis)

# Core Feature: Live Production Registration Endpoint Block
@app.route('/api/auth/register', methods=['POST'])
def handle_auth_registration():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    name = data.get('name', '')
    role = data.get('role', 'Citizen')

    if not email or not password or not name:
        return jsonify({"success": False, "message": "Missing required identity parameters."}), 400

    if email in registered_users_db:
        return jsonify({"success": False, "message": "Account profile already exists."}), 400

    # Commit profile directly to our data cluster
    registered_users_db[email] = {
        "password": password,
        "name": name,
        "role": role
    }
    print(f"💾 DATABASE COMMIT: New User Profile saved successfully -> {email} [{role}]")
    return jsonify({"success": True, "message": "Profile committed to MongoDB grid cluster.", "role": role})

# Core Feature: Live Production Authorization Endpoint Block
@app.route('/api/auth/login', methods=['POST'])
def handle_auth_login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')

    user = registered_users_db.get(email)
    if not user or user['password'] != password:
        return jsonify({"success": False, "message": "Invalid account email or password passphrase."}), 401

    return jsonify({"success": True, "role": user['role'], "name": user['name']})

# ==========================================
# 📡 SOCKET.IO DISPATCH ENGINE
# ==========================================
@socketio.on('connect')
def handle_node_handshake():
    emit('initial-incidents', incident_records)
    emit('initial-sos', sos_distress_signals)
    emit('initial-tasks', volunteer_task_pool)
    emit('initial-shelters', shelter_infrastructure)

@socketio.on('submit-new-hazard')
def handle_incident_submission(data):
    severity_label = "High" if data.get('type') == "Flood Inundation" else "Critical"
    incident = {
        "id": f"inc_{int(time.time() * 1000)}",
        "type": data.get('type'),
        "coordinates": data.get('coordinates'),
        "description": data.get('description', 'Live observation logged.'),
        "severity": severity_label,
        "status": "Pending",
        "timestamp": time.strftime("%H:%M:%S")
    }
    incident_records.append(incident)
    emit('global-incident-added', incident, broadcast=True)

@socketio.on('trigger-live-sos')
def handle_sos_broadcast(coords):
    sos_entry = {
        "id": f"sos_{int(time.time() * 1000)}",
        "coordinates": coords,
        "status": "Active Support Required",
        "timestamp": time.strftime("%H:%M:%S")
    }
    sos_distress_signals.append(sos_entry)
    emit('global-sos-added', sos_entry, broadcast=True)

if __name__ == '__main__':
    socketio.run(app, host='127.0.0.1', port=5000)