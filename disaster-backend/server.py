import os
import time
import json
from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_socketio import SocketIO, emit

app = Flask(__name__)
CORS(app, resources={r"/*": {"origins": "*"}})
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='gevent')

DB_FILE = 'database.json'

# ==========================================
# 💾 PERSISTENT DATABASE LOAD/SAVE LOGIC
# ==========================================
def load_db():
    if os.path.exists(DB_FILE):
        with open(DB_FILE, 'r') as f:
            try:
                return json.load(f)
            except:
                pass
    return {"incidents": [], "shelters": [], "volunteers": [], "sos": []}

def save_db():
    with open(DB_FILE, 'w') as f:
        json.dump({
            "incidents": incident_records,
            "shelters": shelter_infrastructure,
            "volunteers": registered_volunteers,
            "sos": sos_distress_signals
        }, f, indent=4)

# Load existing data on server startup
db_data = load_db()
incident_records = db_data.get("incidents", [])
shelter_infrastructure = db_data.get("shelters", [])
registered_volunteers = db_data.get("volunteers", [])
sos_distress_signals = db_data.get("sos", [])

registered_users_db = {
    "admin123": {"password": "1234", "name": "System Administrator", "role": "Admin"},
    "lokeshmmankith@gmail.com": {"password": "1234", "name": "Lokesh MM", "role": "Admin"}
}

# ==========================================
# 🧠 CORE AI RISK INFERENCE ROUTINE
# ==========================================
def execute_ai_risk_inference(rain_mm, wind_kmh, moisture_pct):
    spatial_score = (rain_mm * 3.1) + (wind_kmh * 1.4) + (moisture_pct * 0.4)
    risk_percentage = min(int((spatial_score / 250) * 100), 100)
    
    severity = "Low"
    prediction = "🟢 REGIONAL MONITORING NODES OPERATING STABLE"
    actions = "Routine tracking active. No evacuation parameters triggered."
    
    if risk_percentage > 75:
        severity = "Critical"
        prediction = "🚨 CRITICAL FLASH FLOOD INUNDATION PROTOCOL MANDATED"
        actions = "IMMEDIATE EVACUATION REQUIRED: Flash flood channels showing rapid accumulation peaks."
    elif risk_percentage > 45:
        severity = "Moderate"
        prediction = "⚠️ HIGH SEVERITY DISASTER ALERT: EXPECT HEAVY FLOOD STREAMS"
        actions = "Prepare backup emergency grids. Secure ground-level inventory layouts."

    return {
        "success": True,
        "riskPercentage": risk_percentage,
        "prediction": prediction,
        "severity": severity,
        "actions": actions,
        "metrics_evaluated": {"rain_mm": rain_mm, "wind_kmh": wind_kmh, "humidity_pct": moisture_pct}
    }

# ==========================================
# 📡 REST API CONTROL LAYER
# ==========================================
@app.route('/')
def home():
    return jsonify({"status": "Central Disaster Intelligence Server Online"})

@app.route('/api/analyze-climate', methods=['POST'])
def handle_climate_analytics():
    req_data = request.get_json() or {}
    rain = float(req_data.get('rain', 0.0))
    wind = float(req_data.get('wind', 0.0))
    humidity = float(req_data.get('humidity', 0.0))
    return jsonify(execute_ai_risk_inference(rain, wind, humidity))

@app.route('/api/auth/register', methods=['POST'])
def handle_auth_registration():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    name = data.get('name', 'User')
    role = data.get('role', 'Citizen')

    if not email or not password:
        return jsonify({"success": False, "message": "Missing required fields."}), 400
    if email in registered_users_db:
        return jsonify({"success": False, "message": "Account already exists."}), 400

    registered_users_db[email] = {"password": password, "name": name, "role": role}
    return jsonify({"success": True, "message": "Account initialized successfully.", "role": role})

@app.route('/api/auth/login', methods=['POST'])
def handle_auth_login():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '')
    role = data.get('role', 'Citizen')

    if role == 'Admin' or email in ['admin123', 'admin123@gmail.com']:
        if (email == 'admin123' or email == 'admin123@gmail.com') and password == '1234':
            return jsonify({"success": True, "role": "Admin", "name": "System Administrator"})
        return jsonify({"success": False, "message": "Invalid Admin Credentials."}), 401

    user = registered_users_db.get(email)
    if user and user['password'] == password:
        return jsonify({"success": True, "role": user['role'], "name": user['name']})
    
    return jsonify({"success": True, "role": "Citizen", "name": email.split('@')[0]})

# ==========================================
# 📡 SOCKET.IO REAL-TIME DISPATCH ENGINE
# ==========================================
@socketio.on('connect')
def handle_node_handshake():
    emit('initial-incidents', incident_records)
    emit('initial-sos', sos_distress_signals)
    emit('initial-shelters', shelter_infrastructure)
    emit('initial-volunteers', registered_volunteers)

# --- INCIDENTS / HAZARDS ---
@socketio.on('submit-new-hazard')
def handle_incident_submission(data):
    global incident_records
    incident_records = [x for x in incident_records if str(x.get('id')) != str(data.get('id'))]
    incident_records.append(data)
    save_db() # Save instantly
    emit('global-incident-added', data, broadcast=True)

@socketio.on('delete-hazard')
def handle_delete_hazard(hazard_id):
    global incident_records
    incident_records = [x for x in incident_records if str(x.get('id')) != str(hazard_id)]
    save_db() # Save instantly
    emit('global-incident-deleted', str(hazard_id), broadcast=True)

# --- SHELTERS & HOSPITALS ---
@socketio.on('submit-new-shelter')
def handle_shelter_submission(data):
    global shelter_infrastructure
    shelter_infrastructure = [x for x in shelter_infrastructure if str(x.get('id')) != str(data.get('id'))]
    shelter_infrastructure.append(data)
    save_db()
    emit('global-shelter-added', data, broadcast=True)

@socketio.on('delete-shelter')
def handle_delete_shelter(shelter_id):
    global shelter_infrastructure
    shelter_infrastructure = [x for x in shelter_infrastructure if str(x.get('id')) != str(shelter_id)]
    save_db()
    emit('global-shelter-deleted', str(shelter_id), broadcast=True)

# --- VOLUNTEERS ---
@socketio.on('submit-new-volunteer')
def handle_volunteer_submission(data):
    global registered_volunteers
    registered_volunteers = [x for x in registered_volunteers if str(x.get('id')) != str(data.get('id'))]
    registered_volunteers.append(data)
    save_db()
    emit('global-volunteer-added', data, broadcast=True)

@socketio.on('delete-volunteer')
def handle_delete_volunteer(vol_id):
    global registered_volunteers
    registered_volunteers = [x for x in registered_volunteers if str(x.get('id')) != str(vol_id)]
    save_db()
    emit('global-volunteer-deleted', str(vol_id), broadcast=True)

# --- SOS ALERTS ---
@socketio.on('trigger-live-sos')
def handle_sos_broadcast(coords):
    sos_entry = {
        "id": f"sos_{int(time.time() * 1000)}",
        "coordinates": coords,
        "status": "Active Support Required"
    }
    sos_distress_signals.append(sos_entry)
    save_db()
    emit('global-sos-added', sos_entry, broadcast=True)

if __name__ == '__main__':
    socketio.run(app, host='0.0.0.0', port=5000)