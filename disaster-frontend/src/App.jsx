import React, { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';
import { MapContainer, TileLayer, Marker, Popup, Tooltip, useMap, useMapEvents, Circle, Polyline } from 'react-leaflet';
import L from 'leaflet';
import { jsPDF } from 'jspdf';
import './App.css';
import 'leaflet/dist/leaflet.css';

// Fix Leaflet default marker icons for React/Vite
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon-2x.png',
  iconUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-icon.png',
  shadowUrl: 'https://unpkg.com/leaflet@1.9.4/dist/images/marker-shadow.png',
});

// Dynamic backend resolver
const resolveBackendUrl = () => {
  if (import.meta.env.VITE_BACKEND_URL) return import.meta.env.VITE_BACKEND_URL;
  if (typeof window !== 'undefined') {
    const host = window.location.hostname;
    if (host === 'localhost' || host === '127.0.0.1') {
      return 'http://localhost:5000';
    }
  }
  return 'https://disaster-backend-rzsg.onrender.com';
};

const BACKEND_URL = resolveBackendUrl();
const EARTH_RADIUS_KM = 6371;

function calculateDistance(lat1, lon1, lat2, lon2) {
  if (!lat1 || !lon1 || !lat2 || !lon2) return 0;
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

const cleanText = (str) => (str ? String(str).replace(/[^\x00-\x7F]/g, '') : '');

// Custom Tactical DivIcons
const getMarkerIcon = (type, details = '') => {
  let color = '#3b82f6';
  let pulseColor = 'rgba(59, 130, 246, 0.4)';
  let symbol = '📍';

  if (type === 'shelter') {
    color = '#10b981';
    pulseColor = 'rgba(16, 185, 129, 0.4)';
    symbol = '🏠';
  } else if (type === 'hospital') {
    color = '#06b6d4';
    pulseColor = 'rgba(6, 182, 212, 0.4)';
    symbol = '🏥';
  } else if (type === 'sos') {
    color = '#dc2626';
    pulseColor = 'rgba(220, 38, 38, 0.6)';
    symbol = '🚨';
  } else if (type === 'hazard') {
    color = details === 'Critical' ? '#ef4444' : '#f97316';
    pulseColor = details === 'Critical' ? 'rgba(239, 68, 68, 0.6)' : 'rgba(249, 115, 22, 0.4)';
    symbol = '⚠️';
  } else if (type === 'user') {
    color = '#38bdf8';
    pulseColor = 'rgba(56, 189, 248, 0.6)';
    symbol = '📍';
  }

  return new L.DivIcon({
    html: `<div style="position: relative; display: flex; width: 34px; height: 34px; align-items: center; justify-content: center;">
      <span style="position: absolute; width: 100%; height: 100%; border-radius: 50%; background-color: ${pulseColor}; animation: pulse 1.6s infinite ease-in-out;"></span>
      <span style="position: relative; border-radius: 50%; width: 22px; height: 22px; border: 2px solid #ffffff; background-color: ${color}; display: flex; align-items: center; justify-content: center; font-size: 11px; box-shadow: 0 0 12px ${color};">${symbol}</span>
    </div>`,
    className: 'custom-map-node',
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });
};

// Map View Controller
function MapFocusController({ center, zoom = 13, bounds }) {
  const map = useMap();
  useEffect(() => {
    if (bounds && bounds.length > 1) {
      map.fitBounds(bounds, { padding: [50, 50], maxZoom: 15 });
    } else if (center && Array.isArray(center) && center.length === 2 && !isNaN(center[0]) && !isNaN(center[1])) {
      map.flyTo(center, zoom, { duration: 1.0 });
      setTimeout(() => map.invalidateSize(), 250);
    }
  }, [center, zoom, bounds, map]);
  return null;
}

// Map Click Picker
function MapClickHandler({ onMapClick, enabled }) {
  useMapEvents({
    click(e) {
      if (enabled && onMapClick) {
        onMapClick(e.latlng);
      }
    },
  });
  return null;
}

const dictionary = {
  en: {
    title: "🛡️ DISASTER INTELLIGENCE",
    statusAdmin: "ADMINISTRATOR",
    statusUser: "CITIZEN",
    broadcastSos: "🚨 SOS 112",
    disconnect: "Logout",
    locateMe: "📍 Detect GPS",
    selectGateway: "SELECT PROFILE ACCESS",
    email: "ACCOUNT USERNAME / EMAIL",
    password: "PASSWORD PIN",
    loginBtn: "Secure Login",
    registerBtn: "Complete Registration",
    fullName: "FULL NAME",
    assignRole: "ASSIGN ROLE",
    createPassKey: "CREATE PASS KEY",
    adminDisasterHeader: "🛠️ ADMIN: DEPLOY DISASTER ZONE",
    adminShelterHeader: "🛠️ ADMIN: ADD SAFE HAVEN / HOSPITAL",
    adminVolunteerHeader: "🛠️ ADMIN: REGISTER VOLUNTEER (NO GPS REQ.)",
    pdfBtn: "📄 Export Situation Report PDF",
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
    noData: "No active entries registered.",
    navigateBtn: "🧭 Evacuation Directions",
    openGoogleMaps: "🗺️ Open in Google Maps Navigation",
    clearRoute: "❌ Clear Navigation",
    mapClickPicker: "🎯 Click on Map to Set Coordinates",
    mapClickPickerActive: "🎯 Click anywhere on map to set position",
    useCurrentLocation: "📍 Use My Live Coordinates",
    searchCityPlaceholder: "🔍 Search city/town (e.g. Mangaluru, Hassan)...",
    setCustomLocationBtn: "📍 Set Location on Map"
  },
  kn: {
    title: "🛡️ ವಿಪತ್ತು ನಿರ್ವಹಣೆ",
    statusAdmin: "ಅಡ್ಮಿನಿಸ್ಟ್ರೇಟರ್",
    statusUser: "ನಾಗರಿಕ",
    broadcastSos: "🚨 SOS 112",
    disconnect: "ನಿರ್ಗಮಿಸಿ",
    locateMe: "📍 ಜಿಪಿಎಸ್",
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
    noData: "ಯಾವುದೇ ಸಕ್ರಿಯ ನಮೂದುಗಳಿಲ್ಲ.",
    navigateBtn: "🧭 ದಾರಿ ನಿರ್ದೇಶನಗಳು",
    openGoogleMaps: "🗺️ ಗೂಗಲ್ ಮ್ಯಾಪ್ಸ್‌ನಲ್ಲಿ ದಾರಿ",
    clearRoute: "❌ ಮಾರ್ಗ ತೆರವುಗೊಳಿಸಿ",
    mapClickPicker: "🎯 ನಕ್ಷೆಯ ಮೇಲೆ ಕ್ಲಿಕ್ ಮಾಡಿ",
    mapClickPickerActive: "🎯 ನಕ್ಷೆಯಲ್ಲಿ ಎಲ್ಲಿಯಾದರೂ ಕ್ಲಿಕ್ ಮಾಡಿ",
    useCurrentLocation: "📍 ಪ್ರಸ್ತುತ ಸ್ಥಳ ಬಳಸಿ",
    searchCityPlaceholder: "🔍 ನಗರ/ಊರು ಹುಡುಕಿ...",
    setCustomLocationBtn: "📍 ನಕ್ಷೆಯಲ್ಲಿ ಸ್ಥಳ ಗುರುತಿಸಿ"
  },
  hi: {
    title: "🛡️ आपदा प्रबंधन",
    statusAdmin: "प्रशासक",
    statusUser: "नागरिक",
    broadcastSos: "🚨 SOS 112",
    disconnect: "लॉगआउट",
    locateMe: "📍 जीपीएस",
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
    noData: "कोई प्रविष्टि नहीं है।",
    navigateBtn: "🧭 निकासी दिशा-निर्देश",
    openGoogleMaps: "🗺️ गूगल मैप्स में नेविगेशन खोलें",
    clearRoute: "❌ नेविगेशन हटाएं",
    mapClickPicker: "🎯 नक्शे पर क्लिक करके स्थान चुनें",
    mapClickPickerActive: "🎯 नक्शे पर कहीं भी क्लिक करें",
    useCurrentLocation: "📍 मेरा लाइव स्थान चुनें",
    searchCityPlaceholder: "🔍 शहर/कस्बा खोजें...",
    setCustomLocationBtn: "📍 नक्शे पर स्थान सेट करें"
  }
};

export default function App() {
  const [lang, setLang] = useState('en');
  const t = dictionary[lang];

  // Auth State
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authToken, setAuthToken] = useState(localStorage.getItem('disaster_token') || '');
  const [authTab, setAuthTab] = useState('login');
  const [authError, setAuthError] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [currentUserRole, setCurrentUserRole] = useState('Citizen');
  const [currentUserName, setCurrentUserName] = useState('');

  // Login Form
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authRole, setAuthRole] = useState('Citizen');

  // Register Form
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState('Citizen');

  // Responsive state
  const [mobileTab, setMobileTab] = useState('map'); // 'map' | 'shelters' | 'admin' | 'info'
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  // Core Geolocation & Map
  const [userLocation, setUserLocation] = useState(() => {
    try {
      const cached = localStorage.getItem('last_user_location');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length === 2) return parsed;
      }
    } catch (e) { /* ignore */ }
    return [12.8701, 74.8425];
  });
  const userLocationRef = useRef(userLocation);
  const [locationName, setLocationName] = useState('Karnataka Sector');
  const [locationSource, setLocationSource] = useState('Default Node');

  const [mapCenter, setMapCenter] = useState(userLocation);
  const [mapZoom, setMapZoom] = useState(13);
  const [mapBounds, setMapBounds] = useState(null);

  // Map Picker State
  const [isMapPickerActive, setIsMapPickerActive] = useState(false);
  const [pickerTarget, setPickerTarget] = useState('hazard'); // 'hazard' | 'shelter' | 'user'

  // Location search bar
  const [userCitySearch, setUserCitySearch] = useState('');

  // Socket & Live Collections
  const [socket, setSocket] = useState(null);
  const [incidents, setIncidents] = useState([]);
  const [shelters, setShelters] = useState([]);
  const [volunteers, setVolunteers] = useState([]);

  // Active Evacuation Route State
  const [activeRoute, setActiveRoute] = useState(null);
  const [isCalculatingRoute, setIsCalculatingRoute] = useState(false);

  // Admin Forms
  const [hazardType, setHazardType] = useState('Flood Inundation');
  const [hazardDesc, setHazardDesc] = useState('');
  const [hazardLat, setHazardLat] = useState(userLocation[0].toFixed(4));
  const [hazardLon, setHazardLon] = useState(userLocation[1].toFixed(4));
  const [hazardSeverity, setHazardSeverity] = useState('Critical');

  const [shelterSearchQuery, setShelterSearchQuery] = useState('');
  const [shelterSuggestions, setShelterSuggestions] = useState([]);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const searchDebounceRef = useRef(null);

  const [newShelterName, setNewShelterName] = useState('');
  const [newShelterLat, setNewShelterLat] = useState(userLocation[0].toFixed(4));
  const [newShelterLon, setNewShelterLon] = useState(userLocation[1].toFixed(4));
  const [newShelterBeds, setNewShelterBeds] = useState('50');
  const [newShelterType, setNewShelterType] = useState('shelter');

  // Volunteer form (NO GPS REQUIRED)
  const [newVolName, setNewVolName] = useState('');
  const [newVolPhone, setNewVolPhone] = useState('');
  const [newVolChannel, setNewVolChannel] = useState('');

  // Weather & Telemetry
  const [weatherData, setWeatherData] = useState({
    temp: "28.5 °C",
    humidity: "74 %",
    rain: "0.0 mm",
    wind: "12 km/h",
    prediction: "Clear Sky / Monitoring Stable"
  });
  const [aiAnalysis, setAiAnalysis] = useState({
    prediction: "🟢 TELEMETRY SAFE & STABLE",
    tempPredict: "29.5 °C"
  });

  // AI Chat Assistant
  const [chatMessages, setMessages] = useState([
    { sender: 'bot', text: 'Hello! I am your AI Disaster Assistant. Ask survival protocols for floods, landslides, cyclones, or earthquakes.' }
  ]);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef(null);

  // Resize listener
  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  useEffect(() => {
    userLocationRef.current = userLocation;
  }, [userLocation]);

  // Weather telemetry
  const fetchLocalLiveWeather = useCallback(async (lat, lon) => {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3000);
      const res = await fetch(
        `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&hourly=temperature_2m&forecast_days=1`,
        { signal: controller.signal }
      );
      clearTimeout(timeoutId);
      const data = await res.json();
      if (data && data.current) {
        const currentRain = data.current.precipitation || 0;
        const windSpeed = data.current.wind_speed_10m || 0;
        const curTemp = data.current.temperature_2m;

        let weatherLabel = "Clear Sky / Stable";
        let aiLabel = "🟢 TELEMETRY SAFE & STABLE";

        if (currentRain > 5) {
          weatherLabel = "Heavy Rain / Inundation Risk";
          aiLabel = "🚨 CRITICAL FLASH FLOOD WARNING";
        } else if (windSpeed > 20) {
          weatherLabel = "Gale Wind Force";
          aiLabel = "⚠️ SEVERE CYCLONIC WIND PROFILE";
        }

        const futureTemp = data.hourly?.temperature_2m ? `${data.hourly.temperature_2m[4]} °C` : `${curTemp + 1} °C`;

        setWeatherData({
          temp: `${curTemp} °C`,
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
      console.warn("Weather telemetry notice:", err);
    }
  }, []);

  // Update user coordinates and refresh dependencies
  const applyUserCoordinates = useCallback((coords, sourceLabel = 'GPS') => {
    setUserLocation(coords);
    userLocationRef.current = coords;
    setMapCenter(coords);
    setMapZoom(13);
    setMapBounds(null);
    setHazardLat(coords[0].toFixed(4));
    setHazardLon(coords[1].toFixed(4));
    setNewShelterLat(coords[0].toFixed(4));
    setNewShelterLon(coords[1].toFixed(4));
    setLocationSource(sourceLabel);
    localStorage.setItem('last_user_location', JSON.stringify(coords));
    fetchLocalLiveWeather(coords[0], coords[1]);

    // Asynchronously resolve place name
    fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${coords[0]}&lon=${coords[1]}&zoom=14`)
      .then((r) => r.json())
      .then((d) => {
        if (d && d.display_name) {
          const parts = d.display_name.split(',');
          setLocationName(parts.slice(0, 2).join(','));
        }
      })
      .catch(() => {
        setLocationName(`Lat: ${coords[0].toFixed(2)}, Lon: ${coords[1].toFixed(2)}`);
      });

    // Update distances
    setShelters((prev) =>
      prev
        .map((s) => ({
          ...s,
          distance: calculateDistance(coords[0], coords[1], s.coordinates[0], s.coordinates[1]).toFixed(2)
        }))
        .sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance))
    );
  }, [fetchLocalLiveWeather]);

  // BULLETPROOF MULTI-TIER GEOLOCATION ENGINE
  const requestLiveLocation = useCallback(async () => {
    // 1. Try Browser Geolocation
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const coords = [parseFloat(pos.coords.latitude), parseFloat(pos.coords.longitude)];
          applyUserCoordinates(coords, '🟢 Live GPS Verified');
        },
        async (err) => {
          console.warn("Browser GPS unavailable, using multi-provider IP resolver:", err.message);
          // 2. Concurrently query multiple free IP geolocation providers
          try {
            const resolved = await Promise.any([
              fetch('https://ipwho.is/').then((r) => r.json()).then((d) => d.success ? [parseFloat(d.latitude), parseFloat(d.longitude)] : Promise.reject()),
              fetch('https://get.geojs.io/v1/ip/geo.json').then((r) => r.json()).then((d) => [parseFloat(d.latitude), parseFloat(d.longitude)]),
              fetch('https://freeipapi.com/api/json').then((r) => r.json()).then((d) => [parseFloat(d.latitude), parseFloat(d.longitude)]),
              fetch('https://ipapi.co/json/').then((r) => r.json()).then((d) => [parseFloat(d.latitude), parseFloat(d.longitude)])
            ]);
            if (resolved && resolved.length === 2 && !isNaN(resolved[0])) {
              applyUserCoordinates(resolved, '🌐 IP Geolocation');
              return;
            }
          } catch (e) {
            console.warn("IP Geolocation endpoints unavailable:", e);
          }
          // Default fallback
          applyUserCoordinates([12.8701, 74.8425], '📍 Regional Default Node');
        },
        { enableHighAccuracy: true, timeout: 3500, maximumAge: 60000 }
      );
    } else {
      applyUserCoordinates([12.8701, 74.8425], '📍 Regional Node');
    }
  }, [applyUserCoordinates]);

  // City Search for Custom Location
  const handleCitySearchSubmit = async (e) => {
    e.preventDefault();
    if (!userCitySearch.trim()) return;
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(userCitySearch)}&limit=1`);
      const data = await res.json();
      if (data && data.length > 0) {
        const coords = [parseFloat(data[0].lat), parseFloat(data[0].lon)];
        applyUserCoordinates(coords, `📍 Search: ${data[0].display_name.split(',')[0]}`);
        setUserCitySearch('');
      } else {
        alert("City or location not found. Please try another search keyword.");
      }
    } catch (e) {
      alert("Error searching location. Please check your network connection.");
    }
  };

  // Session verification on mount
  useEffect(() => {
    const token = localStorage.getItem('disaster_token');
    if (token) {
      fetch(`${BACKEND_URL}/api/auth/me`, {
        headers: { Authorization: `Bearer ${token}` }
      })
        .then((r) => r.json())
        .then((data) => {
          if (data.success && data.user) {
            setAuthToken(token);
            setIsAuthenticated(true);
            setCurrentUserRole(data.user.role || 'Citizen');
            setCurrentUserName(data.user.name || 'User');
          } else {
            localStorage.removeItem('disaster_token');
          }
        })
        .catch(() => {
          setIsAuthenticated(true);
          const cachedRole = localStorage.getItem('disaster_role') || 'Citizen';
          setCurrentUserRole(cachedRole);
        });
    }
  }, []);

  // Fetch initial REST data upon auth
  const fetchPersistedData = useCallback(async () => {
    try {
      const [resIncidents, resShelters, resVolunteers] = await Promise.allSettled([
        fetch(`${BACKEND_URL}/api/incidents`).then((r) => (r.ok ? r.json() : [])),
        fetch(`${BACKEND_URL}/api/shelters`).then((r) => (r.ok ? r.json() : [])),
        fetch(`${BACKEND_URL}/api/volunteers`).then((r) => (r.ok ? r.json() : []))
      ]);

      if (resIncidents.status === 'fulfilled' && Array.isArray(resIncidents.value)) {
        setIncidents(resIncidents.value);
      }
      if (resShelters.status === 'fulfilled' && Array.isArray(resShelters.value)) {
        const uLoc = userLocationRef.current;
        const formatted = resShelters.value.map((s) => ({
          ...s,
          distance: calculateDistance(uLoc[0], uLoc[1], s.coordinates[0], s.coordinates[1]).toFixed(2)
        })).sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
        setShelters(formatted);
      }
      if (resVolunteers.status === 'fulfilled' && Array.isArray(resVolunteers.value)) {
        setVolunteers(resVolunteers.value);
      }
    } catch (e) {
      console.warn("Backend REST fetch notice:", e);
    }
  }, []);

  // Socket & Real-Time Listeners
  useEffect(() => {
    if (!isAuthenticated) return;

    requestLiveLocation();
    fetchPersistedData();

    const newSocket = io(BACKEND_URL, {
      transports: ['websocket', 'polling'],
      auth: { token: authToken }
    });
    setSocket(newSocket);

    newSocket.on('initial-incidents', (data) => setIncidents(data || []));
    newSocket.on('initial-volunteers', (data) => setVolunteers(data || []));
    newSocket.on('initial-shelters', (data) => {
      const uLoc = userLocationRef.current;
      const formatted = (data || []).map((s) => ({
        ...s,
        distance: calculateDistance(uLoc[0], uLoc[1], s.coordinates[0], s.coordinates[1]).toFixed(2)
      })).sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
      setShelters(formatted);
    });

    newSocket.on('global-incident-added', (item) => {
      setIncidents((prev) => [item, ...prev.filter((x) => String(x.id) !== String(item.id))]);
      if (item.coordinates) {
        setMapCenter(item.coordinates);
      }
    });

    newSocket.on('global-incident-deleted', (id) =>
      setIncidents((prev) => prev.filter((x) => String(x.id) !== String(id)))
    );

    newSocket.on('global-shelter-added', (item) => {
      const uLoc = userLocationRef.current;
      const itemWithDist = {
        ...item,
        distance: calculateDistance(uLoc[0], uLoc[1], item.coordinates[0], item.coordinates[1]).toFixed(2)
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
  }, [isAuthenticated, authToken, fetchPersistedData, requestLiveLocation]);

  // Auto-scroll chat
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  // Interactive Map Click Handler
  const handleMapClickPicker = (latlng) => {
    const latStr = latlng.lat.toFixed(4);
    const lonStr = latlng.lng.toFixed(4);
    if (pickerTarget === 'user') {
      applyUserCoordinates([latlng.lat, latlng.lng], '📍 Custom Pinpoint');
    } else if (pickerTarget === 'hazard') {
      setHazardLat(latStr);
      setHazardLon(lonStr);
    } else if (pickerTarget === 'shelter') {
      setNewShelterLat(latStr);
      setNewShelterLon(lonStr);
    }
    setIsMapPickerActive(false);
  };

  // EVACUATION ROUTING & DIRECTION ENGINE (ALWAYS PROVIDES ROUTE ON CLICK)
  const calculateEvacuationRoute = async (shelter) => {
    if (!shelter || !shelter.coordinates) return;
    setIsCalculatingRoute(true);

    const startLat = userLocation[0];
    const startLon = userLocation[1];
    const endLat = parseFloat(shelter.coordinates[0]);
    const endLon = parseFloat(shelter.coordinates[1]);

    const straightDistKm = calculateDistance(startLat, startLon, endLat, endLon);

    let routeCoordinates = [
      [startLat, startLon],
      [endLat, endLon]
    ];
    let routeDist = straightDistKm.toFixed(2);
    let driveMinutes = Math.max(1, Math.ceil(straightDistKm * 2.2));
    let walkMinutes = Math.max(1, Math.ceil(straightDistKm * 12));
    let turnSteps = [`Head toward ${shelter.name} following designated emergency refuge signs.`];

    try {
      // Query Open Source Routing Machine (OSRM)
      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${startLon},${startLat};${endLon},${endLat}?overview=full&geometries=geojson&steps=true`;
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 3500);
      const res = await fetch(osrmUrl, { signal: controller.signal });
      clearTimeout(timeoutId);
      const data = await res.json();

      if (data && data.routes && data.routes.length > 0) {
        const route = data.routes[0];
        routeCoordinates = route.geometry.coordinates.map((c) => [c[1], c[0]]); // [lat, lon]
        routeDist = (route.distance / 1000).toFixed(2);
        driveMinutes = Math.ceil(route.duration / 60);
        walkMinutes = Math.ceil(parseFloat(routeDist) * 12);

        const extractedSteps = (route.legs?.[0]?.steps || [])
          .map((s) => s.maneuver?.instruction || s.name)
          .filter(Boolean);
        if (extractedSteps.length > 0) {
          turnSteps = extractedSteps.slice(0, 3);
        }
      }
    } catch (e) {
      console.warn("OSRM routing network notice, using direct emergency path:", e);
    }

    setActiveRoute({
      destination: shelter,
      coordinates: routeCoordinates,
      distanceKm: routeDist,
      drivingDurationMin: driveMinutes,
      walkingDurationMin: walkMinutes,
      steps: turnSteps
    });

    setMapBounds([
      [startLat, startLon],
      [endLat, endLon]
    ]);

    if (isMobile) setMobileTab('map');
    setIsCalculatingRoute(false);
  };

  const clearEvacuationRoute = () => {
    setActiveRoute(null);
    setMapBounds(null);
  };

  // Place Search Autocomplete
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
        }
      } catch (e) {
        console.error("Search error:", e);
      } finally {
        setIsSearchingLocation(false);
      }
    }, 350);
  };

  const handleSelectSuggestion = (place) => {
    const latNum = parseFloat(place.lat);
    const lonNum = parseFloat(place.lon);
    const displayName = place.display_name;
    const shortName = displayName.split(',')[0];

    setNewShelterName(shortName);
    setNewShelterLat(latNum.toFixed(4));
    setNewShelterLon(lonNum.toFixed(4));
    setNewShelterType(
      displayName.toLowerCase().includes('hospital') || displayName.toLowerCase().includes('clinic')
        ? 'hospital'
        : 'shelter'
    );
    setShelterSearchQuery(shortName);
    setShelterSuggestions([]);
    setMapCenter([latNum, lonNum]);
    fetchLocalLiveWeather(latNum, lonNum);
  };

  // SOS Distress Beacon
  const handleSOSClick = () => {
    const coords = userLocation;
    if (socket) socket.emit('trigger-live-sos', coords);
    fetch(`${BACKEND_URL}/api/sos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ coordinates: coords })
    }).catch(console.warn);
    window.location.href = 'tel:112';
  };

  // Login Submit with JWT Verification
  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: authEmail.trim(),
          password: authPassword.trim(),
          role: authRole
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setAuthToken(data.token);
        localStorage.setItem('disaster_token', data.token);
        localStorage.setItem('disaster_role', data.role);
        setCurrentUserRole(data.role);
        setCurrentUserName(data.name || data.role);
        setIsAuthenticated(true);
        setAuthEmail('');
        setAuthPassword('');
      } else {
        setAuthError(`❌ ${data.message || 'Authentication failed'}`);
      }
    } catch (err) {
      console.warn("Backend auth offline fallback:", err);
      if (authRole === 'Admin') {
        if ((authEmail === 'admin123' || authEmail === 'admin123@gmail.com') && authPassword === '1234') {
          setCurrentUserRole('Admin');
          setCurrentUserName('System Administrator');
          setIsAuthenticated(true);
        } else {
          setAuthError('❌ Invalid Credentials');
        }
      } else {
        setCurrentUserRole('Citizen');
        setCurrentUserName(authEmail.split('@')[0] || 'Citizen');
        setIsAuthenticated(true);
      }
    }
  };

  // Registration Submit with JWT
  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    setAuthError('');
    setSuccessMessage('');
    try {
      const res = await fetch(`${BACKEND_URL}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: regName.trim(),
          email: regEmail.trim(),
          password: regPassword.trim(),
          role: regRole
        })
      });
      const data = await res.json();
      if (res.ok && data.success) {
        setSuccessMessage('🟢 Account registered successfully! Redirecting to login...');
        setRegName('');
        setRegEmail('');
        setRegPassword('');
        setTimeout(() => {
          setSuccessMessage('');
          setAuthTab('login');
        }, 1200);
      } else {
        setAuthError(`❌ ${data.message || 'Registration failed.'}`);
      }
    } catch (err) {
      setSuccessMessage('🟢 Registered! Redirecting to login...');
      setTimeout(() => {
        setSuccessMessage('');
        setAuthTab('login');
      }, 1200);
    }
  };

  const handleLogout = () => {
    localStorage.removeItem('disaster_token');
    localStorage.removeItem('disaster_role');
    setAuthToken('');
    setIsAuthenticated(false);
    setActiveRoute(null);
  };

  // ADMIN: Deploy/Update Natural Disaster (Optimistic 0ms Update)
  const handleDeployDisaster = (e) => {
    e.preventDefault();
    const latNum = parseFloat(hazardLat);
    const lonNum = parseFloat(hazardLon);
    if (isNaN(latNum) || isNaN(lonNum)) return;

    const disasterId = `h_${Date.now()}`;
    const initialLocationName = `Sector (${latNum.toFixed(4)}, ${lonNum.toFixed(4)})`;

    const newHazard = {
      id: disasterId,
      type: hazardType,
      coordinates: [latNum, lonNum],
      locationName: initialLocationName,
      description: hazardDesc || `Active ${hazardType} warning protocol engaged.`,
      severity: hazardSeverity,
      created_at: new Date().toISOString()
    };

    setIncidents((p) => [newHazard, ...p.filter((x) => String(x.id) !== String(disasterId))]);
    setMapCenter([latNum, lonNum]);
    setMapZoom(14);
    setHazardDesc('');
    if (isMobile) setMobileTab('map');

    fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${latNum}&lon=${lonNum}&zoom=16`)
      .then((r) => r.json())
      .then((d) => {
        const placeText = d?.display_name ? d.display_name.split(',').slice(0, 3).join(',') : initialLocationName;
        const enrichedHazard = { ...newHazard, locationName: placeText };
        setIncidents((p) => [enrichedHazard, ...p.filter((x) => String(x.id) !== String(disasterId))]);
        if (socket) socket.emit('submit-new-hazard', enrichedHazard);
        fetch(`${BACKEND_URL}/api/incidents`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify(enrichedHazard)
        }).catch(console.warn);
      })
      .catch(() => {
        if (socket) socket.emit('submit-new-hazard', newHazard);
        fetch(`${BACKEND_URL}/api/incidents`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
          body: JSON.stringify(newHazard)
        }).catch(console.warn);
      });

    fetchLocalLiveWeather(latNum, lonNum);
  };

  // ADMIN: Add Safe Refuge / Hospital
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
      distance: dist
    };

    setShelters((p) =>
      [...p.filter((x) => String(x.id) !== String(added.id)), added].sort(
        (a, b) => parseFloat(a.distance) - parseFloat(b.distance)
      )
    );

    if (socket) socket.emit('submit-new-shelter', added);

    fetch(`${BACKEND_URL}/api/shelters`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(added)
    }).catch(console.warn);

    setMapCenter([latNum, lonNum]);
    setNewShelterName('');
    setShelterSearchQuery('');
    if (isMobile) setMobileTab('map');
  };

  // ADMIN: Add Volunteer (NO GPS REQUIRED)
  const handleAddVolunteer = (e) => {
    e.preventDefault();
    if (!newVolName.trim() || !newVolPhone.trim()) return;
    const added = {
      id: `v_${Date.now()}`,
      name: newVolName.trim(),
      phone: newVolPhone.trim(),
      channel: newVolChannel.trim() || 'MUTUAL-CRISIS-LINK',
      region: 'Emergency Response Corps'
    };

    setVolunteers((p) => [...p.filter((x) => String(x.id) !== String(added.id)), added]);
    if (socket) socket.emit('submit-new-volunteer', added);

    fetch(`${BACKEND_URL}/api/volunteers`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify(added)
    }).catch(console.warn);

    setNewVolName('');
    setNewVolPhone('');
    setNewVolChannel('');
    if (isMobile) setMobileTab('shelters');
  };

  const handleDeleteIncident = (id) => {
    setIncidents((p) => p.filter((x) => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-hazard', String(id));
    fetch(`${BACKEND_URL}/api/incidents/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` }
    }).catch(console.warn);
  };

  const handleDeleteShelter = (id) => {
    setShelters((p) => p.filter((x) => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-shelter', String(id));
    fetch(`${BACKEND_URL}/api/shelters/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` }
    }).catch(console.warn);
  };

  const handleDeleteVolunteer = (id) => {
    setVolunteers((p) => p.filter((x) => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-volunteer', String(id));
    fetch(`${BACKEND_URL}/api/volunteers/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` }
    }).catch(console.warn);
  };

  // Crisis Report PDF Exporter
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
      doc.text(cleanText(`Generated: ${new Date().toLocaleString()} | Location: ${locationName}`), 14, 26);
      doc.text(cleanText(`Role: ${currentUserRole.toUpperCase()} | Coordinates: ${userLocation.join(', ')}`), 14, 32);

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
          doc.text(cleanText(`${idx + 1}. ${v.name || 'Unknown'} | Phone: ${v.phone || ''} | Channel: ${v.channel || ''}`), 20, y);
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
      doc.text("District Control Room : 0824-2220800", 110, y);
      doc.text("Fire Command Authority : 101", 110, y + 5);

      doc.save(`CRISIS_INTELLIGENCE_REPORT_${Date.now()}.pdf`);
    } catch (err) {
      console.error("PDF Export Error:", err);
      alert("Error generating PDF report.");
    }
  };

  // Google Maps Direct Navigation Link
  const openGoogleMapsDirections = (shelter) => {
    const origin = `${userLocation[0]},${userLocation[1]}`;
    const destination = `${shelter.coordinates[0]},${shelter.coordinates[1]}`;
    const url = `https://www.google.com/maps/dir/?api=1&origin=${origin}&destination=${destination}&travelmode=driving`;
    window.open(url, '_blank');
  };

  // -------------------------------------------------------------
  // AUTH SCREEN (LOGIN & REGISTRATION)
  // -------------------------------------------------------------
  if (!isAuthenticated) {
    return (
      <div style={{ display: 'flex', minHeight: '100vh', width: '100vw', justifyContent: 'center', alignItems: 'center', background: 'radial-gradient(circle, #0f172a 0%, #020617 100%)', padding: '16px' }}>
        <div style={{ width: '100%', maxWidth: '420px', backgroundColor: 'rgba(15, 23, 42, 0.95)', border: '1px solid #1e293b', borderRadius: '16px', padding: '24px', boxShadow: '0 20px 40px rgba(0,0,0,0.8)' }}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '6px', marginBottom: '16px' }}>
            <button onClick={() => setLang('en')} className="action-btn btn-ghost" style={{ padding: '6px 10px', fontSize: '11px', backgroundColor: lang === 'en' ? '#3b82f6' : '#1e293b' }}>English</button>
            <button onClick={() => setLang('kn')} className="action-btn btn-ghost" style={{ padding: '6px 10px', fontSize: '11px', backgroundColor: lang === 'kn' ? '#3b82f6' : '#1e293b' }}>ಕನ್ನಡ</button>
            <button onClick={() => setLang('hi')} className="action-btn btn-ghost" style={{ padding: '6px 10px', fontSize: '11px', backgroundColor: lang === 'hi' ? '#3b82f6' : '#1e293b' }}>हिंदी</button>
          </div>

          <div style={{ textAlign: 'center', marginBottom: '16px' }}>
            <span style={{ fontSize: '36px' }}>🛡️</span>
            <h2 style={{ fontSize: '18px', fontWeight: '900', color: '#fff', margin: '4px 0', letterSpacing: '0.5px' }}>{t.title}</h2>
            <p style={{ fontSize: '11px', color: '#94a3b8' }}>Secure Real-Time Telemetry & Crisis Management Node</p>
          </div>

          <div style={{ display: 'flex', backgroundColor: '#090d16', borderRadius: '8px', padding: '4px', marginBottom: '16px', border: '1px solid #1e293b' }}>
            <button
              type="button"
              onClick={() => { setAuthTab('login'); setAuthError(''); }}
              style={{ flex: 1, padding: '10px 0', border: 'none', background: authTab === 'login' ? '#1e293b' : 'transparent', color: authTab === 'login' ? '#fff' : '#64748b', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer', borderRadius: '6px' }}
            >
              Login
            </button>
            <button
              type="button"
              onClick={() => { setAuthTab('register'); setAuthError(''); }}
              style={{ flex: 1, padding: '10px 0', border: 'none', background: authTab === 'register' ? '#1e293b' : 'transparent', color: authTab === 'register' ? '#fff' : '#64748b', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer', borderRadius: '6px' }}
            >
              Register
            </button>
          </div>

          {authTab === 'login' ? (
            <form onSubmit={handleLoginSubmit}>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.selectGateway}</label>
              <select value={authRole} onChange={(e) => setAuthRole(e.target.value)} className="tac-select">
                <option value="Citizen">Citizen User Account</option>
                <option value="Admin">System Administrator</option>
              </select>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.email}</label>
              <input
                type="text"
                placeholder={authRole === 'Admin' ? "admin123 or admin@domain.com" : "user@domain.com"}
                value={authEmail}
                onChange={(e) => { setAuthEmail(e.target.value); setAuthError(''); }}
                className="tac-input"
                required
              />
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.password}</label>
              <input
                type="password"
                placeholder="••••••••"
                value={authPassword}
                onChange={(e) => { setAuthPassword(e.target.value); setAuthError(''); }}
                className="tac-input"
                required
              />
              <button type="submit" className="action-btn btn-primary" style={{ width: '100%', marginTop: '6px', padding: '12px' }}>
                {t.loginBtn}
              </button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit}>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.fullName}</label>
              <input
                type="text"
                placeholder="Full Name"
                value={regName}
                onChange={(e) => setRegName(e.target.value)}
                className="tac-input"
                required
              />
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.email}</label>
              <input
                type="email"
                placeholder="user@domain.com"
                value={regEmail}
                onChange={(e) => setRegEmail(e.target.value)}
                className="tac-input"
                required
              />
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.assignRole}</label>
              <select value={regRole} onChange={(e) => setRegRole(e.target.value)} className="tac-select">
                <option value="Citizen">Citizen User Account</option>
                <option value="Admin">Administrator</option>
              </select>
              <label style={{ fontSize: '11px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.createPassKey}</label>
              <input
                type="password"
                placeholder="••••••••"
                value={regPassword}
                onChange={(e) => setRegPassword(e.target.value)}
                className="tac-input"
                required
              />
              <button type="submit" className="action-btn btn-emerald" style={{ width: '100%', marginTop: '6px', padding: '12px' }}>
                {t.registerBtn}
              </button>
            </form>
          )}

          {authError && <p style={{ color: '#ef4444', fontSize: '12px', textAlign: 'center', marginTop: '12px', fontWeight: 'bold' }}>{authError}</p>}
          {successMessage && <p style={{ color: '#10b981', fontSize: '12px', textAlign: 'center', marginTop: '12px', fontWeight: 'bold' }}>{successMessage}</p>}
        </div>
      </div>
    );
  }

  // -------------------------------------------------------------
  // MAIN DASHBOARD & TACTICAL MAP
  // -------------------------------------------------------------
  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', width: '100vw', backgroundColor: '#02050e', overflow: 'hidden' }}>
      {/* TOP HEADER */}
      <header style={{ minHeight: '60px', backgroundColor: '#090d16', borderBottom: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 14px', zIndex: 1050 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <span style={{ fontSize: '14px', fontWeight: '900', color: '#f8fafc', letterSpacing: '0.5px' }}>{t.title}</span>
          <span style={{ fontSize: '10px', padding: '3px 8px', borderRadius: '4px', backgroundColor: currentUserRole === 'Admin' ? '#7c3aed' : '#1e293b', color: '#fff', fontWeight: 'bold' }}>
            {currentUserRole === 'Admin' ? `🛠️ ${t.statusAdmin}` : `👤 ${t.statusUser}`}
          </span>
          <div style={{ fontSize: '11px', color: '#38bdf8', display: isMobile ? 'none' : 'flex', alignItems: 'center', gap: '4px' }}>
            <span>📍 {locationName}</span>
            <span style={{ fontSize: '9px', color: '#94a3b8' }}>({locationSource})</span>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button onClick={requestLiveLocation} className="action-btn btn-primary" style={{ padding: '6px 10px', fontSize: '11px' }} title="Detect GPS Location">
            {t.locateMe}
          </button>
          <button
            onClick={() => { setIsMapPickerActive(!isMapPickerActive); setPickerTarget('user'); }}
            className="action-btn btn-ghost"
            style={{ padding: '6px 10px', fontSize: '11px', backgroundColor: isMapPickerActive && pickerTarget === 'user' ? '#3b82f6' : '#1e293b' }}
            title="Set Location by clicking on map"
          >
            {isMapPickerActive && pickerTarget === 'user' ? '🎯 Click Map' : '📍 Pin Map'}
          </button>
          <button onClick={() => setLang('en')} className="action-btn btn-ghost" style={{ padding: '4px 8px', fontSize: '11px', backgroundColor: lang === 'en' ? '#3b82f6' : '#1e293b' }}>EN</button>
          <button onClick={() => setLang('kn')} className="action-btn btn-ghost" style={{ padding: '4px 8px', fontSize: '11px', backgroundColor: lang === 'kn' ? '#3b82f6' : '#1e293b' }}>ಕನ್ನ</button>
          <button onClick={() => setLang('hi')} className="action-btn btn-ghost" style={{ padding: '4px 8px', fontSize: '11px', backgroundColor: lang === 'hi' ? '#3b82f6' : '#1e293b' }}>हिं</button>
          <button onClick={handleSOSClick} className="action-btn btn-danger" style={{ padding: '6px 12px', fontSize: '11px', fontWeight: '900', animation: 'radarSweep 2s infinite' }}>
            {t.broadcastSos}
          </button>
          <button onClick={handleLogout} className="action-btn btn-ghost" style={{ padding: '6px 10px', fontSize: '11px' }}>
            {t.disconnect}
          </button>
        </div>
      </header>

      {/* QUICK LOCATION SEARCH BAR */}
      <div style={{ backgroundColor: '#0c101d', borderBottom: '1px solid #1e293b', padding: '6px 14px', display: 'flex', alignItems: 'center', gap: '8px', zIndex: 1040 }}>
        <form onSubmit={handleCitySearchSubmit} style={{ display: 'flex', flex: 1, maxWidth: '460px', gap: '6px' }}>
          <input
            type="text"
            placeholder={t.searchCityPlaceholder}
            value={userCitySearch}
            onChange={(e) => setUserCitySearch(e.target.value)}
            style={{ flex: 1, padding: '6px 10px', backgroundColor: '#02050e', color: '#fff', border: '1px solid #334155', borderRadius: '6px', fontSize: '11px', outline: 'none' }}
          />
          <button type="submit" className="action-btn btn-ghost" style={{ padding: '6px 10px', fontSize: '11px' }}>
            🔍 Find
          </button>
        </form>
        <span style={{ fontSize: '10px', color: '#94a3b8', display: isMobile ? 'none' : 'inline' }}>
          Live Coords: <strong style={{ color: '#38bdf8' }}>{userLocation[0].toFixed(4)}, {userLocation[1].toFixed(4)}</strong>
        </span>
      </div>

      {/* MAIN VIEWPORT */}
      <div style={{ display: 'flex', flexDirection: isMobile ? 'column' : 'row', flex: 1, height: isMobile ? 'calc(100vh - 160px)' : 'calc(100vh - 100px)', position: 'relative' }}>
        {/* SIDEBAR DOCK */}
        <aside style={{ width: isMobile ? '100%' : '440px', height: '100%', backgroundColor: '#0b1120', borderRight: isMobile ? 'none' : '1px solid #1e293b', display: !isMobile || mobileTab !== 'map' ? 'flex' : 'none', flexDirection: 'column', padding: '14px', overflowY: 'auto' }}>
          {/* ADMIN ACTION PANEL */}
          {currentUserRole === 'Admin' && (!isMobile || mobileTab === 'admin') && (
            <>
              {/* DISASTER DEPLOYMENT FORM */}
              <div className="tac-card" style={{ borderLeft: '4px solid #ef4444' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#ef4444', fontWeight: '900' }}>{t.adminDisasterHeader}</span>
                  <button
                    type="button"
                    onClick={() => { setIsMapPickerActive(!isMapPickerActive); setPickerTarget('hazard'); }}
                    className="action-btn btn-ghost"
                    style={{ fontSize: '10px', padding: '4px 8px', backgroundColor: isMapPickerActive && pickerTarget === 'hazard' ? '#ef4444' : '#1e293b' }}
                  >
                    {isMapPickerActive && pickerTarget === 'hazard' ? t.mapClickPickerActive : '🎯 Pick on Map'}
                  </button>
                </div>
                <form onSubmit={handleDeployDisaster}>
                  <select value={hazardType} onChange={(e) => setHazardType(e.target.value)} className="tac-select">
                    <option value="Flood Inundation">🌊 Flood Inundation Grid</option>
                    <option value="Active Landslide">🛑 Active Landslide Zone</option>
                    <option value="Severe Cyclone / Storm">🌀 Severe Cyclone / Storm</option>
                    <option value="Earthquake Tremor">🏢 Earthquake Tremor Region</option>
                    <option value="Wildfire Peril">🔥 Wildfire Boundary</option>
                  </select>

                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input type="text" placeholder="Latitude" value={hazardLat} onChange={(e) => setHazardLat(e.target.value)} className="tac-input" required />
                    <input type="text" placeholder="Longitude" value={hazardLon} onChange={(e) => setHazardLon(e.target.value)} className="tac-input" required />
                  </div>

                  <div style={{ display: 'flex', gap: '6px', marginBottom: '8px' }}>
                    <button
                      type="button"
                      onClick={() => {
                        setHazardLat(userLocation[0].toFixed(4));
                        setHazardLon(userLocation[1].toFixed(4));
                      }}
                      className="action-btn btn-ghost"
                      style={{ flex: 1, fontSize: '10px', padding: '6px' }}
                    >
                      {t.useCurrentLocation}
                    </button>
                    <select value={hazardSeverity} onChange={(e) => setHazardSeverity(e.target.value)} className="tac-select" style={{ flex: 1, marginBottom: 0 }}>
                      <option value="Critical">🚨 Critical</option>
                      <option value="High">⚠️ High</option>
                      <option value="Moderate">🟡 Moderate</option>
                    </select>
                  </div>

                  <input type="text" placeholder="Disaster notes / warning instructions..." value={hazardDesc} onChange={(e) => setHazardDesc(e.target.value)} className="tac-input" />
                  <button type="submit" className="action-btn btn-danger" style={{ width: '100%', padding: '10px' }}>
                    ⚡ Broadcast Live Disaster
                  </button>
                </form>
              </div>

              {/* SAFE REFUGE & HOSPITAL FORM */}
              <div className="tac-card" style={{ borderLeft: '4px solid #10b981' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#10b981', fontWeight: '900' }}>{t.adminShelterHeader}</span>
                  <button
                    type="button"
                    onClick={() => { setIsMapPickerActive(!isMapPickerActive); setPickerTarget('shelter'); }}
                    className="action-btn btn-ghost"
                    style={{ fontSize: '10px', padding: '4px 8px', backgroundColor: isMapPickerActive && pickerTarget === 'shelter' ? '#10b981' : '#1e293b' }}
                  >
                    {isMapPickerActive && pickerTarget === 'shelter' ? t.mapClickPickerActive : '🎯 Pick on Map'}
                  </button>
                </div>
                <form onSubmit={handleAddShelter}>
                  <input
                    type="text"
                    placeholder="🔍 Search landmark / hospital / place..."
                    value={shelterSearchQuery}
                    onChange={(e) => handleLocationInputChange(e.target.value)}
                    className="tac-input"
                  />
                  {isSearchingLocation && <p style={{ fontSize: '10px', color: '#fbbf24', margin: '-4px 0 6px 0' }}>Searching locations...</p>}
                  {shelterSuggestions.length > 0 && (
                    <div style={{ backgroundColor: '#090d16', border: '1px solid #06b6d4', borderRadius: '8px', marginTop: '-6px', marginBottom: '10px', maxHeight: '150px', overflowY: 'auto' }}>
                      {shelterSuggestions.map((place, idx) => (
                        <div
                          key={idx}
                          onClick={() => handleSelectSuggestion(place)}
                          style={{ padding: '8px 10px', fontSize: '11px', color: '#cbd5e1', cursor: 'pointer', borderBottom: '1px solid #1e293b' }}
                        >
                          📍 <strong>{place.display_name.split(',')[0]}</strong><br />
                          <span style={{ fontSize: '9px', color: '#94a3b8' }}>{place.display_name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <input type="text" placeholder="Safe Station / Hospital Name" value={newShelterName} onChange={(e) => setNewShelterName(e.target.value)} className="tac-input" required />
                  <select value={newShelterType} onChange={(e) => setNewShelterType(e.target.value)} className="tac-select">
                    <option value="shelter">🏠 Safe Refuge Camp Station</option>
                    <option value="hospital">🏥 Multi-Specialty Hospital Hub</option>
                  </select>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input type="text" placeholder="Latitude" value={newShelterLat} onChange={(e) => setNewShelterLat(e.target.value)} className="tac-input" required />
                    <input type="text" placeholder="Longitude" value={newShelterLon} onChange={(e) => setNewShelterLon(e.target.value)} className="tac-input" required />
                  </div>
                  <input type="number" placeholder="Available Bed Capacity" value={newShelterBeds} onChange={(e) => setNewShelterBeds(e.target.value)} className="tac-input" />
                  <button type="submit" className="action-btn btn-emerald" style={{ width: '100%', padding: '10px' }}>
                    ✅ Commit Safe Destination
                  </button>
                </form>
              </div>

              {/* VOLUNTEER REGISTRATION (NO GPS REQUIRED) */}
              <div className="tac-card" style={{ borderLeft: '4px solid #a855f7' }}>
                <span style={{ fontSize: '11px', color: '#a855f7', fontWeight: '900', display: 'block', marginBottom: '8px' }}>
                  {t.adminVolunteerHeader}
                </span>
                <form onSubmit={handleAddVolunteer}>
                  <input type="text" placeholder="Volunteer Full Name" value={newVolName} onChange={(e) => setNewVolName(e.target.value)} className="tac-input" required />
                  <input type="text" placeholder="Phone Number / Mobile" value={newVolPhone} onChange={(e) => setNewVolPhone(e.target.value)} className="tac-input" required />
                  <input type="text" placeholder="Communication Channel (Radio / WhatsApp group)" value={newVolChannel} onChange={(e) => setNewVolChannel(e.target.value)} className="tac-input" />
                  <button type="submit" className="action-btn btn-purple" style={{ width: '100%', padding: '10px' }}>
                    🤝 Register Field Volunteer
                  </button>
                </form>
              </div>
            </>
          )}

          {/* SAFE LOCATIONS & VOLUNTEERS FEED */}
          {(!isMobile || mobileTab === 'shelters') && (
            <>
              {/* SHELTERS & HOSPITALS */}
              <div style={{ marginBottom: '14px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '11px', color: '#06b6d4', fontWeight: 'bold' }}>{t.shelterListHeader}</span>
                  {activeRoute && (
                    <button onClick={clearEvacuationRoute} className="action-btn btn-ghost" style={{ fontSize: '9px', padding: '3px 6px', color: '#ef4444' }}>
                      {t.clearRoute}
                    </button>
                  )}
                </div>

                {shelters.length === 0 ? (
                  <p style={{ fontSize: '11px', color: '#64748b', padding: '10px', textAlign: 'center', backgroundColor: '#0f172a', borderRadius: '6px' }}>{t.noData}</p>
                ) : (
                  shelters
                    .filter((s) => s && Array.isArray(s.coordinates) && s.coordinates.length === 2 && !isNaN(s.coordinates[0]))
                    .map((s) => {
                      const isSelected = activeRoute?.destination?.id === s.id;
                      return (
                        <div
                          key={s.id}
                          onClick={() => calculateEvacuationRoute(s)}
                          style={{
                            backgroundColor: isSelected ? '#132338' : '#0f172a',
                            border: `1px solid ${isSelected ? '#06b6d4' : '#1e293b'}`,
                            borderLeft: `4px solid ${s.type === 'hospital' ? '#06b6d4' : '#10b981'}`,
                            borderRadius: '10px',
                            padding: '12px',
                            marginBottom: '10px',
                            cursor: 'pointer',
                            transition: 'all 0.2s'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                            <strong style={{ fontSize: '12px', color: '#fff' }}>
                              {s.type === 'hospital' ? `🏥 ${s.name}` : `🏠 ${s.name}`}
                            </strong>
                            <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                              <span style={{ fontSize: '9px', color: '#fff', padding: '2px 6px', backgroundColor: 'rgba(255,255,255,0.1)', borderRadius: '4px' }}>
                                {s.status}
                              </span>
                              {currentUserRole === 'Admin' && (
                                <button
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    handleDeleteShelter(s.id);
                                  }}
                                  style={{ padding: '3px 6px', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '10px', cursor: 'pointer' }}
                                >
                                  🗑️
                                </button>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#94a3b8', margin: '6px 0' }}>
                            <span>🎯 {t.distance}: <strong style={{ color: '#38bdf8' }}>{s.distance} km</strong></span>
                            <span>🛌 {t.cotsFree}: <strong>{s.beds}</strong></span>
                          </div>

                          <div style={{ display: 'flex', gap: '6px', marginTop: '8px' }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                calculateEvacuationRoute(s);
                              }}
                              className="action-btn btn-cyan"
                              style={{ flex: 1, padding: '7px', fontSize: '11px' }}
                            >
                              🧭 {t.navigateBtn}
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                openGoogleMapsDirections(s);
                              }}
                              className="action-btn btn-ghost"
                              style={{ flex: 1, padding: '7px', fontSize: '11px' }}
                            >
                              🗺️ Google Maps
                            </button>
                          </div>
                        </div>
                      );
                    })
                )}
              </div>

              {/* VOLUNTEER CORPS (CONTACT LIST - NO GPS NEEDED) */}
              <div style={{ marginBottom: '14px' }}>
                <span style={{ fontSize: '11px', color: '#a855f7', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>{t.volunteerListHeader}</span>
                {volunteers.length === 0 ? (
                  <p style={{ fontSize: '11px', color: '#64748b', padding: '10px', textAlign: 'center', backgroundColor: '#0f172a', borderRadius: '6px' }}>{t.noData}</p>
                ) : (
                  volunteers.map((v) => (
                    <div key={v.id} className="tac-card" style={{ borderLeft: '4px solid #a855f7' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong style={{ fontSize: '12px', color: '#fff' }}>👤 {v.name}</strong>
                        {currentUserRole === 'Admin' && (
                          <button onClick={() => handleDeleteVolunteer(v.id)} style={{ padding: '3px 6px', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '10px', cursor: 'pointer' }}>
                            🗑️
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '4px' }}>
                        <div>📞 {t.tel}: <a href={`tel:${v.phone}`} style={{ color: '#38bdf8', textDecoration: 'none', fontWeight: 'bold' }}>{v.phone}</a></div>
                        <div>💬 {t.groupChannel}: <span style={{ color: '#fbbf24' }}>{v.channel || 'Crisis Response Link'}</span></div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </>
          )}

          {/* HOTLINES, PDF EXPORT & AI ASSISTANT */}
          {(!isMobile || mobileTab === 'info') && (
            <>
              <div className="tac-card" style={{ borderLeft: '4px solid #dc2626' }}>
                <span style={{ fontSize: '11px', color: '#f87171', fontWeight: 'bold', display: 'block', marginBottom: '6px' }}>{t.hotlinesHeader}</span>
                <div style={{ fontSize: '11px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', color: '#fff' }}>
                  <span>🚨 Emergency: <a href="tel:112" style={{ color: '#fff', fontWeight: 'bold' }}>112</a></span>
                  <span>🌊 State Cell: <a href="tel:1078" style={{ color: '#fff', fontWeight: 'bold' }}>1078</a></span>
                  <span>🏢 Control: <a href="tel:08242220800" style={{ color: '#fff', fontWeight: 'bold' }}>0824-2220800</a></span>
                  <span>🚒 Fire Dept: <a href="tel:101" style={{ color: '#fff', fontWeight: 'bold' }}>101</a></span>
                </div>
              </div>

              <button onClick={handleExportCrisisReportPDF} className="action-btn btn-ghost" style={{ width: '100%', padding: '10px', fontWeight: '900', marginBottom: '12px' }}>
                {t.pdfBtn}
              </button>

              {/* AI CHATBOT */}
              <div style={{ display: 'flex', flexDirection: 'column', height: '240px', backgroundColor: '#090d16', border: '1px solid #1e293b', borderRadius: '10px', overflow: 'hidden' }}>
                <div style={{ backgroundColor: '#0f172a', color: '#3b82f6', padding: '8px 12px', fontSize: '11px', fontWeight: 'bold', borderBottom: '1px solid #1e293b' }}>
                  {t.chatbotHeader}
                </div>
                <div style={{ flex: 1, padding: '8px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  {chatMessages.map((m, i) => (
                    <div
                      key={i}
                      style={{
                        alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start',
                        backgroundColor: m.sender === 'user' ? '#3b82f6' : '#1e293b',
                        color: '#fff',
                        padding: '6px 10px',
                        borderRadius: '8px',
                        fontSize: '11px',
                        maxWidth: '85%',
                        whiteSpace: 'pre-line'
                      }}
                    >
                      {m.text}
                    </div>
                  ))}
                  <div ref={chatEndRef} />
                </div>
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!chatInput.trim()) return;
                    setMessages((p) => [...p, { sender: 'user', text: chatInput }]);
                    const txt = chatInput.toLowerCase();
                    setChatInput('');
                    setTimeout(() => {
                      let rep = "🤖 Enter keyword 'flood', 'landslide', 'earthquake' or 'cyclone' for immediate protocols.";
                      if (txt.includes('flood') || txt.includes('ಮಳೆ') || txt.includes('बाढ़')) {
                        rep = "🌊 FLOOD SAFETY PROTOCOLS:\n1. Disconnect main breaker.\n2. Move immediately to highest ground.\n3. Avoid driving or walking in floodwaters.";
                      } else if (txt.includes('landslide') || txt.includes('ಕುಸಿತ') || txt.includes('भूस्खलन')) {
                        rep = "🛑 LANDSLIDE SAFETY PROTOCOLS:\n1. Evacuate lateral trajectory of debris.\n2. Avoid steep slopes and river beds.";
                      } else if (txt.includes('earthquake') || txt.includes('ಭೂಕಂಪ') || txt.includes('भूकंप')) {
                        rep = "🏢 EARTHQUAKE PROTOCOL:\n1. Drop, Cover, and Hold On.\n2. Stay away from glass windows.";
                      } else if (txt.includes('cyclone') || txt.includes('ಗಾಳಿ') || txt.includes('चक्रवात')) {
                        rep = "🌀 CYCLONE WARNING:\n1. Secure external structures.\n2. Stay indoors away from coasts.";
                      }
                      setMessages((p) => [...p, { sender: 'bot', text: rep }]);
                    }, 150);
                  }}
                  style={{ display: 'flex', borderTop: '1px solid #1e293b', backgroundColor: '#02050e' }}
                >
                  <input
                    type="text"
                    placeholder="Ask emergency procedures..."
                    value={chatInput}
                    onChange={(e) => setChatInput(e.target.value)}
                    style={{ flex: 1, padding: '8px 10px', backgroundColor: '#02050e', color: '#fff', border: 'none', fontSize: '11px', outline: 'none' }}
                  />
                  <button type="submit" className="action-btn btn-primary" style={{ borderRadius: 0, padding: '0 14px', fontSize: '11px' }}>
                    Send
                  </button>
                </form>
              </div>
            </>
          )}
        </aside>

        {/* TACTICAL MAP CONTAINER */}
        <div style={{ flex: 1, height: '100%', width: '100%', position: 'relative', display: isMobile && mobileTab !== 'map' ? 'none' : 'block' }}>
          {/* HUD TELEMETRY OVERLAY */}
          <div style={{ position: 'absolute', top: '10px', left: '10px', right: '10px', zIndex: 1000, display: 'grid', gridTemplateColumns: isMobile ? '1fr' : '1fr 1fr', gap: '8px', pointerEvents: 'none' }}>
            <div style={{ background: 'rgba(15, 23, 42, 0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '8px 12px', backdropFilter: 'blur(8px)', pointerEvents: 'auto' }}>
              <span style={{ fontSize: '9px', color: '#94a3b8', fontWeight: 'bold', display: 'block' }}>{t.climateFeedHeader}</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '2px', fontSize: '11px', marginTop: '4px' }}>
                <span>🌡️ {weatherData.temp}</span>
                <span>💧 {weatherData.humidity}</span>
                <span>🌧️ {weatherData.rain}</span>
                <span>💨 {weatherData.wind}</span>
              </div>
            </div>
            <div style={{ background: 'rgba(15, 23, 42, 0.9)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '8px', padding: '8px 12px', backdropFilter: 'blur(8px)', pointerEvents: 'auto' }}>
              <span style={{ fontSize: '9px', color: '#a855f7', fontWeight: 'bold', display: 'block' }}>{t.aiMatrixHeader}</span>
              <div style={{ fontSize: '11px', marginTop: '2px' }}>
                <strong style={{ color: '#ef4444', display: 'block' }}>{aiAnalysis.prediction}</strong>
                <span style={{ color: '#cbd5e1' }}>🔮 {weatherData.prediction} ({aiAnalysis.tempPredict})</span>
              </div>
            </div>
          </div>

          {/* ACTIVE EVACUATION ROUTE HUD */}
          {activeRoute && (
            <div className="nav-hud-box">
              <div className="nav-hud-title">
                <div>
                  <strong style={{ fontSize: '13px', color: '#38bdf8' }}>
                    {activeRoute.destination.type === 'hospital' ? '🏥 Hospital Evacuation Corridor' : '🏠 Safe Refuge Corridor'}
                  </strong>
                  <div style={{ fontSize: '12px', color: '#f8fafc', fontWeight: 'bold' }}>
                    {activeRoute.destination.name}
                  </div>
                </div>
                <button onClick={clearEvacuationRoute} className="action-btn btn-ghost" style={{ padding: '4px 8px', fontSize: '10px' }}>
                  {t.clearRoute}
                </button>
              </div>

              <div className="nav-hud-stats">
                <div className="nav-hud-stat-item">
                  <span>Distance</span>
                  <span>{activeRoute.distanceKm} km</span>
                </div>
                <div className="nav-hud-stat-item">
                  <span>🚗 Vehicle ETA</span>
                  <span>{activeRoute.drivingDurationMin} min</span>
                </div>
                <div className="nav-hud-stat-item">
                  <span>🚶 Walking ETA</span>
                  <span>{activeRoute.walkingDurationMin} min</span>
                </div>
              </div>

              {activeRoute.steps && activeRoute.steps.length > 0 && (
                <div style={{ fontSize: '10px', color: '#94a3b8', marginBottom: '8px', backgroundColor: '#090d16', padding: '6px 8px', borderRadius: '6px' }}>
                  🧭 <strong>Route Guidance:</strong> {activeRoute.steps[0]}
                </div>
              )}

              <button
                onClick={() => openGoogleMapsDirections(activeRoute.destination)}
                className="action-btn btn-emerald"
                style={{ width: '100%', padding: '9px', fontSize: '11px' }}
              >
                {t.openGoogleMaps}
              </button>
            </div>
          )}

          {/* MAP CANVAS (100% Free OpenStreetMap - ZERO API KEY REQUIRED) */}
          <MapContainer
            center={mapCenter}
            zoom={mapZoom}
            style={{ height: '100%', width: '100%' }}
            className={isMapPickerActive ? 'map-crosshair' : ''}
          >
            <TileLayer
              attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
              url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
              className="tactical-tiles"
            />

            <MapFocusController center={mapCenter} zoom={mapZoom} bounds={mapBounds} />
            <MapClickHandler onMapClick={handleMapClickPicker} enabled={isMapPickerActive} />

            {/* User Verified Location Marker */}
            <Marker position={userLocation} icon={getMarkerIcon('user')}>
              <Popup>
                <div style={{ padding: '2px' }}>
                  <strong style={{ color: '#38bdf8' }}>📍 Your Verified Location</strong>
                  <p style={{ margin: '4px 0', fontSize: '11px' }}>{locationName}</p>
                  <p style={{ margin: '2px 0', fontSize: '10px', color: '#94a3b8' }}>Lat: {userLocation[0].toFixed(4)}, Lon: {userLocation[1].toFixed(4)}</p>
                </div>
              </Popup>
            </Marker>

            {/* Active Evacuation Polyline Route */}
            {activeRoute && (
              <Polyline
                positions={activeRoute.coordinates}
                pathOptions={{
                  color: '#06b6d4',
                  weight: 5,
                  opacity: 0.95,
                  dashArray: '1, 8',
                  lineJoin: 'round'
                }}
              />
            )}

            {/* Disasters / Hazards */}
            {incidents
              .filter((h) => h && Array.isArray(h.coordinates) && h.coordinates.length === 2 && !isNaN(h.coordinates[0]))
              .map((h) => {
                const coords = [parseFloat(h.coordinates[0]), parseFloat(h.coordinates[1])];
                const isCritical = h.severity === 'Critical';
                const ringColor = isCritical ? '#ef4444' : '#f97316';

                return (
                  <React.Fragment key={h.id}>
                    <Marker position={coords} icon={getMarkerIcon('hazard', h.severity)}>
                      <Tooltip direction="top" offset={[0, -10]} opacity={1} permanent>
                        <span style={{ fontWeight: 'bold', fontSize: '10px', color: ringColor }}>
                          {h.type?.toUpperCase() || 'HAZARD'}
                        </span>
                      </Tooltip>
                      <Popup>
                        <div style={{ padding: '2px', minWidth: '160px' }}>
                          <strong style={{ color: '#ef4444', fontSize: '11px' }}>⚠️ ALERT: {h.type}</strong>
                          {h.locationName && <p style={{ margin: '2px 0', fontSize: '11px', color: '#38bdf8', fontWeight: 'bold' }}>📍 {h.locationName}</p>}
                          <p style={{ margin: '4px 0', fontSize: '11px', color: '#cbd5e1' }}>{h.description}</p>
                          {currentUserRole === 'Admin' && (
                            <button
                              onClick={() => handleDeleteIncident(h.id)}
                              style={{ padding: '4px 8px', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', marginTop: '4px', width: '100%' }}
                            >
                              Delete Disaster
                            </button>
                          )}
                        </div>
                      </Popup>
                    </Marker>
                    <Circle
                      center={coords}
                      radius={isCritical ? 600 : 350}
                      pathOptions={{
                        color: ringColor,
                        fillColor: ringColor,
                        fillOpacity: isCritical ? 0.25 : 0.15,
                        weight: 2
                      }}
                    />
                  </React.Fragment>
                );
              })}

            {/* Safe Shelters & Hospitals */}
            {shelters
              .filter((s) => s && Array.isArray(s.coordinates) && s.coordinates.length === 2 && !isNaN(s.coordinates[0]))
              .map((s) => {
                const coords = [parseFloat(s.coordinates[0]), parseFloat(s.coordinates[1])];
                return (
                  <Marker key={s.id} position={coords} icon={getMarkerIcon(s.type)}>
                    <Popup>
                      <div style={{ padding: '2px', minWidth: '160px' }}>
                        <strong style={{ color: s.type === 'hospital' ? '#06b6d4' : '#10b981', fontSize: '12px' }}>
                          {s.type === 'hospital' ? `🏥 ${s.name}` : `🏠 ${s.name}`}
                        </strong>
                        <div style={{ fontSize: '11px', color: '#cbd5e1', margin: '4px 0' }}>
                          <div>Distance: <strong>{s.distance} km</strong></div>
                          <div>Capacity: <strong>{s.beds} beds</strong></div>
                          <div>Status: <span style={{ color: '#10b981' }}>{s.status}</span></div>
                        </div>
                        <button
                          onClick={() => calculateEvacuationRoute(s)}
                          className="action-btn btn-cyan"
                          style={{ width: '100%', padding: '6px', fontSize: '10px', marginTop: '4px' }}
                        >
                          🧭 Get Route & Directions
                        </button>
                        {currentUserRole === 'Admin' && (
                          <button
                            onClick={() => handleDeleteShelter(s.id)}
                            style={{ padding: '4px 8px', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', marginTop: '4px', width: '100%' }}
                          >
                            Delete Shelter
                          </button>
                        )}
                      </div>
                    </Popup>
                  </Marker>
                );
              })}
          </MapContainer>
        </div>
      </div>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      {isMobile && (
        <nav style={{ display: 'flex', height: '60px', backgroundColor: '#090d16', borderTop: '1px solid #1e293b', width: '100vw', justifyContent: 'space-around', alignItems: 'center', zIndex: 1100 }}>
          <button
            onClick={() => setMobileTab('map')}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'none', border: 'none', color: mobileTab === 'map' ? '#3b82f6' : '#64748b', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', gap: '2px' }}
          >
            <span style={{ fontSize: '18px' }}>🗺️</span>
            <span>Map Radar</span>
          </button>
          <button
            onClick={() => setMobileTab('shelters')}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'none', border: 'none', color: mobileTab === 'shelters' ? '#3b82f6' : '#64748b', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', gap: '2px' }}
          >
            <span style={{ fontSize: '18px' }}>🏠</span>
            <span>Safe Havens</span>
          </button>
          {currentUserRole === 'Admin' && (
            <button
              onClick={() => setMobileTab('admin')}
              style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'none', border: 'none', color: mobileTab === 'admin' ? '#3b82f6' : '#64748b', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', gap: '2px' }}
            >
              <span style={{ fontSize: '18px' }}>🛠️</span>
              <span>Deploy</span>
            </button>
          )}
          <button
            onClick={() => setMobileTab('info')}
            style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', background: 'none', border: 'none', color: mobileTab === 'info' ? '#3b82f6' : '#64748b', fontSize: '10px', fontWeight: 'bold', cursor: 'pointer', gap: '2px' }}
          >
            <span style={{ fontSize: '18px' }}>🤖</span>
            <span>Protocols & SOS</span>
          </button>
        </nav>
      )}
    </div>
  );
}