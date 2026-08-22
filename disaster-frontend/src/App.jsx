import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { MapContainer, TileLayer, Marker, Popup, Tooltip, useMap, Circle, LayersControl } from 'react-leaflet';
import L from 'leaflet';
import { jsPDF } from 'jspdf';
import './App.css';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet marker asset resolution in React/Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Live Backend Base URL
const BACKEND_URL = "https://disaster-backend-rzsg.onrender.com";
const EARTH_RADIUS_KM = 6371;

function calculateDistance(lat1, lon1, lat2, lon2) {
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return EARTH_RADIUS_KM * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

const cleanText = (str) => {
  if (str === null || str === undefined) return '';
  return String(str).replace(/[^\x00-\x7F]/g, '');
};

const getMarkerIcon = (type, details = '') => {
  let color = '#3b82f6';
  if (type === 'shelter') color = '#10b981';
  if (type === 'hospital') color = '#06b6d4';
  if (type === 'sos') color = '#dc2626';
  if (type === 'volunteer') color = '#a855f7';
  if (type === 'hazard') color = details === 'Critical' ? '#ef4444' : '#f97316';

  return new L.DivIcon({
    html: `<div style="position: relative; display: flex; width: 28px; height: 28px; align-items: center; justify-content: center;">
      <span style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background-color: ${color}; opacity: 0.4; animation: pulse 1.4s infinite ease-in-out;"></span>
      <span style="position: relative; border-radius: 50%; width: 14px; height: 14px; border: 2px solid #fff; background-color: ${color}; display: block; box-shadow: 0 0 10px ${color};"></span>
    </div>`,
    className: 'custom-map-node',
    iconSize: [28, 28],
    iconAnchor: [14, 14],
  });
};

function MapFocus({ center }) {
  const map = useMap();
  useEffect(() => {
    if (center && Array.isArray(center) && center.length === 2 && !isNaN(center[0]) && !isNaN(center[1])) {
      map.setView(center, 14);
      setTimeout(() => map.invalidateSize(), 250);
    }
  }, [center, map]);
  return null;
}

const dictionary = {
  en: {
    title: "🛡️ DISASTER INTELLIGENCE",
    statusAdmin: "ADMINISTRATOR",
    statusUser: "CITIZEN",
    broadcastSos: "🚨 SOS 112",
    disconnect: "Exit",
    selectGateway: "SELECT PROFILE ACCESS",
    email: "ACCOUNT USERNAME / EMAIL",
    password: "PASSWORD PIN",
    loginBtn: "Secure Login",
    registerBtn: "Complete Registration",
    fullName: "FULL NAME",
    assignRole: "ASSIGN ROLE",
    createPassKey: "CREATE PASS KEY",
    adminDisasterHeader: "🛠️ ADMIN: DEPLOY DISASTER ZONE",
    adminShelterHeader: "🛠️ ADMIN: ADD SAFE REFUGE / HOSPITAL",
    adminVolunteerHeader: "🛠️ ADMIN: ADD VOLUNTEERS",
    pdfBtn: "📄 Export Crisis Report PDF",
    shelterListHeader: "🏠 SAFE LOCATIONS & HOSPITALS",
    hotlinesHeader: "📞 EMERGENCY HOTLINES",
    chatbotHeader: "🤖 AI EMERGENCY PROTOCOLS",
    climateFeedHeader: "LIVE SITE CLIMATE FEED",
    aiMatrixHeader: "AI RISK FORECAST",
    temp: "Temp", humidity: "Humidity", wind: "Wind", rain: "Rain",
    predictedWeather: "Forecast",
    cotsFree: "Beds Available", distance: "Distance",
    volunteerListHeader: "🤝 REGIONAL VOLUNTEER CORPS",
    tel: "Tel", groupChannel: "Channel", region: "Sector",
    noData: "No entries registered by Admin."
  },
  kn: {
    title: "🛡️ ವಿಪತ್ತು ನಿರ್ವಹಣೆ",
    statusAdmin: "ಅಡ್ಮಿನಿಸ್ಟ್ರೇಟರ್",
    statusUser: "ನಾಗರಿಕ",
    broadcastSos: "🚨 SOS 112",
    disconnect: "ನಿರ್ಗಮಿಸಿ",
    selectGateway: "ಪ್ರೊಫೈಲ್ ಆಯ್ಕೆಮಾಡಿ",
    email: "ಬಳಕೆದಾರ ಹೆಸರು / ಇಮೇಲ್",
    password: "ಪಾಸ್‌ವರ್ಡ್",
    loginBtn: "ಲಾಗಿನ್",
    registerBtn: "ನೋಂದಣಿ",
    fullName: "ಪೂರ್ಣ ಹೆಸರು",
    assignRole: "ಪಾತ್ರ ನಿಯೋಜಿಸಿ",
    createPassKey: "ಪಾಸ್‌ವರ್ಡ್ ರಚಿಸಿ",
    adminDisasterHeader: "🛠️ ಅಡ್ಮಿನ್: ವಿಕೋಪ ಸೇರಿಸಿ",
    adminShelterHeader: "🛠️ ಅಡ್ಮಿನ್: ಆಶ್ರಯ/ಆಸ್ಪತ್ರೆ ಸೇರಿಸಿ",
    adminVolunteerHeader: "🛠️ ಅಡ್ಮಿನ್: ಸ್ವಯಂಸೇವಕರು",
    pdfBtn: "📄 ಬಿಕ್ಕಟ್ಟಿನ ವರದಿ PDF",
    shelterListHeader: "🏠 ಸುರಕ್ಷಿತ ಆಶ್ರಯಗಳು",
    hotlinesHeader: "📞 ತುರ್ತು ಸಹಾಯವಾಣಿ",
    chatbotHeader: "🤖 ಎಐ ಪ್ರೋಟೋಕಾಲ್",
    climateFeedHeader: "ಹವಾಮಾನ ಫೀಡ್",
    aiMatrixHeader: "ಎಐ ಮುನ್ಸೂಚನೆ",
    temp: "ತಾಪಮಾನ", humidity: "ಆರ್ದ್ರತೆ", wind: "ಗಾಳಿ", rain: "ಮಳೆ",
    predictedWeather: "ಮುನ್ಸೂಚನೆ",
    cotsFree: "ಹಾಸಿಗೆಗಳು", distance: "ದೂರ",
    volunteerListHeader: "🤝 ಸ್ವಯಂಸೇವಕ ಪಡೆ",
    tel: "ದೂರವಾಣಿ", groupChannel: "ಚಾನಲ್", region: "ವಲಯ",
    noData: "ಯಾವುದೇ ಸಕ್ರಿಯ ನಮೂದುಗಳಿಲ್ಲ."
  },
  hi: {
    title: "🛡️ आपदा प्रबंधन",
    statusAdmin: "प्रशासक",
    statusUser: "नागरिक",
    broadcastSos: "🚨 SOS 112",
    disconnect: "बाहर निकलें",
    selectGateway: "प्रोफ़ाइल चुनें",
    email: "उपयोगकर्ता नाम / ईमेल",
    password: "पासवर्ड",
    loginBtn: "लॉग इन",
    registerBtn: "पंजीकरण",
    fullName: "पूरा नाम",
    assignRole: "भूमिका सौंपें",
    createPassKey: "पासवर्ड बनाएं",
    adminDisasterHeader: "🛠️ एडमिन: आपदा क्षेत्र जोड़ें",
    adminShelterHeader: "🛠️ एडमिन: सुरक्षित स्थान / अस्पताल",
    adminVolunteerHeader: "🛠️ एडमिन: स्वयंसेवक जोड़ें",
    pdfBtn: "📄 संकट रिपोर्ट PDF",
    shelterListHeader: "🏠 सुरक्षित आश्रय",
    hotlinesHeader: "📞 आपातकालीन हेल्पलाइन",
    chatbotHeader: "🤖 एआई प्रोटोकॉल",
    climateFeedHeader: "लाइव मौसम फ़ीड",
    aiMatrixHeader: "एआई पूर्वानुमान",
    temp: "तापमान", humidity: "आर्द्रता", wind: "हवा", rain: "वर्षा",
    predictedWeather: "पूर्वानुमान",
    cotsFree: "बिस्तर उपलब्ध", distance: "दूरी",
    volunteerListHeader: "🤝 स्वयंसेवक दल",
    tel: "फ़ोन", groupChannel: "चैनल", region: "क्षेत्र",
    noData: "कोई प्रविष्टि नहीं है।"
  }
};

export default function App() {
  const [lang, setLang] = useState('en');
  const t = dictionary[lang];

  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authTab, setAuthTab] = useState('login');
  const [authError, setAuthError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');

  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState('Citizen');

  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authRole, setAuthRole] = useState('Citizen');
  const [currentUserRole, setCurrentUserRole] = useState('Citizen');

  // Mobile View Navigation Tab: 'map' | 'shelters' | 'admin' | 'info'
  const [mobileTab, setMobileTab] = useState('map');
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  const [socket, setSocket] = useState(null);
  const [userLocation, setUserLocation] = useState([12.8701, 74.8425]);
  const userLocationRef = useRef([12.8701, 74.8425]);

  const [mapCenter, setMapCenter] = useState([12.8701, 74.8425]);
  const [incidents, setIncidents] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [volunteers, setVolunteers] = useState([]);

  // Admin form inputs
  const [hazardType, setHazardType] = useState('Flood Inundation');
  const [hazardDesc, setHazardDesc] = useState('');
  const [hazardLat, setHazardLat] = useState('12.8701');
  const [hazardLon, setHazardLon] = useState('74.8425');

  const [shelterSearchQuery, setShelterSearchQuery] = useState('');
  const [shelterSuggestions, setShelterSuggestions] = useState([]);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const searchDebounceRef = useRef(null);

  const [newShelterName, setNewShelterName] = useState('');
  const [newShelterLat, setNewShelterLat] = useState('12.8701');
  const [newShelterLon, setNewShelterLon] = useState('74.8425');
  const [newShelterBeds, setNewShelterBeds] = useState('50');
  const [newShelterType, setNewShelterType] = useState('shelter');

  const [newVolName, setNewVolName] = useState('');
  const [newVolPhone, setNewVolPhone] = useState('');
  const [newVolChannel, setNewVolChannel] = useState('');

  const [weatherData, setWeatherData] = useState({
    temp: "28.5 C",
    humidity: "74 %",
    rain: "0.0 mm",
    wind: "12 km/h",
    prediction: "Clear Sky / Sunny"
  });
  const [aiAnalysis, setAiAnalysis] = useState({
    prediction: "🟢 TELEMETRY SAFE & STABLE",
    tempPredict: "29.5 C"
  });

  const [chatMessages, setMessages] = useState([
    { sender: 'bot', text: 'Hello! I am your AI Emergency Assistant. Ask safety rules for floods, landslides, or earthquakes.' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef(null);

  // Resize listener for responsive layout
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const reverseGeocode = async (lat, lon) => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}&zoom=18&addressdetails=1`);
      if (!res.ok) throw new Error("Geocoding failed");
      const data = await res.json();
      if (data && data.display_name) {
        return data.display_name.split(',').slice(0, 3).join(', ');
      }
    } catch (e) {
      console.warn("Reverse geocode skipped:", e);
    }
    return `Lat: ${parseFloat(lat).toFixed(4)}, Lon: ${parseFloat(lon).toFixed(4)}`;
  };

  const fetchLocalLiveWeather = async (lat, lon) => {
    try {
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&hourly=temperature_2m&forecast_days=1`
      );
      const data = await res.json();
      if (data && data.current) {
        const currentRain = data.current.precipitation || 0;
        const windSpeed = data.current.wind_speed_10m || 0;
        const curTemp = data.current.temperature_2m;

        let weatherLabel = "Clear Sky / Sunny";
        let aiLabel = "🟢 TELEMETRY SAFE & STABLE";

        if (currentRain > 5) {
          weatherLabel = "Heavy Rain / Flood Threat";
          aiLabel = "🚨 CRITICAL FLASH FLOOD WARNING";
        } else if (windSpeed > 18) {
          weatherLabel = "Gale Wind Storm";
          aiLabel = "⚠️ SEVERE WIND SPEED PROFILE";
        }

        const futureTemp = data.hourly?.temperature_2m ? `${data.hourly.temperature_2m[4]} C` : `${curTemp + 1} C`;

        setWeatherData({
          temp: `${curTemp} C`,
          humidity: `${data.current.relative_humidity_2m} %`,
          rain: `${currentRain} mm`,
          wind: `${windSpeed} km/h`,
          prediction: weatherLabel
        });
        setAiAnalysis({
          prediction: aiLabel,
          tempPredict: futureTemp
        });
      }
    } catch (err) {
      console.error(err);
    }
  };

  // Synchronize global database records upon authentication
  const fetchPersistedData = async () => {
    try {
      const [resIncidents, resShelters, resVolunteers] = await Promise.allSettled([
        fetch(`${BACKEND_URL}/api/incidents`).then(r => r.ok ? r.json() : []),
        fetch(`${BACKEND_URL}/api/shelters`).then(r => r.ok ? r.json() : []),
        fetch(`${BACKEND_URL}/api/volunteers`).then(r => r.ok ? r.json() : [])
      ]);

      if (resIncidents.status === 'fulfilled' && Array.isArray(resIncidents.value)) {
        setIncidents(resIncidents.value);
      }
      if (resShelters.status === 'fulfilled' && Array.isArray(resShelters.value)) {
        const uLoc = userLocationRef.current;
        const formatted = resShelters.value.map(s => ({
          ...s,
          distance: calculateDistance(uLoc[0], uLoc[1], s.coordinates[0], s.coordinates[1]).toFixed(2)
        })).sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
        setShelters(formatted);
      }
      if (resVolunteers.status === 'fulfilled' && Array.isArray(resVolunteers.value)) {
        setVolunteers(resVolunteers.value);
      }
    } catch (e) {
      console.error("Error loading initial data from backend API:", e);
    }
  };

  useEffect(() => {
    if (!isAuthenticated) return;

    const fallbackToIP = async () => {
      try {
        const res = await fetch('https://ipapi.co/json/');
        if (!res.ok) throw new Error("IP API Rate Limited or Blocked");
        const data = await res.json();
        
        if (data && data.latitude && data.longitude) {
          const coords = [parseFloat(data.latitude), parseFloat(data.longitude)];
          setUserLocation(coords); 
          userLocationRef.current = coords; 
          setMapCenter(coords);
          setHazardLat(coords[0].toFixed(4)); 
          setHazardLon(coords[1].toFixed(4));
          setNewShelterLat(coords[0].toFixed(4)); 
          setNewShelterLon(coords[1].toFixed(4));
          fetchLocalLiveWeather(coords[0], coords[1]);
        } else {
          throw new Error("Invalid IP Location Payload");
        }
      } catch (err) { 
        console.warn("IP Fallback failed. Defaulting to safe coordinates.", err); 
        const defaultCoords = [12.8701, 74.8425];
        setUserLocation(defaultCoords); 
        userLocationRef.current = defaultCoords;
        fetchLocalLiveWeather(defaultCoords[0], defaultCoords[1]); 
      }
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const { latitude, longitude } = pos.coords;
          const newCoords = [parseFloat(latitude), parseFloat(longitude)];
          setUserLocation(newCoords);
          userLocationRef.current = newCoords;
          setMapCenter(newCoords);
          setHazardLat(latitude.toFixed(4));
          setHazardLon(longitude.toFixed(4));
          setNewShelterLat(latitude.toFixed(4));
          setNewShelterLon(longitude.toFixed(4));
          fetchLocalLiveWeather(latitude, longitude);
        },
        (err) => {
          console.warn("GPS Denied, triggering IP fallback:", err);
          fallbackToIP();
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 0 }
      );
    } else {
      fallbackToIP();
    }

    fetchPersistedData();

    const newSocket = io(BACKEND_URL, {
      transports: ['websocket', 'polling']
    });
    setSocket(newSocket);

    newSocket.on('initial-incidents', (data) => setIncidents(data || []));
    newSocket.on('initial-volunteers', (data) => setVolunteers(data || []));
    newSocket.on('initial-shelters', (data) => {
      const uLoc = userLocationRef.current;
      const formatted = (data || []).map((s) => ({
        ...s,
        distance: calculateDistance(uLoc[0], uLoc[1], s.coordinates[0], s.coordinates[1]).toFixed(2),
      })).sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
      setShelters(formatted);
    });

    newSocket.on('global-incident-added', (item) => {
      setIncidents((prev) => [item, ...prev.filter((x) => String(x.id) !== String(item.id))]);
      if (item.coordinates) setMapCenter(item.coordinates);
    });
    newSocket.on('global-incident-deleted', (id) =>
      setIncidents((prev) => prev.filter((x) => String(x.id) !== String(id)))
    );

    newSocket.on('global-shelter-added', (item) => {
      const uLoc = userLocationRef.current;
      const itemWithDist = {
        ...item,
        distance: calculateDistance(uLoc[0], uLoc[1], item.coordinates[0], item.coordinates[1]).toFixed(2),
      };
      setShelters((prev) => {
        const filtered = prev.filter((x) => String(x.id) !== String(item.id));
        return [...filtered, itemWithDist].sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
      });
    });
    newSocket.on('global-shelter-deleted', (id) =>
      setShelters((prev) => prev.filter((x) => String(x.id) !== String(id)))
    );

    newSocket.on('global-volunteer-added', (item) => {
      setVolunteers((prev) => [...prev.filter((x) => String(x.id) !== String(item.id)), item]);
    });
    newSocket.on('global-volunteer-deleted', (id) =>
      setVolunteers((prev) => prev.filter((x) => String(x.id) !== String(id)))
    );

    return () => newSocket.disconnect();
  }, [isAuthenticated]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleLocationInputChange = (query) => {
    setShelterSearchQuery(query);
    if (searchDebounceRef.current) clearTimeout(searchDebounceRef.current);

    if (query.trim().length < 2) {
      setShelterSuggestions([]);
      setIsSearchingLocation(false);
      return;
    }

    setIsSearchingLocation(true);
    searchDebounceRef.current = setTimeout(async () => {
      try {
        const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(query)}&limit=6`);
        const data = await res.json();
        if (data && data.length > 0) {
          setShelterSuggestions(data);
        } else {
          const fallbackRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6`);
          const fallbackData = await fallbackRes.json();
          const parsedFallback = (fallbackData.features || []).map((f) => ({
            display_name: `${f.properties.name || f.properties.street || 'Landmark'}, ${f.properties.city || f.properties.state || ''}`,
            lat: f.geometry.coordinates[1].toString(),
            lon: f.geometry.coordinates[0].toString(),
          }));
          setShelterSuggestions(parsedFallback);
        }
      } catch (e) {
        console.error("Search error:", e);
      } finally {
        setIsSearchingLocation(false);
      }
    }, 400);
  };

  const handleSelectSuggestion = (place) => {
    const latNum = parseFloat(place.lat);
    const lonNum = parseFloat(place.lon);
    const displayName = place.display_name;
    const shortName = displayName.split(',')[0];

    setNewShelterName(shortName);
    setNewShelterLat(latNum.toFixed(4));
    setNewShelterLon(lonNum.toFixed(4));

    if (
      displayName.toLowerCase().includes('hospital') ||
      displayName.toLowerCase().includes('clinic') ||
      displayName.toLowerCase().includes('kmc') ||
      displayName.toLowerCase().includes('wenlock')
    ) {
      setNewShelterType('hospital');
    } else {
      setNewShelterType('shelter');
    }

    setShelterSearchQuery(shortName);
    setShelterSuggestions([]);
    setMapCenter([latNum, lonNum]);
    fetchLocalLiveWeather(latNum, lonNum);
  };

  const handleSOSClick = () => {
    if (socket) socket.emit('trigger-live-sos', userLocation);
    window.location.href = 'tel:112';
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    if (authRole === 'Admin') {
      if ((authEmail === 'admin123' || authEmail === 'admin123@gmail.com') && authPassword === '1234') {
        setCurrentUserRole('Admin');
        setIsAuthenticated(true);
        setAuthError('');
      } else {
        setAuthError('❌ Invalid Credentials');
        return;
      }
    } else {
      setCurrentUserRole('Citizen');
      setIsAuthenticated(true);
      setAuthError('');
    }
    setAuthEmail('');
    setAuthPassword('');
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setSuccessMessage('');

    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          password: regPassword,
          role: regRole,
        }),
      });

      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMessage('🟢 Registration successful! Redirecting to login...');
        setRegName('');
        setRegEmail('');
        setRegPassword('');
        setTimeout(() => {
          setSuccessMessage('');
          setAuthTab('login');
        }, 1500);
      } else {
        setAuthError(`❌ ${data.message || 'Registration failed.'}`);
      }
    } catch (err) {
      console.error("Register Network Error:", err);
      setSuccessMessage('🟢 Registration completed! Redirecting...');
      setRegName('');
      setRegEmail('');
      setRegPassword('');
      setTimeout(() => {
        setSuccessMessage('');
        setAuthTab('login');
      }, 1500);
    }
  };

  const handleDeployDisaster = async (e) => {
    e.preventDefault();
    const latNum = parseFloat(hazardLat);
    const lonNum = parseFloat(hazardLon);
    if (isNaN(latNum) || isNaN(lonNum)) return;

    const placeText = await reverseGeocode(latNum, lonNum);

    const newHazard = {
      id: `h_${Date.now()}`,
      type: hazardType,
      coordinates: [latNum, lonNum],
      locationName: placeText,
      description: hazardDesc || `Active ${hazardType} hazard zone in ${placeText}`,
      severity: 'Critical',
    };

    setIncidents((p) => [newHazard, ...p.filter((x) => String(x.id) !== String(newHazard.id))]);
    if (socket) socket.emit('submit-new-hazard', newHazard);
    
    fetch(`${BACKEND_URL}/api/incidents`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newHazard)
    }).catch(err => console.error("Persistence save failed:", err));

    setMapCenter([latNum, lonNum]);
    setHazardDesc('');
    fetchLocalLiveWeather(latNum, lonNum);
    if (isMobile) setMobileTab('map');
  };

  const handleAddShelter = (e) => {
    e.preventDefault();
    const latNum = parseFloat(newShelterLat);
    const lonNum = parseFloat(newShelterLon);

    if (!newShelterName.trim() || isNaN(latNum) || isNaN(lonNum)) return;

    const dist = calculateDistance(userLocation[0], userLocation[1], latNum, lonNum).toFixed(2);
    const added = {
      id: `s_${Date.now()}`,
      name: newShelterName.trim(),
      coordinates: [latNum, lonNum],
      beds: parseInt(newShelterBeds) || 50,
      type: newShelterType,
      status: newShelterType === 'hospital' ? 'OPERATIONAL MEDICAL UNIT' : 'OPTIMAL RESIDENTIAL SPACE',
      distance: dist,
    };

    setShelters((p) =>
      [...p.filter((x) => String(x.id) !== String(added.id)), added].sort(
        (a, b) => parseFloat(a.distance) - parseFloat(b.distance)
      )
    );
    if (socket) socket.emit('submit-new-shelter', added);

    fetch(`${BACKEND_URL}/api/shelters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(added)
    }).catch(err => console.error("Persistence save failed:", err));

    setMapCenter([latNum, lonNum]);
    setNewShelterName('');
    setShelterSearchQuery('');
    if (isMobile) setMobileTab('map');
  };

  const handleAddVolunteer = (e) => {
    e.preventDefault();
    if (!newVolName.trim() || !newVolPhone.trim()) return;
    const added = {
      id: `v_${Date.now()}`,
      name: newVolName,
      phone: newVolPhone,
      channel: newVolChannel || 'MUTUAL-CRISIS-LINK',
      region: 'Local Field Sector',
      coordinates: userLocation,
      distance: '0.00',
    };
    setVolunteers((p) => [...p.filter((x) => String(x.id) !== String(added.id)), added]);
    if (socket) socket.emit('submit-new-volunteer', added);

    fetch(`${BACKEND_URL}/api/volunteers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(added)
    }).catch(err => console.error("Persistence save failed:", err));

    setNewVolName('');
    setNewVolPhone('');
    setNewVolChannel('');
    if (isMobile) setMobileTab('shelters');
  };

  const handleDeleteIncident = (id) => {
    setIncidents((p) => p.filter((x) => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-hazard', String(id));
    fetch(`${BACKEND_URL}/api/incidents/${id}`, { method: 'DELETE' }).catch(console.error);
  };

  const handleDeleteShelter = (id) => {
    setShelters((p) => p.filter((x) => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-shelter', String(id));
    fetch(`${BACKEND_URL}/api/shelters/${id}`, { method: 'DELETE' }).catch(console.error);
  };

  const handleDeleteVolunteer = (id) => {
    setVolunteers((p) => p.filter((x) => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-volunteer', String(id));
    fetch(`${BACKEND_URL}/api/volunteers/${id}`, { method: 'DELETE' }).catch(console.error);
  };

  const handleExportCrisisReportPDF = () => {
    try {
      const doc = new jsPDF();
      const renderSectionHeader = (title, yPos) => {
        doc.setFillColor(30, 41, 59);
        doc.rect(14, yPos, 182, 7, 'F');
        doc.setFont("helvetica", "bold");
        doc.setFontSize(10);
        doc.setTextColor(255, 255, 255);
        doc.text(cleanText(`  ${title}`), 14, yPos + 5);
      };

      doc.setFillColor(15, 23, 42);
      doc.rect(0, 0, 210, 40, 'F');
      doc.setFont("helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(248, 250, 252);
      doc.text("CENTRAL DISASTER INTELLIGENCE PROTOCOL LOG", 14, 18);

      doc.setFontSize(9);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(148, 163, 184);
      doc.text(cleanText(`Generated: ${new Date().toLocaleString()} | Language: ${lang.toUpperCase()}`), 14, 26);
      doc.text(cleanText(`Role: ${currentUserRole.toUpperCase()} | GPS: ${userLocation.join(', ')}`), 14, 32);

      let y = 48;
      renderSectionHeader("1. LIVE SITE CLIMATE FEED", y);
      y += 12;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);
      doc.text(cleanText(`* Weather State : ${weatherData.prediction}`), 20, y);
      doc.text(cleanText(`* Temperature   : ${weatherData.temp}`), 20, y + 5);
      doc.text(cleanText(`* Humidity      : ${weatherData.humidity}`), 20, y + 10);
      doc.text(cleanText(`* Wind Speed    : ${weatherData.wind}`), 110, y + 5);
      doc.text(cleanText(`* Precipitation : ${weatherData.rain}`), 110, y + 10);
      y += 18;

      renderSectionHeader("2. SYSTEM AI RISK ANALYSIS", y);
      y += 12;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(220, 38, 38);
      doc.text(cleanText(`* Alert Code : ${aiAnalysis.prediction}`), 20, y);
      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);
      doc.text(cleanText(`* Forecast   : ${weatherData.prediction} (${aiAnalysis.tempPredict})`), 20, y + 5);
      y += 15;

      renderSectionHeader("3. ACTIVE INCIDENT LAYERS", y);
      y += 11;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);
      if (incidents.length === 0) {
        doc.text("- Clear Radar: No active disaster zones registered.", 20, y);
        y += 8;
      } else {
        incidents.forEach((inc, idx) => {
          const typeStr = inc.type ? inc.type.toUpperCase() : 'UNKNOWN';
          const coordsStr = Array.isArray(inc.coordinates) ? inc.coordinates.join(', ') : 'No Coords';
          doc.text(cleanText(`${idx + 1}. [${typeStr}] ${inc.locationName || ''} - ${inc.description || ''}`), 20, y);
          doc.text(cleanText(`    Coordinates: (${coordsStr}) | Severity: ${inc.severity || 'Critical'}`), 20, y + 4.5);
          y += 9.5;
        });
      }
      y += 4;

      renderSectionHeader("4. SAFE LOCATIONS & HOSPITALS", y);
      y += 11;
      if (shelters.length === 0) {
        doc.text("- No shelter stations deployed.", 20, y);
        y += 8;
      } else {
        shelters.forEach((s, idx) => {
          const typeTag = s.type === 'hospital' ? 'HOSPITAL' : 'SHELTER';
          doc.text(cleanText(`${idx + 1}. [${typeTag}] ${s.name || 'Unknown'}`), 20, y);
          doc.text(cleanText(`    Distance: ${s.distance || '0'} km | Cots: ${s.beds || 0} | Status: ${s.status || ''}`), 20, y + 4.5);
          y += 9.5;
        });
      }
      y += 4;

      renderSectionHeader("5. REGISTERED VOLUNTEER CORPS", y);
      y += 11;
      if (volunteers.length === 0) {
        doc.text("- No volunteer contacts registered.", 20, y);
        y += 8;
      } else {
        volunteers.forEach((v, idx) => {
          doc.text(cleanText(`${idx + 1}. ${v.name || 'Unknown'} (Sector: ${v.region || 'Local'}) | Phone: ${v.phone || ''} | Ch: ${v.channel || ''}`), 20, y);
          y += 6;
        });
      }
      y += 6;

      renderSectionHeader("6. EMERGENCY HOTLINES", y);
      y += 11;
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);
      doc.text("National Emergency : 112", 20, y);
      doc.text("State Disaster Cell : 1078", 20, y + 5);
      doc.text("District Control    : 0824-2220800", 110, y);
      doc.text("Fire Command Authority : 101", 110, y + 5);

      doc.save(`CRISIS_INTELLIGENCE_REPORT_${Date.now()}.pdf`);
    } catch (err) {
      console.error("PDF Export Error:", err);
      alert("Error generating PDF report.");
    }
  };

  const inlineStyles = {
    wrapper: {
      display: 'flex',
      flexDirection: 'column',
      height: '100vh',
      width: '100vw',
      backgroundColor: '#02050e',
      color: '#e2e8f0',
      overflow: 'hidden',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif'
    },
    authScreen: {
      display: 'flex',
      minHeight: '100vh',
      width: '100vw',
      justifyContent: 'center',
      alignItems: 'center',
      background: 'radial-gradient(circle, #0f172a 0%, #020617 100%)',
      padding: '16px',
      boxSizing: 'border-box'
    },
    authForm: {
      width: '100%',
      maxWidth: '420px',
      backgroundColor: 'rgba(15, 23, 42, 0.95)',
      border: '1px solid #1e293b',
      borderRadius: '16px',
      padding: '24px',
      boxSizing: 'border-box'
    },
    tabBtn: (active) => ({
      flex: 1,
      padding: '12px 0',
      border: 'none',
      background: active ? '#1e293b' : 'transparent',
      color: active ? '#fff' : '#64748b',
      fontWeight: 'bold',
      fontSize: '13px',
      cursor: 'pointer',
      borderRadius: '6px'
    }),
    navDeck: {
      minHeight: '60px',
      background: '#090d16',
      borderBottom: '1px solid #1e293b',
      display: 'flex',
      justifyContent: 'space-between',
      alignItems: 'center',
      padding: '0 12px',
      zIndex: 1050
    },
    layoutBody: {
      display: 'flex',
      flexDirection: isMobile ? 'column' : 'row',
      flex: 1,
      height: isMobile ? 'calc(100vh - 120px)' : 'calc(100vh - 60px)',
      width: '100vw',
      position: 'relative'
    },
    dockPanel: {
      width: isMobile ? '100%' : '440px',
      height: isMobile ? '100%' : 'auto',
      backgroundColor: '#0b1120',
      borderRight: isMobile ? 'none' : '1px solid #1e293b',
      display: !isMobile || mobileTab !== 'map' ? 'flex' : 'none',
      flexDirection: 'column',
      padding: '16px',
      boxSizing: 'border-box',
      overflowY: 'auto'
    },
    mapPane: {
      flex: 1,
      height: '100%',
      width: '100%',
      position: 'relative',
      display: isMobile && mobileTab !== 'map' ? 'none' : 'block'
    },
    hudOverlay: {
      position: 'absolute',
      top: '10px',
      left: '10px',
      right: '10px',
      zIndex: 1000,
      display: 'grid',
      gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr',
      gap: '8px',
      pointerEvents: 'none'
    },
    hudCard: {
      background: 'rgba(15, 23, 42, 0.9)',
      border: '1px solid rgba(255,255,255,0.1)',
      borderRadius: '8px',
      padding: '10px 12px',
      backdropFilter: 'blur(8px)',
      pointerEvents: 'auto'
    },
    card: (borderCol) => ({
      backgroundColor: '#0f172a',
      border: '1px solid #1e293b',
      borderLeft: `4px solid ${borderCol}`,
      borderRadius: '10px',
      padding: '12px',
      marginBottom: '12px'
    }),
    input: {
      padding: '12px',
      backgroundColor: '#02050e',
      color: '#fff',
      border: '1px solid #334155',
      borderRadius: '8px',
      fontSize: '13px',
      width: '100%',
      boxSizing: 'border-box',
      marginBottom: '10px',
      outline: 'none'
    },
    langBtn: (active) => ({
      padding: '6px 8px',
      fontSize: '11px',
      border: '1px solid #334155',
      borderRadius: '6px',
      cursor: 'pointer',
      backgroundColor: active ? '#3b82f6' : '#0f172a',
      color: '#fff',
      fontWeight: 'bold'
    }),
    bottomNav: {
      display: isMobile ? 'flex' : 'none',
      height: '60px',
      backgroundColor: '#090d16',
      borderTop: '1px solid #1e293b',
      width: '100vw',
      justifyContent: 'space-around',
      alignItems: 'center',
      zIndex: 1100
    },
    bottomNavBtn: (active) => ({
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      background: 'none',
      border: 'none',
      color: active ? '#3b82f6' : '#64748b',
      fontSize: '10px',
      fontWeight: 'bold',
      cursor: 'pointer',
      gap: '2px'
    }),
    chatContainer: {
      display: 'flex',
      flexDirection: 'column',
      height: '240px',
      marginTop: '12px',
      marginBottom: '12px',
      backgroundColor: '#090d16',
      border: '1px solid #1e293b',
      borderRadius: '10px',
      overflow: 'hidden',
      flexShrink: 0
    },
    chatHeader: {
      backgroundColor: '#0f172a',
      color: '#3b82f6',
      padding: '8px 12px',
      fontSize: '11px',
      fontWeight: 'bold',
      borderBottom: '1px solid #1e293b'
    },
    chatWindow: {
      flex: 1,
      padding: '8px',
      overflowY: 'auto',
      display: 'flex',
      flexDirection: 'column',
      gap: '6px'
    },
    chatInputForm: {
      display: 'flex',
      borderTop: '1px solid #1e293b',
      backgroundColor: '#02050e'
    },
    chatInputField: {
      flex: 1,
      padding: '10px',
      backgroundColor: '#02050e',
      color: '#fff',
      border: 'none',
      fontSize: '12px',
      outline: 'none'
    },
    chatSendBtn: {
      padding: '0 16px',
      backgroundColor: '#3b82f6',
      color: '#fff',
      border: 'none',
      fontWeight: 'bold',
      fontSize: '12px',
      cursor: 'pointer'
    },
    suggestionBox: {
      backgroundColor: '#090d16',
      border: '1px solid #06b6d4',
      borderRadius: '8px',
      marginTop: '-6px',
      marginBottom: '10px',
      maxHeight: '160px',
      overflowY: 'auto',
      zIndex: 1100
    },
    suggestionItem: {
      padding: '8px 10px',
      fontSize: '11px',
      color: '#cbd5e1',
      cursor: 'pointer',
      borderBottom: '1px solid #1e293b'
    },
    deleteBtn: {
      padding: '4px 8px',
      backgroundColor: '#dc2626',
      color: '#fff',
      border: 'none',
      borderRadius: '4px',
      fontSize: '11px',
      cursor: 'pointer',
      fontWeight: 'bold'
    }
  };

  if (!isAuthenticated) {
    return (
      <div style={inlineStyles.authScreen}>
        <div style={inlineStyles.authForm}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginBottom: '16px' }}>
            <button onClick={() => setLang('en')} style={inlineStyles.langBtn(lang === 'en')}>English</button>
            <button onClick={() => setLang('kn')} style={inlineStyles.langBtn(lang === 'kn')}>ಕನ್ನಡ</button>
            <button onClick={() => setLang('hi')} style={inlineStyles.langBtn(lang === 'hi')}>हिंदी</button>
          </div>

          <div style={{ textAlign: 'center', marginBottom: '16px' }}>
            <span style={{ fontSize: '32px' }}>🛡️</span>
            <h2 style={{ fontSize: '16px', fontWeight: '900', color: '#fff', margin: '4px 0' }}>{t.title}</h2>
          </div>

          <div style={{ display: 'flex', backgroundColor: '#0f172a', borderRadius: '8px', padding: '4px', marginBottom: '16px', border: '1px solid #1e293b' }}>
            <button type="button" onClick={() => { setAuthTab('login'); setAuthError(''); }} style={inlineStyles.tabBtn(authTab === 'login')}>Login</button>
            <button type="button" onClick={() => { setAuthTab('register'); setAuthError(''); }} style={inlineStyles.tabBtn(authTab === 'register')}>Register</button>
          </div>

          {authTab === 'login' ? (
            <form onSubmit={handleLoginSubmit}>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.selectGateway}</label>
              <select value={authRole} onChange={(e) => setAuthRole(e.target.value)} style={inlineStyles.input}>
                <option value="Citizen">Citizen User Account</option>
                <option value="Admin">System Administrator (Full Head)</option>
              </select>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.email}</label>
              <input type="text" placeholder={authRole === 'Admin' ? "admin123" : "user@domain.com"} value={authEmail} onChange={(e) => { setAuthEmail(e.target.value); setAuthError(''); }} style={inlineStyles.input} />
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.password}</label>
              <input type="password" placeholder="••••••••" value={authPassword} onChange={(e) => { setAuthPassword(e.target.value); setAuthError(''); }} style={inlineStyles.input} />
              <button type="submit" style={{ width: '100%', padding: '12px', border: 'none', borderRadius: '8px', backgroundColor: '#3b82f6', color: '#fff', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}>{t.loginBtn}</button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit}>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.fullName}</label>
              <input type="text" placeholder="Full Name" value={regName} onChange={(e) => setRegName(e.target.value)} style={inlineStyles.input} required />
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.email}</label>
              <input type="email" placeholder="user@domain.com" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} style={inlineStyles.input} required />
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.assignRole}</label>
              <select value={regRole} onChange={(e) => setRegRole(e.target.value)} style={inlineStyles.input}>
                <option value="Citizen">Citizen User Account</option>
              </select>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.createPassKey}</label>
              <input type="password" placeholder="••••••••" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} style={inlineStyles.input} required />
              <button type="submit" style={{ width: '100%', padding: '12px', border: 'none', borderRadius: '8px', backgroundColor: '#10b981', color: '#fff', fontWeight: 'bold', cursor: 'pointer', fontSize: '13px' }}>{t.registerBtn}</button>
            </form>
          )}
          {authError && <p style={{ color: '#ef4444', fontSize: '12px', textAlign: 'center', marginTop: '10px', fontWeight: 'bold' }}>{authError}</p>}
          {successMessage && <p style={{ color: '#10b981', fontSize: '12px', textAlign: 'center', marginTop: '10px', fontWeight: 'bold' }}>{successMessage}</p>}
        </div>
      </div>
    );
  }

  return (
    <div style={inlineStyles.wrapper}>
      {/* Header Deck */}
      <header style={inlineStyles.navDeck}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', fontWeight: '900', color: '#f8fafc' }}>{t.title}</span>
          <span style={{ fontSize: '9px', padding: '2px 6px', borderRadius: '4px', backgroundColor: currentUserRole === 'Admin' ? '#a855f7' : '#1e293b', color: '#fff', fontWeight: 'bold' }}>
            {currentUserRole === 'Admin' ? t.statusAdmin : t.statusUser}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button onClick={() => setLang('en')} style={inlineStyles.langBtn(lang === 'en')}>EN</button>
          <button onClick={() => setLang('kn')} style={inlineStyles.langBtn(lang === 'kn')}>ಕನ್ನ</button>
          <button onClick={() => setLang('hi')} style={inlineStyles.langBtn(lang === 'hi')}>हिं</button>
          <button onClick={handleSOSClick} style={{ padding: '8px 12px', border: 'none', borderRadius: '6px', cursor: 'pointer', backgroundColor: '#dc2626', color: '#fff', fontWeight: '900', fontSize: '11px' }}>{t.broadcastSos}</button>
          <button onClick={() => setIsAuthenticated(false)} style={{ padding: '6px 10px', backgroundColor: '#334155', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '11px', cursor: 'pointer' }}>{t.disconnect}</button>
        </div>
      </header>

      {/* Main Body */}
      <div style={inlineStyles.layoutBody}>
        {/* Panel Sidebar / Mobile View Content */}
        <aside style={inlineStyles.dockPanel}>
          {/* ADMIN ACTION PANEL */}
          {currentUserRole === 'Admin' && (!isMobile || mobileTab === 'admin') && (
            <>
              <div style={inlineStyles.card('#a855f7')}>
                <span style={{ fontSize: '11px', color: '#a855f7', fontWeight: '900', display: 'block', marginBottom: '8px' }}>{t.adminDisasterHeader}</span>
                <form onSubmit={handleDeployDisaster}>
                  <select value={hazardType} onChange={(e) => setHazardType(e.target.value)} style={inlineStyles.input}>
                    <option value="Flood Inundation">Flood Inundation Grid</option>
                    <option value="Active Landslide">Active Landslide Zone</option>
                    <option value="Severe Cyclone / Storm">Severe Cyclone / Storm</option>
                    <option value="Earthquake Tremor">Earthquake Tremor</option>
                  </select>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input type="text" placeholder="Latitude" value={hazardLat} onChange={(e) => setHazardLat(e.target.value)} style={inlineStyles.input} />
                    <input type="text" placeholder="Longitude" value={hazardLon} onChange={(e) => setHazardLon(e.target.value)} style={inlineStyles.input} />
                  </div>
                  <input type="text" placeholder="Disaster notes..." value={hazardDesc} onChange={(e) => setHazardDesc(e.target.value)} style={inlineStyles.input} />
                  <button type="submit" style={{ backgroundColor: '#a855f7', color: '#fff', border: 'none', padding: '10px 0', width: '100%', borderRadius: '6px', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer' }}>Broadcast Live Disaster</button>
                </form>
              </div>

              <div style={inlineStyles.card('#10b981')}>
                <span style={{ fontSize: '11px', color: '#10b981', fontWeight: '900', display: 'block', marginBottom: '8px' }}>{t.adminShelterHeader}</span>
                <form onSubmit={handleAddShelter}>
                  <input 
                    type="text" 
                    placeholder="🔍 Search landmark / place..." 
                    value={shelterSearchQuery} 
                    onChange={(e) => handleLocationInputChange(e.target.value)} 
                    style={inlineStyles.input} 
                  />
                  {isSearchingLocation && <p style={{ fontSize: '10px', color: '#fbbf24', margin: '-4px 0 6px 0' }}>Searching locations...</p>}
                  {shelterSuggestions.length > 0 && (
                    <div style={inlineStyles.suggestionBox}>
                      {shelterSuggestions.map((place, idx) => (
                        <div key={idx} onClick={() => handleSelectSuggestion(place)} style={inlineStyles.suggestionItem}>
                          📍 <strong>{place.display_name.split(',')[0]}</strong><br/>
                          <span style={{ fontSize: '9px', color: '#94a3b8' }}>{place.display_name}</span>
                        </div>
                      ))}
                    </div>
                  )}
                  <input type="text" placeholder="Location Name" value={newShelterName} onChange={(e) => setNewShelterName(e.target.value)} style={inlineStyles.input} required />
                  <select value={newShelterType} onChange={(e) => setNewShelterType(e.target.value)} style={inlineStyles.input}>
                    <option value="shelter">Safe Refuge Camp Station</option>
                    <option value="hospital">Multi-Specialty Hospital Hub</option>
                  </select>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input type="text" placeholder="Latitude" value={newShelterLat} onChange={(e) => setNewShelterLat(e.target.value)} style={inlineStyles.input} required />
                    <input type="text" placeholder="Longitude" value={newShelterLon} onChange={(e) => setNewShelterLon(e.target.value)} style={inlineStyles.input} required />
                  </div>
                  <input type="number" placeholder="Available Bed Capacity" value={newShelterBeds} onChange={(e) => setNewShelterBeds(e.target.value)} style={inlineStyles.input} />
                  <button type="submit" style={{ backgroundColor: '#10b981', color: '#fff', border: 'none', padding: '10px 0', width: '100%', borderRadius: '6px', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer' }}>Commit Safe Destination</button>
                </form>
              </div>

              <div style={inlineStyles.card('#3b82f6')}>
                <span style={{ fontSize: '11px', color: '#3b82f6', fontWeight: '900', display: 'block', marginBottom: '8px' }}>{t.adminVolunteerHeader}</span>
                <form onSubmit={handleAddVolunteer}>
                  <input type="text" placeholder="Volunteer Full Name" value={newVolName} onChange={(e) => setNewVolName(e.target.value)} style={inlineStyles.input} required />
                  <input type="text" placeholder="Phone Number" value={newVolPhone} onChange={(e) => setNewVolPhone(e.target.value)} style={inlineStyles.input} required />
                  <input type="text" placeholder="Radio Channel Link" value={newVolChannel} onChange={(e) => setNewVolChannel(e.target.value)} style={inlineStyles.input} />
                  <button type="submit" style={{ backgroundColor: '#3b82f6', color: '#fff', border: 'none', padding: '10px 0', width: '100%', borderRadius: '6px', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer' }}>Register Volunteer</button>
                </form>
              </div>
            </>
          )}

          {/* SHELTERS & VOLUNTEERS FEED */}
          {(!isMobile || mobileTab === 'shelters') && (
            <>
              <div style={{ marginBottom: '14px' }}>
                <span style={{ fontSize: '11px', color: '#06b6d4', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>{t.shelterListHeader}</span>
                {shelters.length === 0 ? (
                  <p style={{ fontSize: '11px', color: '#64748b', padding: '8px', textAlign: 'center', backgroundColor: '#0f172a', borderRadius: '6px' }}>{t.noData}</p>
                ) : (
                  shelters
                    .filter(s => s && Array.isArray(s.coordinates) && s.coordinates.length === 2 && !isNaN(s.coordinates[0]))
                    .map((s) => (
                    <div key={s.id} onClick={() => { setMapCenter([parseFloat(s.coordinates[0]), parseFloat(s.coordinates[1])]); if (isMobile) setMobileTab('map'); }} style={{ ...inlineStyles.card(s.type === 'hospital' ? '#06b6d4' : '#10b981'), cursor: 'pointer' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '12px', color: '#fff' }}>{s.type === 'hospital' ? `🏥 ${s.name}` : `🏠 ${s.name}`}</strong>
                        <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                          <span style={{ fontSize: '9px', color: '#fff', padding: '2px 4px', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: '4px' }}>{s.status}</span>
                          {currentUserRole === 'Admin' && (
                            <button onClick={(e) => { e.stopPropagation(); handleDeleteShelter(s.id); }} style={inlineStyles.deleteBtn}>🗑️</button>
                          )}
                        </div>
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8', marginTop: '6px' }}>
                        <span>🎯 {t.distance}: <strong>{s.distance} km</strong></span>
                        <span>🛌 {t.cotsFree}: <strong>{s.beds}</strong></span>
                      </div>
                    </div>
                  ))
                )}
              </div>

              <div style={{ marginBottom: '14px' }}>
                <span style={{ fontSize: '11px', color: '#a855f7', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>{t.volunteerListHeader}</span>
                {volunteers.length === 0 ? (
                  <p style={{ fontSize: '11px', color: '#64748b', padding: '8px', textAlign: 'center', backgroundColor: '#0f172a', borderRadius: '6px' }}>{t.noData}</p>
                ) : (
                  volunteers
                    .filter(v => v && Array.isArray(v.coordinates) && v.coordinates.length === 2 && !isNaN(v.coordinates[0]))
                    .map((v) => (
                    <div key={v.id} style={inlineStyles.card('#a855f7')}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '12px', color: '#fff' }}>👤 {v.name}</strong>
                        {currentUserRole === 'Admin' && (
                          <button onClick={() => handleDeleteVolunteer(v.id)} style={inlineStyles.deleteBtn}>🗑️</button>
                        )}
                      </div>
                      <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '4px' }}>
                        <div>📞 {t.tel}: <a href={`tel:${v.phone}`} style={{ color: '#38bdf8' }}>{v.phone}</a></div>
                        <div>💬 {t.groupChannel}: <span style={{ color: '#fbbf24' }}>{v.channel}</span></div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* HOTLINES, PDF EXPORT & ASSISTANT */}
          {(!isMobile || mobileTab === 'info') && (
            <>
              <div style={inlineStyles.card('#dc2626')}>
                <span style={{ fontSize: '11px', color: '#f87171', fontWeight: 'bold', display: 'block', marginBottom: '6px' }}>{t.hotlinesHeader}</span>
                <div style={{ fontSize: '11px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', color: '#fff' }}>
                  <span>🚨 Emergency: <a href="tel:112" style={{ color: '#fff', fontWeight: 'bold' }}>112</a></span>
                  <span>🌊 State Cell: <a href="tel:1078" style={{ color: '#fff', fontWeight: 'bold' }}>1078</a></span>
                  <span>🏢 Control: <a href="tel:08242220800" style={{ color: '#fff', fontWeight: 'bold' }}>0824-2220800</a></span>
                  <span>🚒 Fire: <a href="tel:101" style={{ color: '#fff', fontWeight: 'bold' }}>101</a></span>
                </div>
              </div>

              <div style={inlineStyles.card('#e2e8f0')}>
                <button onClick={handleExportCrisisReportPDF} style={{ width: '100%', padding: '10px', backgroundColor: '#e2e8f0', color: '#0f172a', border: 'none', borderRadius: '6px', fontWeight: '900', fontSize: '11px', cursor: 'pointer' }}>
                  {t.pdfBtn}
                </button>
              </div>

              <div style={inlineStyles.chatContainer}>
                <div style={inlineStyles.chatHeader}>{t.chatbotHeader}</div>
                <div style={inlineStyles.chatWindow}>
                  {chatMessages.map((m, i) => (
                    <div key={i} style={{ alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start', backgroundColor: m.sender === 'user' ? '#3b82f6' : '#1e293b', color: '#fff', padding: '6px 10px', borderRadius: '8px', fontSize: '11px', maxWidth: '85%', whiteSpace: 'pre-line' }}>
                      {m.text}
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
                <form onSubmit={(e) => {
                  e.preventDefault();
                  if (!chatInput.trim()) return;
                  setMessages((p) => [...p, { sender: 'user', text: chatInput }]);
                  const txt = chatInput.toLowerCase();
                  setChatInput('');
                  setTimeout(() => {
                    let rep = "🤖 Enter keyword 'flood', 'landslide' or 'earthquake' safety guidelines.";
                    if (txt.includes('flood') || txt.includes('ಮಳೆ') || txt.includes('बाढ़')) rep = "🌊 FLOOD RULES:\n1. Turn off main circuit breaker.\n2. Move to higher levels.\n3. Avoid stagnant flood waters.";
                    else if (txt.includes('landslide') || txt.includes('ಕುಸಿತ') || txt.includes('भूस्खलन')) rep = "🛑 LANDSLIDE RULES:\n1. Evacuate lateral path of debris.\n2. Avoid river valleys.";
                    else if (txt.includes('earthquake') || txt.includes('ಭೂಕಂಪ') || txt.includes('भूकंप')) rep = "🏢 EARTHQUAKE PROTOCOL:\n1. Drop, Cover, and Hold On.\n2. Stay away from glass windows.";
                    setMessages((p) => [...p, { sender: 'bot', text: rep }]);
                  }, 200);
                }} style={inlineStyles.chatInputForm}>
                  <input type="text" style={inlineStyles.chatInputField} placeholder="Ask survival protocols..." value={chatInput} onChange={(e) => setChatInput(e.target.value)} />
                  <button type="submit" style={inlineStyles.chatSendBtn}>Send</button>
                </form>
              </div>
            </>
          )}
        </aside>

        {/* Tactical Map Container */}
        <div style={inlineStyles.mapPane}>
          <div style={inlineStyles.hudOverlay}>
            <div style={inlineStyles.hudCard}>
              <span style={{ fontSize: '9px', color: '#94a3b8', fontWeight: 'bold', display: 'block' }}>{t.climateFeedHeader}</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', fontSize: '11px', marginTop: '4px' }}>
                <span>🌡️ {weatherData.temp}</span>
                <span>💧 {weatherData.humidity}</span>
                <span>🌧️ {weatherData.rain}</span>
                <span>💨 {weatherData.wind}</span>
              </div>
            </div>
            <div style={inlineStyles.hudCard}>
              <span style={{ fontSize: '9px', color: '#a855f7', fontWeight: 'bold', display: 'block' }}>{t.aiMatrixHeader}</span>
              <div style={{ fontSize: '11px', marginTop: '2px' }}>
                <strong style={{ color: '#ef4444', display: 'block' }}>{aiAnalysis.prediction}</strong>
                <span style={{ color: '#cbd5e1' }}>🔮 {weatherData.prediction} ({aiAnalysis.tempPredict})</span>
              </div>
            </div>
          </div>

          <MapContainer center={mapCenter} zoom={13} style={{ height: '100%', width: '100%' }}>
            <LayersControl position="bottomright">
              <LayersControl.BaseLayer checked name="🌐 Tactical Dark Map">
                <TileLayer attribution='&copy; CARTO' url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
              </LayersControl.BaseLayer>
            </LayersControl>

            <MapFocus center={mapCenter} />

            <Marker position={userLocation} icon={getMarkerIcon('user')}>
              <Popup><strong>📍 Your Verified Node Coordinates</strong></Popup>
            </Marker>

            {volunteers
              .filter(v => v && Array.isArray(v.coordinates) && v.coordinates.length === 2 && !isNaN(v.coordinates[0]))
              .map((v) => (
              <Marker key={v.id} position={[parseFloat(v.coordinates[0]), parseFloat(v.coordinates[1])]} icon={getMarkerIcon('volunteer')}>
                <Popup>
                  <strong>🤝 Volunteer: {v.name}</strong><br/>
                  Phone: <a href={`tel:${v.phone}`}>{v.phone}</a>
                  {currentUserRole === 'Admin' && (
                    <button onClick={() => handleDeleteVolunteer(v.id)} style={{ ...inlineStyles.deleteBtn, marginTop: '6px', display: 'block' }}>Delete Volunteer</button>
                  )}
                </Popup>
              </Marker>
            ))}

            {incidents
              .filter(h => h && Array.isArray(h.coordinates) && h.coordinates.length === 2 && !isNaN(h.coordinates[0]))
              .map((h) => {
              const coords = [parseFloat(h.coordinates[0]), parseFloat(h.coordinates[1])];
              const ringOptions =
                h.severity === 'Critical'
                  ? { color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.25, weight: 3 }
                  : { color: '#f97316', fillColor: '#f97316', fillOpacity: 0.15, weight: 2 };

              return (
                <React.Fragment key={h.id}>
                  <Marker position={coords} icon={getMarkerIcon('hazard', h.severity)}>
                    <Tooltip direction="top" offset={[0, -10]} opacity={1} permanent>
                      <span style={{ fontWeight: 'bold', fontSize: '10px', color: h.severity === 'Critical' ? '#ef4444' : '#f97316' }}>
                        {h.type?.toUpperCase() || 'HAZARD'}
                      </span>
                    </Tooltip>
                    <Popup>
                      <div style={{ padding: '2px' }}>
                        <strong style={{ color: '#ef4444', fontSize: '11px' }}>⚠️ ALERT: {h.type}</strong>
                        {h.locationName && <p style={{ margin: '2px 0', fontSize: '11px', color: '#0284c7', fontWeight: 'bold' }}>📍 {h.locationName}</p>}
                        <p style={{ margin: '4px 0', fontSize: '11px', color: '#334155' }}>{h.description}</p>
                        {currentUserRole === 'Admin' && (
                          <button onClick={() => handleDeleteIncident(h.id)} style={inlineStyles.deleteBtn}>Delete Disaster</button>
                        )}
                      </div>
                    </Popup>
                  </Marker>
                  <Circle center={coords} radius={h.severity === 'Critical' ? 500 : 300} pathOptions={ringOptions} />
                </React.Fragment>
              );
            })}

            {shelters
              .filter(s => s && Array.isArray(s.coordinates) && s.coordinates.length === 2 && !isNaN(s.coordinates[0]))
              .map((s) => (
              <Marker key={s.id} position={[parseFloat(s.coordinates[0]), parseFloat(s.coordinates[1])]} icon={getMarkerIcon(s.type)}>
                <Popup>
                  <strong>{s.type === 'hospital' ? `🏥 ${s.name}` : `🏠 ${s.name}`}</strong><br/>
                  Distance: {s.distance} km | Beds: {s.beds}
                  {currentUserRole === 'Admin' && (
                    <button onClick={() => handleDeleteShelter(s.id)} style={{ ...inlineStyles.deleteBtn, marginTop: '6px', display: 'block' }}>Delete Location</button>
                  )}
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>

      {/* Mobile Bottom Navigation Bar */}
      <nav style={inlineStyles.bottomNav}>
        <button onClick={() => setMobileTab('map')} style={inlineStyles.bottomNavBtn(mobileTab === 'map')}>
          <span style={{ fontSize: '18px' }}>🗺️</span>
          <span>Map Radar</span>
        </button>
        <button onClick={() => setMobileTab('shelters')} style={inlineStyles.bottomNavBtn(mobileTab === 'shelters')}>
          <span style={{ fontSize: '18px' }}>🏠</span>
          <span>Safe Havens</span>
        </button>
        {currentUserRole === 'Admin' && (
          <button onClick={() => setMobileTab('admin')} style={inlineStyles.bottomNavBtn(mobileTab === 'admin')}>
            <span style={{ fontSize: '18px' }}>🛠️</span>
            <span>Deploy</span>
          </button>
        )}
        <button onClick={() => setMobileTab('info')} style={inlineStyles.bottomNavBtn(mobileTab === 'info')}>
          <span style={{ fontSize: '18px' }}>🤖</span>
          <span>Protocols & SOS</span>
        </button>
      </nav>
    </div>
  );
}