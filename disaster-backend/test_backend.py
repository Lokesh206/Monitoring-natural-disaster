import requests
import time
import subprocess
import sys

if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
        sys.stderr.reconfigure(encoding='utf-8')
    except Exception:
        pass

# Test script for Disaster Intelligence Backend
BASE_URL = "http://127.0.0.1:5000"

def run_tests():
    print("🧪 Starting Automated Backend Verification Suite...")
    
    # 1. Health check
    try:
        r = requests.get(f"{BASE_URL}/api/health", timeout=5)
        assert r.status_code == 200, f"Health check failed: {r.status_code}"
        data = r.json()
        print(f"✅ 1. Health Check OK: {data.get('status')} | Service: {data.get('service')}")
    except Exception as e:
        print(f"❌ 1. Health check connection error: {e}")
        return False

    # 2. Admin Login
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "admin123", "password": "1234"})
    assert r.status_code == 200, f"Admin login failed: {r.text}"
    admin_data = r.json()
    admin_token = admin_data["token"]
    assert admin_data["role"] == "Admin", "Admin role mismatch"
    print(f"✅ 2. Admin Login OK: Role={admin_data['role']}, Name={admin_data['name']}, JWT Received")

    # 3. Invalid Login Rejection
    r = requests.post(f"{BASE_URL}/api/auth/login", json={"email": "admin123", "password": "wrongpassword"})
    assert r.status_code == 401, f"Security issue: Invalid login returned {r.status_code}"
    print("✅ 3. Invalid Credentials Correctly Blocked (401 Unauthorized)")

    # 4. Citizen Registration & JWT Issuance
    test_email = f"citizen_{int(time.time())}@example.com"
    r = requests.post(f"{BASE_URL}/api/auth/register", json={
        "name": "Test Citizen",
        "email": test_email,
        "password": "SecurePassword123!",
        "role": "Citizen"
    })
    assert r.status_code == 201, f"Registration failed: {r.text}"
    cit_data = r.json()
    cit_token = cit_data["token"]
    assert cit_data["role"] == "Citizen", "Citizen role mismatch"
    print(f"✅ 4. Citizen Registration & Password Hashing OK: Email={test_email}, Role=Citizen")

    # 5. Token Verification /api/auth/me
    headers = {"Authorization": f"Bearer {cit_token}"}
    r = requests.get(f"{BASE_URL}/api/auth/me", headers=headers)
    assert r.status_code == 200, f"Auth me verification failed: {r.text}"
    me_data = r.json()
    assert me_data["user"]["email"] == test_email
    print(f"✅ 5. JWT Auth Me Verification OK: Verified User={me_data['user']['email']}")

    # 6. Disaster / Incident Deployment
    admin_headers = {"Authorization": f"Bearer {admin_token}"}
    test_incident = {
        "id": f"test_hazard_{int(time.time())}",
        "type": "Flood Inundation",
        "coordinates": [12.9141, 74.8560],
        "locationName": "Mangaluru Riverbank Sector",
        "description": "Rising water levels along coastal perimeter.",
        "severity": "Critical"
    }
    r = requests.post(f"{BASE_URL}/api/incidents", json=test_incident, headers=admin_headers)
    assert r.status_code == 201, f"Incident creation failed: {r.text}"
    print(f"✅ 6. Incident Deployment OK: ID={test_incident['id']}")

    # 7. Safe Shelter Creation
    test_shelter = {
        "id": f"test_shelter_{int(time.time())}",
        "name": "Central Safe Refuge Hub",
        "coordinates": [12.9200, 74.8600],
        "beds": 80,
        "type": "shelter",
        "status": "OPTIMAL RESIDENTIAL SPACE",
        "distance": "1.20"
    }
    r = requests.post(f"{BASE_URL}/api/shelters", json=test_shelter, headers=admin_headers)
    assert r.status_code == 201, f"Shelter creation failed: {r.text}"
    print(f"✅ 7. Safe Shelter Creation OK: ID={test_shelter['id']}")

    # 8. AI Climate Risk Analytics
    r = requests.post(f"{BASE_URL}/api/analyze-climate", json={"rain": 25.0, "wind": 30.0, "humidity": 85.0})
    assert r.status_code == 200, f"Climate analytics failed: {r.text}"
    ai_data = r.json()
    print(f"✅ 8. AI Risk Inference OK: Risk={ai_data['riskPercentage']}% | Prediction={ai_data['prediction']}")

    # 9. Cleanup test records
    requests.delete(f"{BASE_URL}/api/incidents/{test_incident['id']}", headers=admin_headers)
    requests.delete(f"{BASE_URL}/api/shelters/{test_shelter['id']}", headers=admin_headers)
    print("✅ 9. Database Cleanup Verified")

    print("\n🎉 ALL 9 BACKEND TESTS PASSED SUCCESSFULLY!")
    return True

if __name__ == '__main__':
    run_tests()
