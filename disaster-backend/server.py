import os
import sys
import time
import json
import datetime
import functools

# Configure UTF-8 for Windows console
if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

from flask import Flask, jsonify, request
from flask_cors import CORS
from flask_socketio import SocketIO, emit
import jwt
from werkzeug.security import generate_password_hash, check_password_hash
from dotenv import load_dotenv

load_dotenv()

app = Flask(__name__)
app.config['SECRET_KEY'] = os.environ.get('SECRET_KEY', 'disaster_intel_super_secret_key_2026')
JWT_SECRET = os.environ.get('JWT_SECRET', 'disaster_intel_jwt_secret_token_2026')
JWT_EXPIRATION_HOURS = int(os.environ.get('JWT_EXPIRATION_HOURS', 168)) # 7 days default

CORS(app, resources={r"/*": {"origins": "*"}})
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

DB_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'database.json')

# ==========================================
# 💾 PERSISTENT DATABASE ENGINE
# ==========================================
def load_db():
    default_structure = {
        "users": {},
        "incidents": [],
        "shelters": [],
        "volunteers": [],
        "sos": []
    }
    if os.path.exists(DB_FILE):
        try:
            with open(DB_FILE, 'r', encoding='utf-8') as f:
                data = json.load(f)
                for k, v in default_structure.items():
                    if k not in data:
                        data[k] = v
                return data
        except Exception as e:
            print(f"⚠️ Warning loading {DB_FILE}: {e}")
    return default_structure

def save_db():
    try:
        data = {
            "users": registered_users_db,
            "incidents": incident_records,
            "shelters": shelter_infrastructure,
            "volunteers": registered_volunteers,
            "sos": sos_distress_signals
        }
        temp_file = f"{DB_FILE}.tmp"
        with open(temp_file, 'w', encoding='utf-8') as f:
            json.dump(data, f, indent=4, ensure_ascii=False)
        if os.path.exists(DB_FILE):
            os.replace(temp_file, DB_FILE)
        else:
            os.rename(temp_file, DB_FILE)
    except Exception as e:
        print(f"❌ Error saving to database: {e}")

# Startup Data Load
db_data = load_db()
incident_records = db_data.get("incidents", [])
shelter_infrastructure = db_data.get("shelters", [])
registered_volunteers = db_data.get("volunteers", [])
sos_distress_signals = db_data.get("sos", [])
registered_users_db = db_data.get("users", {})

# Seed default admin if not present
def seed_default_admin():
    admin_accounts = [
        {"email": "admin123", "password": "1234", "name": "System Administrator", "role": "Admin"},
        {"email": "admin123@gmail.com", "password": "1234", "name": "System Administrator", "role": "Admin"},
        {"email": "lokeshmmankith@gmail.com", "password": "1234", "name": "Lokesh MM", "role": "Admin"}
    ]
    custom_admin_email = os.environ.get('ADMIN_EMAIL')
    custom_admin_pass = os.environ.get('ADMIN_PASSWORD')
    if custom_admin_email and custom_admin_pass:
        admin_accounts.append({
            "email": custom_admin_email.strip().lower(),
            "password": custom_admin_pass.strip(),
            "name": "Super Admin",
            "role": "Admin"
        })

    for acc in admin_accounts:
        e = acc["email"].lower()
        if e not in registered_users_db or not registered_users_db[e].get("password_hash"):
            registered_users_db[e] = {
                "email": e,
                "password_hash": generate_password_hash(acc["password"]),
                "name": acc["name"],
                "role": acc["role"],
                "created_at": datetime.datetime.utcnow().isoformat()
            }
    save_db()

seed_default_admin()

# ==========================================
# 🛡️ AUTHENTICATION & SECURITY MIDDLEWARE
# ==========================================
LOGIN_ATTEMPTS = {}
MAX_ATTEMPTS = 15
ATTEMPT_WINDOW_SEC = 300

def check_rate_limit(client_ip):
    now = time.time()
    attempts = LOGIN_ATTEMPTS.get(client_ip, [])
    attempts = [t for t in attempts if now - t < ATTEMPT_WINDOW_SEC]
    LOGIN_ATTEMPTS[client_ip] = attempts
    if len(attempts) >= MAX_ATTEMPTS:
        return False
    LOGIN_ATTEMPTS[client_ip].append(now)
    return True

def generate_jwt(user_dict):
    payload = {
        "sub": user_dict["email"],
        "email": user_dict["email"],
        "name": user_dict.get("name", "User"),
        "role": user_dict.get("role", "Citizen"),
        "exp": datetime.datetime.utcnow() + datetime.timedelta(hours=JWT_EXPIRATION_HOURS),
        "iat": datetime.datetime.utcnow()
    }
    return jwt.encode(payload, JWT_SECRET, algorithm="HS256")

def decode_jwt(token):
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=["HS256"])
        return payload
    except (jwt.ExpiredSignatureError, jwt.InvalidTokenError):
        return None

def require_auth(f):
    @functools.wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get('Authorization', '')
        if not auth_header.startswith('Bearer '):
            return jsonify({"success": False, "message": "Authentication token required."}), 401
        
        token = auth_header.split(' ', 1)[1].strip()
        payload = decode_jwt(token)
        if not payload:
            return jsonify({"success": False, "message": "Invalid or expired token."}), 401
        
        request.current_user = payload
        return f(*args, **kwargs)
    return decorated

def require_admin(f):
    @functools.wraps(f)
    def decorated(*args, **kwargs):
        auth_header = request.headers.get('Authorization', '')
        if not auth_header.startswith('Bearer '):
            return jsonify({"success": False, "message": "Admin authorization token required."}), 401
        
        token = auth_header.split(' ', 1)[1].strip()
        payload = decode_jwt(token)
        if not payload:
            return jsonify({"success": False, "message": "Invalid or expired token."}), 401
        
        if payload.get('role') != 'Admin':
            return jsonify({"success": False, "message": "Access restricted: Administrator privilege required."}), 403
            
        request.current_user = payload
        return f(*args, **kwargs)
    return decorated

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
@app.route('/api/health')
def health_check():
    return jsonify({
        "status": "online",
        "service": "Central Real-Time Disaster Intelligence Command Server",
        "version": "2.0.0",
        "timestamp": datetime.datetime.utcnow().isoformat(),
        "stats": {
            "incidents": len(incident_records),
            "shelters": len(shelter_infrastructure),
            "volunteers": len(registered_volunteers),
            "sos_active": len(sos_distress_signals),
            "registered_users": len(registered_users_db)
        }
    })

# --- AUTH ENDPOINTS ---
@app.route('/api/auth/register', methods=['POST'])
def handle_auth_registration():
    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '').strip()
    name = data.get('name', 'Citizen User').strip()
    role = data.get('role', 'Citizen').strip()

    if not email or not password:
        return jsonify({"success": False, "message": "Email and password are required."}), 400
    if len(password) < 4:
        return jsonify({"success": False, "message": "Password must be at least 4 characters long."}), 400

    if email in registered_users_db:
        return jsonify({"success": False, "message": "An account with this email already exists."}), 409

    if role == 'Admin' and not email.startswith('admin'):
        role = 'Citizen'

    user_record = {
        "email": email,
        "password_hash": generate_password_hash(password),
        "name": name,
        "role": role,
        "created_at": datetime.datetime.utcnow().isoformat()
    }
    registered_users_db[email] = user_record
    save_db()

    token = generate_jwt(user_record)
    return jsonify({
        "success": True,
        "message": "Account registered and secured successfully.",
        "token": token,
        "user": {"email": email, "name": name, "role": role},
        "role": role,
        "name": name
    }), 201

@app.route('/api/auth/login', methods=['POST'])
def handle_auth_login():
    client_ip = request.remote_addr or 'unknown'
    if not check_rate_limit(client_ip):
        return jsonify({"success": False, "message": "Too many failed attempts. Please wait 5 minutes."}), 429

    data = request.get_json() or {}
    email = data.get('email', '').strip().lower()
    password = data.get('password', '').strip()

    if not email or not password:
        return jsonify({"success": False, "message": "Please provide username/email and password."}), 400

    user = registered_users_db.get(email)
    
    if user and "password_hash" in user:
        if check_password_hash(user["password_hash"], password):
            token = generate_jwt(user)
            return jsonify({
                "success": True,
                "token": token,
                "role": user.get("role", "Citizen"),
                "name": user.get("name", email.split('@')[0]),
                "user": {"email": email, "name": user.get("name"), "role": user.get("role")}
            })

    if user and "password" in user and user["password"] == password:
        user["password_hash"] = generate_password_hash(password)
        del user["password"]
        save_db()
        token = generate_jwt(user)
        return jsonify({
            "success": True,
            "token": token,
            "role": user.get("role", "Citizen"),
            "name": user.get("name", email.split('@')[0]),
            "user": {"email": email, "name": user.get("name"), "role": user.get("role")}
        })

    if (email in ['admin123', 'admin123@gmail.com']) and password == '1234':
        admin_rec = {
            "email": email,
            "password_hash": generate_password_hash(password),
            "name": "System Administrator",
            "role": "Admin",
            "created_at": datetime.datetime.utcnow().isoformat()
        }
        registered_users_db[email] = admin_rec
        save_db()
        token = generate_jwt(admin_rec)
        return jsonify({
            "success": True,
            "token": token,
            "role": "Admin",
            "name": "System Administrator",
            "user": {"email": email, "name": "System Administrator", "role": "Admin"}
        })

    return jsonify({"success": False, "message": "Invalid authentication credentials."}), 401

@app.route('/api/auth/me', methods=['GET'])
@require_auth
def handle_get_current_user():
    return jsonify({
        "success": True,
        "user": request.current_user
    })

# --- INCIDENTS (DISASTER ZONES) REST API ---
@app.route('/api/incidents', methods=['GET'])
def get_incidents():
    return jsonify(incident_records)

@app.route('/api/incidents', methods=['POST'])
def create_incident():
    global incident_records
    data = request.get_json() or {}
    
    if 'coordinates' not in data or not isinstance(data['coordinates'], (list, tuple)) or len(data['coordinates']) < 2:
        return jsonify({"success": False, "message": "Valid coordinates [lat, lon] are required."}), 400

    incident_id = data.get('id') or f"h_{int(time.time() * 1000)}"
    new_incident = {
        "id": str(incident_id),
        "type": data.get('type', 'Flood Inundation'),
        "coordinates": [float(data['coordinates'][0]), float(data['coordinates'][1])],
        "locationName": data.get('locationName', 'Disaster Sector'),
        "description": data.get('description', ''),
        "severity": data.get('severity', 'Critical'),
        "created_at": data.get('created_at', datetime.datetime.utcnow().isoformat())
    }

    incident_records = [x for x in incident_records if str(x.get('id')) != str(new_incident['id'])]
    incident_records.insert(0, new_incident)
    save_db()

    socketio.emit('global-incident-added', new_incident)
    return jsonify({"success": True, "incident": new_incident}), 201

@app.route('/api/incidents/<incident_id>', methods=['PUT'])
def update_incident(incident_id):
    global incident_records
    data = request.get_json() or {}
    
    target_idx = None
    for idx, inc in enumerate(incident_records):
        if str(inc.get('id')) == str(incident_id):
            target_idx = idx
            break
            
    if target_idx is None:
        return jsonify({"success": False, "message": "Incident not found"}), 404

    updated = {**incident_records[target_idx], **data, "id": str(incident_id)}
    if 'coordinates' in data:
        updated['coordinates'] = [float(data['coordinates'][0]), float(data['coordinates'][1])]
    
    incident_records[target_idx] = updated
    save_db()

    socketio.emit('global-incident-updated', updated)
    return jsonify({"success": True, "incident": updated})

@app.route('/api/incidents/<incident_id>', methods=['DELETE'])
def delete_incident(incident_id):
    global incident_records
    incident_records = [x for x in incident_records if str(x.get('id')) != str(incident_id)]
    save_db()
    socketio.emit('global-incident-deleted', str(incident_id))
    return jsonify({"success": True, "message": "Incident removed."})

# --- SHELTERS & HOSPITALS REST API ---
@app.route('/api/shelters', methods=['GET'])
def get_shelters():
    return jsonify(shelter_infrastructure)

@app.route('/api/shelters', methods=['POST'])
def create_shelter():
    global shelter_infrastructure
    data = request.get_json() or {}

    if 'coordinates' not in data or not isinstance(data['coordinates'], (list, tuple)) or len(data['coordinates']) < 2:
        return jsonify({"success": False, "message": "Coordinates required."}), 400

    shelter_id = data.get('id') or f"s_{int(time.time() * 1000)}"
    new_shelter = {
        "id": str(shelter_id),
        "name": data.get('name', 'Safe Refuge Station'),
        "coordinates": [float(data['coordinates'][0]), float(data['coordinates'][1])],
        "beds": int(data.get('beds', 50)),
        "type": data.get('type', 'shelter'),
        "status": data.get('status', 'OPTIMAL RESIDENTIAL SPACE'),
        "distance": str(data.get('distance', '0.00'))
    }

    shelter_infrastructure = [x for x in shelter_infrastructure if str(x.get('id')) != str(new_shelter['id'])]
    shelter_infrastructure.insert(0, new_shelter)
    save_db()

    socketio.emit('global-shelter-added', new_shelter)
    return jsonify({"success": True, "shelter": new_shelter}), 201

@app.route('/api/shelters/<shelter_id>', methods=['DELETE'])
def delete_shelter(shelter_id):
    global shelter_infrastructure
    shelter_infrastructure = [x for x in shelter_infrastructure if str(x.get('id')) != str(shelter_id)]
    save_db()
    socketio.emit('global-shelter-deleted', str(shelter_id))
    return jsonify({"success": True, "message": "Shelter removed."})

# --- VOLUNTEERS REST API ---
@app.route('/api/volunteers', methods=['GET'])
def get_volunteers():
    return jsonify(registered_volunteers)

@app.route('/api/volunteers', methods=['POST'])
def create_volunteer():
    global registered_volunteers
    data = request.get_json() or {}

    vol_id = data.get('id') or f"v_{int(time.time() * 1000)}"
    coords = data.get('coordinates', [12.8701, 74.8425])
    new_vol = {
        "id": str(vol_id),
        "name": data.get('name', 'Volunteer'),
        "phone": data.get('phone', ''),
        "channel": data.get('channel', 'GENERAL-AID'),
        "region": data.get('region', 'Local Field Sector'),
        "coordinates": [float(coords[0]), float(coords[1])] if isinstance(coords, (list, tuple)) and len(coords) >= 2 else [12.8701, 74.8425],
        "distance": str(data.get('distance', '0.00'))
    }

    registered_volunteers = [x for x in registered_volunteers if str(x.get('id')) != str(new_vol['id'])]
    registered_volunteers.append(new_vol)
    save_db()

    socketio.emit('global-volunteer-added', new_vol)
    return jsonify({"success": True, "volunteer": new_vol}), 201

@app.route('/api/volunteers/<vol_id>', methods=['DELETE'])
def delete_volunteer(vol_id):
    global registered_volunteers
    registered_volunteers = [x for x in registered_volunteers if str(x.get('id')) != str(vol_id)]
    save_db()
    socketio.emit('global-volunteer-deleted', str(vol_id))
    return jsonify({"success": True, "message": "Volunteer removed."})

# --- SOS DISTRESS SIGNALS REST API ---
@app.route('/api/sos', methods=['GET'])
def get_sos_signals():
    return jsonify(sos_distress_signals)

@app.route('/api/sos', methods=['POST'])
def trigger_sos_api():
    global sos_distress_signals
    data = request.get_json() or {}
    coords = data.get('coordinates', [12.8701, 74.8425])
    
    sos_entry = {
        "id": f"sos_{int(time.time() * 1000)}",
        "coordinates": [float(coords[0]), float(coords[1])],
        "status": "Active Support Required",
        "timestamp": datetime.datetime.utcnow().isoformat()
    }
    sos_distress_signals.insert(0, sos_entry)
    save_db()

    socketio.emit('global-sos-added', sos_entry)
    return jsonify({"success": True, "sos": sos_entry}), 201

@app.route('/api/sos/<sos_id>', methods=['DELETE'])
def delete_sos(sos_id):
    global sos_distress_signals
    sos_distress_signals = [x for x in sos_distress_signals if str(x.get('id')) != str(sos_id)]
    save_db()
    socketio.emit('global-sos-deleted', str(sos_id))
    return jsonify({"success": True, "message": "SOS resolved."})

# --- CLIMATE AI RISK INFERENCE ---
@app.route('/api/analyze-climate', methods=['POST'])
def handle_climate_analytics():
    req_data = request.get_json() or {}
    try:
        rain = float(req_data.get('rain', 0.0))
        wind = float(req_data.get('wind', 0.0))
        humidity = float(req_data.get('humidity', 0.0))
    except (TypeError, ValueError):
        rain, wind, humidity = 0.0, 0.0, 0.0
    return jsonify(execute_ai_risk_inference(rain, wind, humidity))

# ==========================================
# 📡 SOCKET.IO REAL-TIME DISPATCH ENGINE
# ==========================================
@socketio.on('connect')
def handle_node_handshake():
    emit('initial-incidents', incident_records)
    emit('initial-sos', sos_distress_signals)
    emit('initial-shelters', shelter_infrastructure)
    emit('initial-volunteers', registered_volunteers)

@socketio.on('submit-new-hazard')
def handle_incident_submission(data):
    global incident_records
    if not isinstance(data, dict):
        return
    incident_records = [x for x in incident_records if str(x.get('id')) != str(data.get('id'))]
    incident_records.insert(0, data)
    save_db()
    emit('global-incident-added', data, broadcast=True)

@socketio.on('delete-hazard')
def handle_delete_hazard(hazard_id):
    global incident_records
    incident_records = [x for x in incident_records if str(x.get('id')) != str(hazard_id)]
    save_db()
    emit('global-incident-deleted', str(hazard_id), broadcast=True)

@socketio.on('submit-new-shelter')
def handle_shelter_submission(data):
    global shelter_infrastructure
    if not isinstance(data, dict):
        return
    shelter_infrastructure = [x for x in shelter_infrastructure if str(x.get('id')) != str(data.get('id'))]
    shelter_infrastructure.insert(0, data)
    save_db()
    emit('global-shelter-added', data, broadcast=True)

@socketio.on('delete-shelter')
def handle_delete_shelter(shelter_id):
    global shelter_infrastructure
    shelter_infrastructure = [x for x in shelter_infrastructure if str(x.get('id')) != str(shelter_id)]
    save_db()
    emit('global-shelter-deleted', str(shelter_id), broadcast=True)

@socketio.on('submit-new-volunteer')
def handle_volunteer_submission(data):
    global registered_volunteers
    if not isinstance(data, dict):
        return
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

@socketio.on('trigger-live-sos')
def handle_sos_broadcast(coords):
    global sos_distress_signals
    if not isinstance(coords, (list, tuple)) or len(coords) < 2:
        coords = [12.8701, 74.8425]
    sos_entry = {
        "id": f"sos_{int(time.time() * 1000)}",
        "coordinates": [float(coords[0]), float(coords[1])],
        "status": "Active Support Required",
        "timestamp": datetime.datetime.utcnow().isoformat()
    }
    sos_distress_signals.insert(0, sos_entry)
    save_db()
    emit('global-sos-added', sos_entry, broadcast=True)

if __name__ == '__main__':
    port = int(os.environ.get("PORT", 5000))
    print(f"🚀 Disaster Intelligence Python Server running on port {port}")
    socketio.run(app, host='0.0.0.0', port=port, allow_unsafe_werkzeug=True)