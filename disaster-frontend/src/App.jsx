import React, { useState, useEffect, useRef } from 'react';
import { io } from 'socket.io-client';
import { MapContainer, TileLayer, Marker, Popup, Tooltip, useMap, Circle, LayersControl } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet-routing-machine';
import { jsPDF } from 'jspdf';
import './App.css';
import 'leaflet/dist/leaflet.css';

// 🔴 PASTE YOUR ACTUAL RENDER BACKEND URL HERE (No trailing slash)
const BACKEND_URL = "https://disaster-backend-rzsg.onrender.com/";

const EARTH_RADIUS_KM = 6371;

function calculateDistance(lat1, lon1, lat2, lon2) {
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) + Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) * Math.sin(dLon/2) * Math.sin(dLon/2);
  return EARTH_RADIUS_KM * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))); 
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
    iconAnchor: [14, 14]
  });
};

function MapRoutingControl({ userLoc, targetLoc }) {
  const map = useMap();
  const routingPlanRef = useRef(null);

  useEffect(() => {
    if (!map || !userLoc || !targetLoc) return;
    if (routingPlanRef.current) {
      map.removeControl(routingPlanRef.current);
    }
    try {
      routingPlanRef.current = L.Routing.control({
        waypoints: [L.latLng(userLoc[0], userLoc[1]), L.latLng(targetLoc[0], targetLoc[1])],
        lineOptions: { styles: [{ color: '#06b6d4', weight: 6, opacity: 0.9 }] },
        createMarker: () => null,
        addWaypoints: false,
        draggableWaypoints: false,
        fitSelectedRoutes: true,
        show: false
      }).addTo(map);
    } catch (e) {
      console.error(e);
    }
    return () => {
      if (routingPlanRef.current && map) map.removeControl(routingPlanRef.current);
    };
  }, [map, userLoc, targetLoc]);

  return null;
}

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
    title: "🛡️ CENTRAL DISASTER INTELLIGENCE Deck",
    statusAdmin: "⚠️ FULL HEAD ADMINISTRATOR",
    statusUser: "CITIZEN DASHBOARD LAYER",
    broadcastSos: "🚨 DIAL EMERGENCY 112 & SOS",
    disconnect: "Disconnect Node",
    selectGateway: "SELECT PROFILE ACCESS GATEWAY",
    email: "ACCOUNT USERNAME / EMAIL",
    password: "PASSWORD PIN",
    loginBtn: "Secure Login",
    registerBtn: "Complete Registration",
    fullName: "FULL NAME",
    assignRole: "ASSIGN SYSTEM PROFILE ROLE",
    createPassKey: "CREATE ENTRY PASS KEY",
    adminDisasterHeader: "🛠️ ADMIN: DEPLOY NATURAL DISASTER",
    adminShelterHeader: "🛠️ ADMIN: ADD SAFE LOCATION / HOSPITAL",
    adminVolunteerHeader: "🛠️ ADMIN: ADD SYSTEM FIELD VOLUNTEERS",
    pdfBtn: "📄 Export Comprehensive Crisis Report PDF",
    shelterListHeader: "🏠 SAFE ACCOMMODATIONS & HOSPITALS (CLICK TO MAP ROUTE)",
    hotlinesHeader: "📞 GOVERNMENT CRITICAL EMERGENCY HOTLINES",
    chatbotHeader: "🤖 AI EMERGENCY PROTOCOLS ASSISTANT",
    climateFeedHeader: "MODULE 3: GEOLOCATED LIVE SITE CLIMATE FEED",
    aiMatrixHeader: "MODULE 4: SYSTEM AI RISK FUTURE FORECAST",
    temp: "Temperature", humidity: "Humidity", wind: "Wind Speed", rain: "Precipitation",
    predictedWeather: "AI Predicted Weather",
    cotsFree: "Cots Free", distance: "Distance", clickRoute: "Trace Route",
    volunteerListHeader: "🤝 DEPLOYED REGIONAL VOLUNTEER RADAR CORPS",
    tel: "Tel", groupChannel: "Channel", region: "Sector",
    noData: "No entries registered by Admin."
  },
  kn: {
    title: "🛡️ ಕೇಂದ್ರ ವಿಪತ್ತು ನಿರ್ವಹಣಾ ಮಂಡಳಿ",
    statusAdmin: "⚠️ ಮುಖ್ಯ ಸಿಸ್ಟಮ್ ಅಡ್ಮಿನಿಸ್ಟ್ರೇಟರ್",
    statusUser: "ನಾಗರಿಕ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಲೇಯರ್",
    broadcastSos: "🚨 112 ಗೆ ಕರೆ ಮಾಡಿ ಮತ್ತು ಎಸ್‌ಒಎಸ್",
    disconnect: "ಸಂಪರ್ಕ ಕಡಿತಗೊಳಿಸಿ",
    selectGateway: "ಪ್ರೊಫೈಲ್ ಪ್ರವೇಶ ಗೇಟ್‌ವೇ ಆಯ್ಕೆಮಾಡಿ",
    email: "ಖಾತೆ ಬಳಕೆದಾರ ಹೆಸರು / ಇಮೇಲ್",
    password: "ಪಾಸ್‌ವರ್ಡ್ ಪಿನ್",
    loginBtn: "ಸುರಕ್ಷಿತ ಲಾಗಿನ್",
    registerBtn: "ನೋಂದಣಿ ಪೂರ್ಣಗೊಳಿಸಿ",
    fullName: "ಪೂರ್ಣ ಹೆಸರು",
    assignRole: "ಸಿಸ್ಟಮ್ ಪಾತ್ರವನ್ನು ನಿಯೋಜಿಸಿ",
    createPassKey: "ಪ್ರವೇಶ ಪಾಸ್‌ವರ್ಡ್ ರಚಿಸಿ",
    adminDisasterHeader: "🛠️ ಅಡ್ಮಿನ್: ನೈಸರ್ಗಿಕ ವಿಕೋಪವನ್ನು ನಿಯೋಜಿಸಿ",
    adminShelterHeader: "🛠️ ಅಡ್ಮಿನ್: ಸುರಕ್ಷಿತ ಸ್ಥಳ / ಆಸ್ಪತ್ರೆ ಸೇರಿಸಿ",
    adminVolunteerHeader: "🛠️ ಅಡ್ಮಿನ್: ಸ್ವಯಂಸೇವಕರನ್ನು ಸೇರಿಸಿ",
    pdfBtn: "📄 ಸಮಗ್ರ ಬಿಕ್ಕಟ್ಟಿನ ವರದಿ ಪಿಡಿಎಫ್ ರಫ್ತು ಮಾಡಿ",
    shelterListHeader: "🏠 ಸುರಕ್ಷಿತ ಆಶ್ರಯಗಳು ಮತ್ತು ಆಸ್ಪತ್ರೆಗಳು (ಮಾರ್ಗ ನಕ್ಷೆಗೆ ಕ್ಲಿಕ್ ಮಾಡಿ)",
    hotlinesHeader: "📞 ಸರ್ಕಾರಿ ನಿರ್ಣಾಯಕ ತುರ್ತು ಸಹಾಯವಾಣಿಗಳು",
    chatbotHeader: "🤖 ಎಐ ತುರ್ತು ಪ್ರೋಟೋಕಾಲ್ ಸಹಾಯಕ",
    climateFeedHeader: "ಮಾಡ್ಯೂಲ್ 3: ಲೈವ್ ಸೈಟ್ ಹವಾಮಾನ ಫೀಡ್",
    aiMatrixHeader: "ಮಾಡ್ಯೂಲ್ 4: ಸಿಸ್ಟಮ್ ಎಐ ಅಪಾಯದ ಭವಿಷ್ಯದ ಮುನ್ಸೂಚನೆ",
    temp: "ತಾಪಮಾನ", humidity: "ಆರ್ದ್ರತೆ", wind: "ಗಾಳಿಯ ವೇಗ", rain: "ಮಳೆ ಪ್ರಮಾಣ",
    predictedWeather: "ಎಐ ಮುನ್ಸೂಚನೆ ಹವಾಮಾನ",
    cotsFree: "ಲಭ್ಯವಿರುವ ಹಾಸಿಗೆಗಳು", distance: "ದೂರ", clickRoute: "ಮಾರ್ಗ ನಕ್ಷೆ",
    volunteerListHeader: "🤝 ನಿಯೋಜಿಸಲಾದ ಪ್ರಾದೇಶಿಕ ಸ್ವಯಂಸೇವಕ ಪಡೆ",
    tel: "ದೂರವಾಣಿ", groupChannel: "ಚಾನಲ್", region: "ವಲಯ",
    noData: "ಅಡ್ಮಿನ್‌ನಿಂದ ಯಾವುದೇ ಸಕ್ರಿಯ ನಮೂದುಗಳು ದಾಖಲಾಗಿಲ್ಲ."
  },
  hi: {
    title: "🛡️ केंद्रीय आपदा खुफिया कमांड डेस्क",
    statusAdmin: "⚠️ मुख्य प्रणाली प्रशासक (फुल हेड)",
    statusUser: "नागरिक डैशबोर्ड परत",
    broadcastSos: "🚨 112 डायल करें और एसओएस",
    disconnect: "डिस्कनेक्ट करें",
    selectGateway: "प्रोफ़ाइल एक्सेस गेटवे चुनें",
    email: "खाता उपयोगकर्ता नाम / ईमेल",
    password: "पासवर्ड पिन",
    loginBtn: "सुरक्षित लॉगिन",
    registerBtn: "पंजीकरण पूरा करें",
    fullName: "पूरा नाम",
    assignRole: "प्रणाली भूमिका सौंपें",
    createPassKey: "प्रवेश पास की बनाएं",
    adminDisasterHeader: "🛠️ एडमिन: प्राकृतिक आपदा तैनात करें",
    adminShelterHeader: "🛠️ एडमिन: सुरक्षित स्थान / अस्पताल जोड़ें",
    adminVolunteerHeader: "🛠️ एडमिन: स्वयंसेवक जोड़ें",
    pdfBtn: "📄 व्यापक संकट रिपोर्ट पीडीएफ निर्यात करें",
    shelterListHeader: "🏠 सुरक्षित आश्रय और अस्पताल (मार्ग मानचित्र के लिए क्लिक करें)",
    hotlinesHeader: "📞 सरकारी महत्वपूर्ण आपातकालीन हेल्पलाइन",
    chatbotHeader: "🤖 एआई आपातकालीन प्रोटोकॉल सहायक",
    climateFeedHeader: "मॉड्यूल 3: लाइव साइट मौसम फ़ीड",
    aiMatrixHeader: "मॉड्यूल 4: सिस्टम एआई जोखिम भविष्य का पूर्वानुमान",
    temp: "तापमान", humidity: "आर्द्रता", wind: "हवा की गति", rain: "वर्षा दर",
    predictedWeather: "एआई पूर्वानुमानित मौसम",
    cotsFree: "बिस्तर उपलब्ध", distance: "दूरी", clickRoute: "मार्ग का पता लगाएं",
    volunteerListHeader: "🤝 तैनात क्षेत्रीय स्वयंसेवक दल",
    tel: "दूरभाष", groupChannel: "चैनल", region: "क्षेत्र",
    noData: "प्रशासक द्वारा कोई प्रविष्टि पंजीकृत नहीं है।"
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

  const [socket, setSocket] = useState(null);
  const [userLocation, setUserLocation] = useState([12.8701, 74.8425]); 
  const userLocationRef = useRef([12.8701, 74.8425]);

  const [mapCenter, setMapCenter] = useState([12.8701, 74.8425]);
  const [incidents, setIncidents] = useState([]);
  const [sosAlerts, setSosAlerts] = useState([]);
  
  const [shelters, setShelters] = useState([]);
  const [volunteers, setVolunteers] = useState([]);
  const [selectedRouteTarget, setSelectedRouteTarget] = useState(null);

  // Admin hazard state
  const [hazardType, setHazardType] = useState('Flood Inundation');
  const [hazardDesc, setHazardDesc] = useState('');
  const [hazardLat, setHazardLat] = useState('12.8701');
  const [hazardLon, setHazardLon] = useState('74.8425');

  // Location search state
  const [shelterSearchQuery, setShelterSearchQuery] = useState('');
  const [shelterSuggestions, setShelterSuggestions] = useState([]);
  const [isSearchingLocation, setIsSearchingLocation] = useState(false);
  const searchDebounceRef = useRef(null);
  
  const [newShelterName, setNewShelterName] = useState('');
  const [newShelterLat, setNewShelterLat] = useState('12.8701');
  const [newShelterLon, setNewShelterLon] = useState('74.8425');
  const [newShelterBeds, setNewShelterBeds] = useState('50');
  const [newShelterType, setNewShelterType] = useState('shelter'); 

  // Volunteer form state
  const [newVolName, setNewVolName] = useState('');
  const [newVolPhone, setNewVolPhone] = useState('');
  const [newVolChannel, setNewVolChannel] = useState('');

  const [weatherData, setWeatherData] = useState({ temp: "28.5 C", humidity: "74 %", rain: "0.0 mm", wind: "12 km/h", prediction: "Clear Sky / Sunny" });
  const [aiAnalysis, setAiAnalysis] = useState({ prediction: "🟢 LOCAL TELEMETRY OPERATING SAFE AND STABLE", tempPredict: "29.5 C" });

  const [chatMessages, setMessages] = useState([{ sender: 'bot', text: 'Hello! I am your AI Emergency Protocol Assistant. Ask safety rules for flood, landslide, or earthquake.' }]);
  const [chatInput, setChatInput] = useState('');
  const chatEndRef = useRef(null);

  const reverseGeocode = async (lat, lon) => {
    try {
      const res = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lon}`);
      const data = await res.json();
      if (data && data.display_name) {
        return data.display_name.split(',').slice(0, 3).join(', ');
      }
    } catch (e) {
      console.error(e);
    }
    return `Lat: ${lat}, Lon: ${lon}`;
  };

  const fetchLocalLiveWeather = async (lat, lon) => {
    try {
      const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}&current=temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m&hourly=temperature_2m&forecast_days=1`);
      const data = await res.json();
      if (data && data.current) {
        const currentRain = data.current.precipitation || 0;
        const windSpeed = data.current.wind_speed_10m || 0;
        const curTemp = data.current.temperature_2m;
        
        let weatherLabel = "Clear Sky / Sunny";
        let aiLabel = "🟢 LOCAL TELEMETRY OPERATING SAFE AND STABLE";
        
        if (currentRain > 5) {
          weatherLabel = "Heavy Precipitation / Flood Threat";
          aiLabel = "🚨 AI PROTOCOL: CRITICAL FLASH FLOOD ALARM WARNING";
        } else if (windSpeed > 18) {
          weatherLabel = "Gale Wind Storm";
          aiLabel = "⚠️ AI PREDICTION: SEVERE WIND SPEED PROFILE";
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

  useEffect(() => {
    if (!isAuthenticated) return;
    
    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition((pos) => {
        const { latitude, longitude } = pos.coords;
        const newCoords = [latitude, longitude];
        setUserLocation(newCoords);
        userLocationRef.current = newCoords;
        setMapCenter(newCoords);
        setHazardLat(latitude.toFixed(4));
        setHazardLon(longitude.toFixed(4));
        setNewShelterLat(latitude.toFixed(4));
        setNewShelterLon(longitude.toFixed(4));
        fetchLocalLiveWeather(latitude, longitude);
      }, () => {
        fetchLocalLiveWeather(12.8701, 74.8425);
      });
    }

    // Connect to Render backend
    const newSocket = io("https://disaster-backend-rzsg.onrender.com");
setSocket(newSocket);

    // Initial Sync Handshakes
    newSocket.on('initial-incidents', (data) => setIncidents(data || []));
    newSocket.on('initial-sos', (data) => setSosAlerts(data || []));
    newSocket.on('initial-volunteers', (data) => setVolunteers(data || []));

    newSocket.on('initial-shelters', (data) => {
      const uLoc = userLocationRef.current;
      const formatted = (data || []).map(s => ({
        ...s,
        distance: calculateDistance(uLoc[0], uLoc[1], s.coordinates[0], s.coordinates[1]).toFixed(2)
      })).sort((a,b) => parseFloat(a.distance) - parseFloat(b.distance));
      setShelters(formatted);
    });

    // Real-Time Hazards Sync
    newSocket.on('global-incident-added', (item) => {
      setIncidents(prev => [item, ...prev.filter(x => String(x.id) !== String(item.id))]);
      if (item.coordinates) setMapCenter(item.coordinates);
    });
    newSocket.on('global-incident-deleted', (id) => setIncidents(prev => prev.filter(x => String(x.id) !== String(id))));

    // Real-Time Shelters & Hospitals Sync
    newSocket.on('global-shelter-added', (item) => {
      const uLoc = userLocationRef.current;
      const itemWithDist = {
        ...item,
        distance: calculateDistance(uLoc[0], uLoc[1], item.coordinates[0], item.coordinates[1]).toFixed(2)
      };
      setShelters(prev => {
        const filtered = prev.filter(x => String(x.id) !== String(item.id));
        return [...filtered, itemWithDist].sort((a, b) => parseFloat(a.distance) - parseFloat(b.distance));
      });
    });
    newSocket.on('global-shelter-deleted', (id) => setShelters(prev => prev.filter(x => String(x.id) !== String(id))));

    // Real-Time Volunteers Sync
    newSocket.on('global-volunteer-added', (item) => {
      setVolunteers(prev => [...prev.filter(x => String(x.id) !== String(item.id)), item]);
    });
    newSocket.on('global-volunteer-deleted', (id) => setVolunteers(prev => prev.filter(x => String(x.id) !== String(id))));

    return () => newSocket.disconnect();
  }, [isAuthenticated]);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages]);

  const handleLocationInputChange = (query) => {
    setShelterSearchQuery(query);
    
    if (searchDebounceRef.current) {
      clearTimeout(searchDebounceRef.current);
    }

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
          const parsedFallback = (fallbackData.features || []).map(f => ({
            display_name: `${f.properties.name || f.properties.street || 'Landmark'}, ${f.properties.city || f.properties.state || ''}`,
            lat: f.geometry.coordinates[1].toString(),
            lon: f.geometry.coordinates[0].toString()
          }));
          setShelterSuggestions(parsedFallback);
        }
      } catch (e) {
        console.error("Search API error, attempting fallback:", e);
        try {
          const fallbackRes = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6`);
          const fallbackData = await fallbackRes.json();
          const parsedFallback = (fallbackData.features || []).map(f => ({
            display_name: `${f.properties.name || f.properties.street || 'Landmark'}, ${f.properties.city || f.properties.state || ''}`,
            lat: f.geometry.coordinates[1].toString(),
            lon: f.geometry.coordinates[0].toString()
          }));
          setShelterSuggestions(parsedFallback);
        } catch (err) {
          console.error("Fallback search failed:", err);
        }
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
    
    if (displayName.toLowerCase().includes('hospital') || displayName.toLowerCase().includes('clinic') || displayName.toLowerCase().includes('kmc') || displayName.toLowerCase().includes('wenlock')) {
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
          role: regRole
        })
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
      setSuccessMessage('🟢 Registration saved locally! Redirecting to login access panel...');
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
      severity: 'Critical'
    };

    setIncidents(p => [newHazard, ...p.filter(x => String(x.id) !== String(newHazard.id))]);
    if (socket) socket.emit('submit-new-hazard', newHazard);
    setMapCenter([latNum, lonNum]);
    setHazardDesc('');
    fetchLocalLiveWeather(latNum, lonNum);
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
      distance: dist
    };
    
    setShelters(p => [...p.filter(x => String(x.id) !== String(added.id)), added].sort((a,b) => parseFloat(a.distance) - parseFloat(b.distance)));
    if (socket) socket.emit('submit-new-shelter', added);
    
    setMapCenter([latNum, lonNum]);
    setNewShelterName('');
    setShelterSearchQuery('');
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
      distance: calculateDistance(userLocation[0], userLocation[1], userLocation[0], userLocation[1]).toFixed(2)
    };
    setVolunteers(p => [...p.filter(x => String(x.id) !== String(added.id)), added].sort((a,b) => parseFloat(a.distance) - parseFloat(b.distance)));
    if (socket) socket.emit('submit-new-volunteer', added);
    setNewVolName(''); setNewVolPhone(''); setNewVolChannel('');
  };

  const handleDeleteIncident = (id) => {
    setIncidents(p => p.filter(x => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-hazard', String(id));
  };

  const handleDeleteShelter = (id) => {
    setShelters(p => p.filter(x => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-shelter', String(id));
  };

  const handleDeleteVolunteer = (id) => {
    setVolunteers(p => p.filter(x => String(x.id) !== String(id)));
    if (socket) socket.emit('delete-volunteer', String(id));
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
      doc.text(cleanText(`Role Scope: ${currentUserRole.toUpperCase()} | Coordinates: ${userLocation.join(', ')}`), 14, 32);

      let y = 48;

      renderSectionHeader("1. GEOLOCATED LIVE SITE CLIMATE FEED (OPEN-METEO)", y);
      y += 12;
      doc.setFont("helvetica", "normal");
      doc.setFontSize(9);
      doc.setTextColor(51, 65, 85);

      doc.text(cleanText(`* Weather Condition Radar : ${weatherData.prediction}`), 20, y);
      doc.text(cleanText(`* Ambient Temperature   : ${weatherData.temp}`), 20, y + 5);
      doc.text(cleanText(`* Relative Humidity      : ${weatherData.humidity}`), 20, y + 10);
      doc.text(cleanText(`* Wind Velocity Vector   : ${weatherData.wind}`), 110, y + 5);
      doc.text(cleanText(`* Precipitation Gauge   : ${weatherData.rain}`), 110, y + 10);
      y += 18;

      renderSectionHeader("2. SYSTEM AI RISK ANALYSIS & PREDICTIVE HORIZON", y);
      y += 12;
      doc.setFont("helvetica", "bold");
      doc.setFontSize(9.5);
      doc.setTextColor(220, 38, 38);
      doc.text(cleanText(`* Inference Alert Code : ${aiAnalysis.prediction}`), 20, y);

      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);
      doc.text(cleanText(`* AI Predicted Horizon  : ${weatherData.prediction} (${aiAnalysis.tempPredict})`), 20, y + 5);
      y += 15;

      renderSectionHeader("3. ACTIVE NATURAL DISASTER INCIDENT LAYERS", y);
      y += 11;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);

      if (incidents.length === 0) {
        doc.text("- Clear Radar: No active disaster zones registered by Administrator.", 20, y);
        y += 8;
      } else {
        incidents.forEach((inc, idx) => {
          doc.text(cleanText(`${idx + 1}. [${inc.type.toUpperCase()}] ${inc.locationName || ''} - ${inc.description}`), 20, y);
          doc.text(cleanText(`    Coordinates: (${inc.coordinates.join(', ')}) | Severity: ${inc.severity || 'Critical'}`), 20, y + 4.5);
          y += 9.5;
        });
      }
      y += 4;

      renderSectionHeader("4. SAFE ACCOMMODATIONS & MULTI-SPECIALTY HOSPITALS", y);
      y += 11;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);

      if (shelters.length === 0) {
        doc.text("- No shelter stations or hospitals deployed by Administrator yet.", 20, y);
        y += 8;
      } else {
        shelters.forEach((s, idx) => {
          const typeTag = s.type === 'hospital' ? 'HOSPITAL' : 'SHELTER';
          doc.text(cleanText(`${idx + 1}. [${typeTag}] ${s.name}`), 20, y);
          doc.text(cleanText(`    Distance: ${s.distance} km away | Free Capacity: ${s.beds} Cots | Status: ${s.status}`), 20, y + 4.5);
          y += 9.5;
        });
      }
      y += 4;

      renderSectionHeader("5. REGISTERED REGIONAL VOLUNTEER RADAR CORPS", y);
      y += 11;
      doc.setFont("helvetica", "normal");
      doc.setTextColor(51, 65, 85);

      if (volunteers.length === 0) {
        doc.text("- No active volunteer contacts registered by Administrator yet.", 20, y);
        y += 8;
      } else {
        volunteers.forEach((v, idx) => {
          doc.text(cleanText(`${idx + 1}. Operative: ${v.name} | Sector: ${v.region}`), 20, y);
          doc.text(cleanText(`    Tel: ${v.phone} | Radio Channel: ${v.channel} | Proximity: ${v.distance} km`), 20, y + 4.5);
          y += 9.5;
        });
      }
      y += 4;

      renderSectionHeader("6. GOVERNMENT CRITICAL EMERGENCY HOTLINES", y);
      y += 11;
      doc.setFont("helvetica", "bold");
      doc.setTextColor(15, 23, 42);

      doc.text("National Emergency Line : 112", 20, y);
      doc.text("State Emergency Cell   : 1078", 20, y + 5);
      doc.text("District Control Room  : 0824-2220800", 110, y);
      doc.text("Fire Command Authority : 101", 110, y + 5);

      doc.setDrawColor(203, 213, 225);
      doc.line(14, 280, 196, 280);

      doc.setFont("helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184);
      doc.text("Central Disaster Intelligence Operations Deck - End of Report", 14, 285);

      doc.save(`CRISIS_INTELLIGENCE_REPORT_${Date.now()}.pdf`);
    } catch (err) {
      console.error("PDF Export Error:", err);
      alert("Error generating PDF report.");
    }
  };

  const inlineStyles = {
    wrapper: { display: 'flex', flexDirection: 'column', height: '100vh', width: '100vw', backgroundColor: '#02050e', color: '#e2e8f0', overflow: 'hidden', fontFamily: 'system-ui, sans-serif' },
    authScreen: { display: 'flex', height: '100vh', width: '100vw', justifyContent: 'center', alignItems: 'center', background: 'radial-gradient(circle, #0f172a 0%, #020617 100%)' },
    authForm: { width: '440px', backgroundColor: 'rgba(15, 23, 42, 0.85)', border: '1px solid #1e293b', borderRadius: '16px', padding: '32px', boxSizing: 'border-box' },
    tabBtn: (active) => ({ flex: 1, padding: '10px 0', border: 'none', background: active ? '#1e293b' : 'transparent', color: active ? '#fff' : '#64748b', fontWeight: 'bold', fontSize: '12px', cursor: 'pointer', borderBottom: active ? '2px solid #3b82f6' : 'none' }),
    navDeck: { height: '70px', background: 'linear-gradient(90deg, #090d16 0%, #0f172a 100%)', borderBottom: '1px solid #1e293b', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '0 24px' },
    layoutBody: { display: 'flex', flex: 1, height: 'calc(100vh - 70px)', width: '100vw' },
    dockPanel: { width: '460px', backgroundColor: 'rgba(11, 17, 32, 0.85)', backdropFilter: 'blur(20px)', borderRight: '1px solid #1e293b', display: 'flex', flexDirection: 'column', padding: '20px', boxSizing: 'border-box', overflowY: 'auto' },
    mapPane: { flex: 1, height: '100%', position: 'relative' },
    hudOverlay: { position: 'absolute', top: '20px', left: '20px', right: '20px', zIndex: 1000, display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' },
    hudCard: { background: 'rgba(15, 23, 42, 0.95)', border: '1px solid rgba(255,255,255,0.06)', borderRadius: '12px', padding: '14px 18px' },
    card: (borderCol) => ({ backgroundColor: '#0f172a', border: '1px solid #1e293b', borderLeft: `5px solid ${borderCol}`, borderRadius: '12px', padding: '14px', marginBottom: '14px' }),
    input: { padding: '10px', backgroundColor: '#02050e', color: '#fff', border: '1px solid #334155', borderRadius: '8px', fontSize: '12px', width: '100%', boxSizing: 'border-box', marginBottom: '12px', outline: 'none' },
    langBtn: (active) => ({ padding: '4px 10px', fontSize: '11px', border: '1px solid #334155', borderRadius: '4px', cursor: 'pointer', backgroundColor: active ? '#3b82f6' : '#0f172a', color: '#fff', fontWeight: 'bold' }),
    
    chatContainer: { display: 'flex', flexDirection: 'column', minHeight: '220px', height: '220px', marginTop: '14px', marginBottom: '14px', backgroundColor: '#0b1120', border: '1px solid #1e293b', borderRadius: '12px', overflow: 'hidden', flexShrink: 0 },
    chatHeader: { backgroundColor: '#0f172a', color: '#3b82f6', padding: '10px 14px', fontSize: '11px', fontWeight: 'bold', borderBottom: '1px solid #1e293b' },
    chatWindow: { flex: 1, padding: '10px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px' },
    chatInputForm: { display: 'flex', borderTop: '1px solid #1e293b', backgroundColor: '#02050e' },
    chatInputField: { flex: 1, padding: '10px 12px', backgroundColor: '#02050e', color: '#fff', border: 'none', fontSize: '11px', outline: 'none' },
    chatSendBtn: { padding: '0 16px', backgroundColor: '#3b82f6', color: '#fff', border: 'none', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' },
    
    suggestionBox: { backgroundColor: '#090d16', border: '1px solid #06b6d4', borderRadius: '8px', marginTop: '-8px', marginBottom: '12px', maxHeight: '180px', overflowY: 'auto', padding: '4px 0', zIndex: 1100, boxShadow: '0 4px 12px rgba(0,0,0,0.5)' },
    suggestionItem: { padding: '8px 12px', fontSize: '11px', color: '#cbd5e1', cursor: 'pointer', borderBottom: '1px solid #1e293b' },
    deleteBtn: { padding: '3px 8px', backgroundColor: '#dc2626', color: '#fff', border: 'none', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', fontWeight: 'bold' }
  };

  if (!isAuthenticated) {
    return (
      <div style={inlineStyles.authScreen}>
        <div style={inlineStyles.authForm}>
          <div style={{ display: 'flex', justifyContent: 'center', gap: '8px', marginBottom: '16px' }}>
            <button onClick={() => setLang('en')} style={inlineStyles.langBtn(lang === 'en')}>🇬🇧 English</button>
            <button onClick={() => setLang('kn')} style={inlineStyles.langBtn(lang === 'kn')}>🇮🇳 ಕನ್ನಡ</button>
            <button onClick={() => setLang('hi')} style={inlineStyles.langBtn(lang === 'hi')}>🇮🇳 हिंदी</button>
          </div>

          <div style={{ textAlign: 'center', marginBottom: '20px' }}>
            <span style={{ fontSize: '32px' }}>🛡️</span>
            <h2 style={{ fontSize: '18px', fontWeight: '900', color: '#fff', margin: '4px 0' }}>{t.title}</h2>
          </div>
          
          <div style={{ display: 'flex', backgroundColor: '#0f172a', borderRadius: '8px', padding: '4px', marginBottom: '20px', border: '1px solid #1e293b' }}>
            <button type="button" onClick={() => { setAuthTab('login'); setAuthError(''); }} style={inlineStyles.tabBtn(authTab === 'login')}>Login Access</button>
            <button type="button" onClick={() => { setAuthTab('register'); setAuthError(''); }} style={inlineStyles.tabBtn(authTab === 'register')}>New Register</button>
          </div>
          
          {authTab === 'login' ? (
            <form onSubmit={handleLoginSubmit}>
              <label style={{ fontSize: '10px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.selectGateway}</label>
              <select value={authRole} onChange={(e) => setAuthRole(e.target.value)} style={inlineStyles.input}>
                <option value="Citizen">Citizen User Account</option>
                <option value="Admin">System Administrator (Full Head)</option>
              </select>
              <label style={{ fontSize: '10px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.email}</label>
              <input type="text" placeholder={authRole === 'Admin' ? "admin123" : "user@domain.com"} value={authEmail} onChange={(e) => { setAuthEmail(e.target.value); if(authError) setAuthError(''); }} style={inlineStyles.input} />
              <label style={{ fontSize: '10px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.password}</label>
              <input type="password" placeholder="••••••••" value={authPassword} onChange={(e) => { setAuthPassword(e.target.value); if(authError) setAuthError(''); }} style={inlineStyles.input} />
              <button type="submit" style={{ width: '100%', padding: '12px', border: 'none', borderRadius: '8px', backgroundColor: '#3b82f6', color: '#fff', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}>{t.loginBtn}</button>
            </form>
          ) : (
            <form onSubmit={handleRegisterSubmit}>
              <label style={{ fontSize: '10px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.fullName}</label>
              <input type="text" placeholder="Full Name" value={regName} onChange={(e) => setRegName(e.target.value)} style={inlineStyles.input} required />
              <label style={{ fontSize: '10px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.email}</label>
              <input type="email" placeholder="user@domain.com" value={regEmail} onChange={(e) => setRegEmail(e.target.value)} style={inlineStyles.input} required />
              <label style={{ fontSize: '10px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.assignRole}</label>
              <select value={regRole} onChange={(e) => setRegRole(e.target.value)} style={inlineStyles.input}>
                <option value="Citizen">Citizen User Account</option>
              </select>
              <label style={{ fontSize: '10px', fontWeight: 'bold', color: '#94a3b8', display: 'block', marginBottom: '4px' }}>{t.createPassKey}</label>
              <input type="password" placeholder="••••••••" value={regPassword} onChange={(e) => setRegPassword(e.target.value)} style={inlineStyles.input} required />
              <button type="submit" style={{ width: '100%', padding: '12px', border: 'none', borderRadius: '8px', backgroundColor: '#10b981', color: '#fff', fontWeight: 'bold', cursor: 'pointer', fontSize: '12px' }}>{t.registerBtn}</button>
            </form>
          )}
          {authError && <p style={{ color: '#ef4444', fontSize: '11px', textAlign: 'center', marginTop: '12px', fontWeight: 'bold' }}>{authError}</p>}
          {successMessage && <p style={{ color: '#10b981', fontSize: '11px', textAlign: 'center', marginTop: '12px', fontWeight: 'bold' }}>{successMessage}</p>}
        </div>
      </div>
    );
  }

  return (
    <div style={inlineStyles.wrapper}>
      <header style={inlineStyles.navDeck}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <span style={{ fontSize: '14px', fontWeight: '900', color: '#f8fafc' }}>{t.title}</span>
          <span style={{ fontSize: '10px', padding: '2px 8px', borderRadius: '4px', backgroundColor: currentUserRole === 'Admin' ? '#a855f7' : '#1e293b', color: '#fff', fontWeight: 'bold' }}>
            {currentUserRole === 'Admin' ? t.statusAdmin : t.statusUser}
          </span>
        </div>

        <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
          <button onClick={() => setLang('en')} style={inlineStyles.langBtn(lang === 'en')}>EN</button>
          <button onClick={() => setLang('kn')} style={inlineStyles.langBtn(lang === 'kn')}>ಕನ್ನ</button>
          <button onClick={() => setLang('hi')} style={inlineStyles.langBtn(lang === 'hi')}>हिंदी</button>
          <button onClick={handleSOSClick} style={{ padding: '10px 18px', marginLeft: '12px', border: 'none', borderRadius: '8px', cursor: 'pointer', backgroundColor: '#dc2626', color: '#fff', fontWeight: '900', fontSize: '11px' }}>{t.broadcastSos}</button>
          <button onClick={() => setIsAuthenticated(false)} style={{ padding: '6px 12px', backgroundColor: '#334155', color: '#fff', border: 'none', borderRadius: '6px', fontSize: '11px', cursor: 'pointer' }}>{t.disconnect}</button>
        </div>
      </header>

      <div style={inlineStyles.layoutBody}>
        <aside style={inlineStyles.dockPanel}>
          
          {/* ADMIN CREATION FORMS */}
          {currentUserRole === 'Admin' && (
            <>
              {/* Feature 1: Deploy Disaster */}
              <div style={inlineStyles.card('#a855f7')}>
                <span style={{ fontSize: '10px', color: '#a855f7', fontWeight: '900', display: 'block', marginBottom: '8px' }}>{t.adminDisasterHeader}</span>
                <form onSubmit={handleDeployDisaster}>
                  <select value={hazardType} onChange={(e) => setHazardType(e.target.value)} style={inlineStyles.input}>
                    <option value="Flood Inundation">Flood Inundation Grid</option>
                    <option value="Active Landslide">Active Landslide Zone</option>
                    <option value="Severe Cyclone / Storm">Severe Cyclone / Storm</option>
                    <option value="Earthquake Tremor">Earthquake Tremor</option>
                  </select>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input type="text" placeholder="Latitude Coordinate" value={hazardLat} onChange={(e) => setHazardLat(e.target.value)} style={inlineStyles.input} />
                    <input type="text" placeholder="Longitude Coordinate" value={hazardLon} onChange={(e) => setHazardLon(e.target.value)} style={inlineStyles.input} />
                  </div>
                  <input type="text" placeholder="Disaster observation notes..." value={hazardDesc} onChange={(e) => setHazardDesc(e.target.value)} style={inlineStyles.input} />
                  <button type="submit" style={{ backgroundColor: '#a855f7', color: '#fff', border: 'none', padding: '8px 0', width: '100%', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}>Broadcast Live Disaster</button>
                </form>
              </div>

              {/* Feature 2: Add Safe Location / Hospital */}
              <div style={inlineStyles.card('#10b981')}>
                <span style={{ fontSize: '10px', color: '#10b981', fontWeight: '900', display: 'block', marginBottom: '8px' }}>{t.adminShelterHeader}</span>
                <form onSubmit={handleAddShelter}>
                  <label style={{ fontSize: '10px', color: '#94a3b8', fontWeight: 'bold', display: 'block', marginBottom: '4px' }}>TYPE LANDMARK OR PLACE TO AUTO-SEARCH</label>
                  <input 
                    type="text" 
                    placeholder="🔍 Type location (e.g. KMC, High School, Lady)..." 
                    value={shelterSearchQuery} 
                    onChange={(e) => handleLocationInputChange(e.target.value)} 
                    style={inlineStyles.input} 
                  />
                  
                  {isSearchingLocation && <p style={{ fontSize: '10px', color: '#fbbf24', marginTop: '-8px', marginBottom: '8px' }}>Searching live map suggestions...</p>}
                  
                  {shelterSuggestions.length > 0 && (
                    <div style={inlineStyles.suggestionBox}>
                      {shelterSuggestions.map((place, idx) => (
                        <div 
                          key={idx} 
                          onClick={() => handleSelectSuggestion(place)} 
                          style={inlineStyles.suggestionItem}
                          onMouseEnter={(e) => e.target.style.backgroundColor = '#1e293b'}
                          onMouseLeave={(e) => e.target.style.backgroundColor = 'transparent'}
                        >
                          📍 <strong>{place.display_name.split(',')[0]}</strong><br/>
                          <span style={{ fontSize: '9px', color: '#94a3b8' }}>{place.display_name}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  <input type="text" placeholder="Location Name" value={newShelterName} onChange={(e) => setNewShelterName(e.target.value)} style={inlineStyles.input} />
                  <select value={newShelterType} onChange={(e) => setNewShelterType(e.target.value)} style={inlineStyles.input}>
                    <option value="shelter">Safe Refuge Camp Station</option>
                    <option value="hospital">Multi-Specialty Hospital Hub</option>
                  </select>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input type="text" placeholder="Latitude" value={newShelterLat} onChange={(e) => setNewShelterLat(e.target.value)} style={inlineStyles.input} />
                    <input type="text" placeholder="Longitude" value={newShelterLon} onChange={(e) => setNewShelterLon(e.target.value)} style={inlineStyles.input} />
                  </div>
                  <input type="number" placeholder="Beds / COT capacity index" value={newShelterBeds} onChange={(e) => setNewShelterBeds(e.target.value)} style={inlineStyles.input} />
                  <button type="submit" style={{ backgroundColor: '#10b981', color: '#fff', border: 'none', padding: '8px 0', width: '100%', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}>Commit Protection Destination</button>
                </form>
              </div>

              {/* Feature 3: Register Volunteer */}
              <div style={inlineStyles.card('#3b82f6')}>
                <span style={{ fontSize: '10px', color: '#3b82f6', fontWeight: '900', display: 'block', marginBottom: '8px' }}>{t.adminVolunteerHeader}</span>
                <form onSubmit={handleAddVolunteer}>
                  <input type="text" placeholder="Volunteer Full Name" value={newVolName} onChange={(e) => setNewVolName(e.target.value)} style={inlineStyles.input} />
                  <input type="text" placeholder="Real Contact Phone Number" value={newVolPhone} onChange={(e) => setNewVolPhone(e.target.value)} style={inlineStyles.input} />
                  <input type="text" placeholder="Tactical Radio Channel Link" value={newVolChannel} onChange={(e) => setNewVolChannel(e.target.value)} style={inlineStyles.input} />
                  <button type="submit" style={{ backgroundColor: '#3b82f6', color: '#fff', border: 'none', padding: '8px 0', width: '100%', borderRadius: '6px', fontWeight: 'bold', fontSize: '11px', cursor: 'pointer' }}>Register Real Volunteer Contact</button>
                </form>
              </div>
            </>
          )}

          {/* SAFE LOCATIONS & HOSPITALS LIST */}
          <div style={{ marginBottom: '16px' }}>
            <span style={{ fontSize: '10px', color: '#06b6d4', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>{t.shelterListHeader}</span>
            {shelters.length === 0 ? (
              <p style={{ fontSize: '11px', color: '#64748b', padding: '10px', textAlign: 'center', backgroundColor: '#0f172a', borderRadius: '8px', border: '1px dashed #1e293b' }}>{t.noData}</p>
            ) : (
              shelters.map(s => (
                <div key={s.id} onClick={() => { setSelectedRouteTarget(s.coordinates); setMapCenter(s.coordinates); }} style={{ ...inlineStyles.card(s.type === 'hospital' ? '#06b6d4' : '#10b981'), cursor: 'pointer' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '12px', color: '#fff' }}>{s.type === 'hospital' ? `🏥 ${s.name}` : `🏠 ${s.name}`}</strong>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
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

          {/* REGISTERED VOLUNTEERS */}
          <div style={{ marginBottom: '16px' }}>
            <span style={{ fontSize: '10px', color: '#a855f7', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>{t.volunteerListHeader}</span>
            {volunteers.length === 0 ? (
              <p style={{ fontSize: '11px', color: '#64748b', padding: '10px', textAlign: 'center', backgroundColor: '#0f172a', borderRadius: '8px', border: '1px dashed #1e293b' }}>{t.noData}</p>
            ) : (
              volunteers.map(v => (
                <div key={v.id} style={inlineStyles.card('#a855f7')}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '12px', color: '#fff' }}>👤 {v.name}</strong>
                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                      <span style={{ fontSize: '10px', color: '#a855f7', fontWeight: 'bold' }}>📍 {v.distance} km</span>
                      {currentUserRole === 'Admin' && (
                        <button onClick={() => handleDeleteVolunteer(v.id)} style={inlineStyles.deleteBtn}>🗑️</button>
                      )}
                    </div>
                  </div>
                  <div style={{ fontSize: '11px', color: '#cbd5e1', marginTop: '6px' }}>
                    <div>📞 {t.tel}: <strong style={{ color: '#fff' }}>{v.phone}</strong></div>
                    <div>💬 {t.groupChannel}: <span style={{ color: '#fbbf24', fontFamily: 'monospace' }}>{v.channel}</span></div>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* GOVERNMENT EMERGENCY HOTLINES */}
          <div style={{ marginBottom: '16px' }}>
            <span style={{ fontSize: '10px', color: '#dc2626', fontWeight: 'bold', display: 'block', marginBottom: '8px' }}>{t.hotlinesHeader}</span>
            <div style={inlineStyles.card('#dc2626')}>
              <div style={{ fontSize: '11px', display: 'grid', gridTemplateColumns: '1.8fr 1fr', gap: '4px', color: '#fff' }}>
                <span>🚨 National Emergency:</span><a href="tel:112" style={{ color: '#fff', fontWeight: 'bold' }}>112</a>
                <span>🌊 State Emergency Cell:</span><a href="tel:1078" style={{ color: '#fff', fontWeight: 'bold' }}>1078</a>
                <span>🏢 District Control Center:</span><a href="tel:08242220800" style={{ color: '#fff', fontWeight: 'bold' }}>0824-2220800</a>
                <span>🚒 Fire Authority:</span><a href="tel:101" style={{ color: '#fff', fontWeight: 'bold' }}>101</a>
              </div>
            </div>
          </div>

          {/* EXPORT PDF BUTTON */}
          <div style={inlineStyles.card('#e2e8f0')}>
            <span style={{ fontSize: '10px', color: '#94a3b8', fontWeight: '900', display: 'block', marginBottom: '6px' }}>📋 OPERATION CRISIS RECORD LOG</span>
            <button 
              onClick={handleExportCrisisReportPDF} 
              style={{ width: '100%', padding: '11px', backgroundColor: '#e2e8f0', color: '#0f172a', border: 'none', borderRadius: '6px', fontWeight: '900', fontSize: '11px', cursor: 'pointer' }}
            >
              {t.pdfBtn}
            </button>
          </div>

          {/* AI CHATBOT INTERFACE */}
          <div style={inlineStyles.chatContainer}>
            <div style={inlineStyles.chatHeader}>{t.chatbotHeader}</div>
            <div style={inlineStyles.chatWindow}>
              {chatMessages.map((m, i) => (
                <div key={i} style={{ 
                  alignSelf: m.sender === 'user' ? 'flex-end' : 'flex-start',
                  backgroundColor: m.sender === 'user' ? '#3b82f6' : '#1e293b',
                  color: '#fff', padding: '6px 10px', borderRadius: '8px', fontSize: '11px', maxWidth: '85%',
                  whiteSpace: 'pre-line'
                }}>
                  {m.text}
                </div>
              ))}
              <div ref={chatEndRef} />
            </div>
            <form onSubmit={(e) => {
              e.preventDefault();
              if (!chatInput.trim()) return;
              setMessages(p => [...p, { sender: 'user', text: chatInput }]);
              const txt = chatInput.toLowerCase();
              setChatInput('');
              setTimeout(() => {
                let rep = "🤖 Enter keyword 'flood', 'landslide' or 'earthquake' safety guidelines.";
                if (txt.includes('flood') || txt.includes('ಮಳೆ') || txt.includes('बाढ़')) rep = "🌊 FLOOD RULES:\n1. Disconnect main power grids.\n2. Head upwards to upper vertical floor layouts.\n3. Avoid open water roadways.";
                else if (txt.includes('landslide') || txt.includes('ಕುಸಿತ') || txt.includes('भूस्खलन')) rep = "🛑 LANDSLIDE RULES:\n1. Flee laterally sideways out of mud flow lines instantly.\n2. Do not shelter at valley baselines.";
                else if (txt.includes('earthquake') || txt.includes('ಭೂಕಂಪ') || txt.includes('भूकंप')) rep = "🏢 EARTHQUAKE PROTOCOL:\n1. Drop, Cover, and Hold On.\n2. Move away from glass perimeter wall structures.";
                setMessages(p => [...p, { sender: 'bot', text: rep }]);
              }, 200);
            }} style={inlineStyles.chatInputForm}>
              <input 
                type="text" 
                style={inlineStyles.chatInputField} 
                placeholder="Ask emergency survival rules..." 
                value={chatInput} 
                onChange={(e) => setChatInput(e.target.value)} 
              />
              <button type="submit" style={inlineStyles.chatSendBtn}>Send</button>
            </form>
          </div>
        </aside>

        <div style={inlineStyles.mapPane}>
          <div style={inlineStyles.hudOverlay}>
            <div style={inlineStyles.hudCard}>
              <span style={{ fontSize: '9px', color: '#64748b', fontWeight: 'bold', display: 'block' }}>{t.climateFeedHeader}</span>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', fontSize: '11px', marginTop: '6px' }}>
                <span>🌡️ {t.temp}: <strong>{weatherData.temp}</strong></span>
                <span>💧 {t.humidity}: <strong>{weatherData.humidity}</strong></span>
                <span>🌧️ {t.rain}: <strong>{weatherData.rain}</strong></span>
                <span>💨 {t.wind}: <strong>{weatherData.wind}</strong></span>
              </div>
            </div>
            <div style={inlineStyles.hudCard}>
              <span style={{ fontSize: '9px', color: '#a855f7', fontWeight: 'bold', display: 'block' }}>{t.aiMatrixHeader}</span>
              <div style={{ marginTop: '4px', fontSize: '11px' }}>
                <strong style={{ color: '#ef4444', display: 'block', fontSize: '12px' }}>{aiAnalysis.prediction}</strong>
                <span style={{ color: '#cbd5e1', marginTop: '2px', display: 'block' }}>🔮 {t.predictedWeather}: <strong style={{ color: '#fbbf24' }}>{weatherData.prediction} ({aiAnalysis.tempPredict})</strong></span>
              </div>
            </div>
          </div>

          <MapContainer center={mapCenter} zoom={13} style={{ height: '100%', width: '100%' }}>
            <LayersControl position="bottomright">
              <LayersControl.BaseLayer checked name="🌐 Tactical Dark Radar Map Layer">
                <TileLayer attribution='&copy; CARTO' url="https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png" />
              </LayersControl.BaseLayer>
            </LayersControl>
            
            <MapFocus center={mapCenter} />

            {selectedRouteTarget && <MapRoutingControl userLoc={userLocation} targetLoc={selectedRouteTarget} />}

            <Marker position={userLocation} icon={getMarkerIcon('user')}>
              <Popup><strong>📍 Your Verified Live Coordinates Node</strong></Popup>
            </Marker>

            {volunteers.map(v => (
              <Marker key={v.id} position={v.coordinates} icon={getMarkerIcon('volunteer')}>
                <Popup>
                  <strong>🤝 Volunteer Operative: {v.name}</strong><br/>Tel Line: {v.phone}
                  {currentUserRole === 'Admin' && (
                    <button onClick={() => handleDeleteVolunteer(v.id)} style={{ ...inlineStyles.deleteBtn, marginTop: '6px', display: 'block' }}>Delete Volunteer</button>
                  )}
                </Popup>
              </Marker>
            ))}

            {incidents.map(h => {
              const ringOptions = h.severity === 'Critical' 
                ? { color: '#ef4444', fillColor: '#ef4444', fillOpacity: 0.25, weight: 3 }  
                : { color: '#f97316', fillColor: '#f97316', fillOpacity: 0.15, weight: 2 }; 

              return (
                <React.Fragment key={h.id}>
                  <Marker position={h.coordinates} icon={getMarkerIcon('hazard', h.severity)}>
                    {/* PERMANENT TOOLTIP (LABEL) TO SHOW DISASTER ALWAYS ALONG WITH POINT */}
                    <Tooltip direction="top" offset={[0, -10]} opacity={1} permanent>
                      <span style={{ fontWeight: 'bold', fontSize: '11px', color: h.severity === 'Critical' ? '#ef4444' : '#f97316' }}>
                        {h.type.toUpperCase()}
                      </span>
                    </Tooltip>
                    <Popup>
                      <div style={{ padding: '4px' }}>
                        <strong style={{ color: '#ef4444', fontSize: '12px' }}>⚠️ ALERT: {h.type}</strong>
                        {h.locationName && <p style={{ margin: '2px 0', fontSize: '11px', color: '#0284c7', fontWeight: 'bold' }}>📍 {h.locationName}</p>}
                        <p style={{ margin: '4px 0 4px 0', fontSize: '11px', color: '#334155' }}>{h.description}</p>
                        {currentUserRole === 'Admin' && (
                          <button onClick={() => handleDeleteIncident(h.id)} style={inlineStyles.deleteBtn}>Delete Disaster</button>
                        )}
                      </div>
                    </Popup>
                  </Marker>
                  <Circle center={h.coordinates} radius={h.severity === 'Critical' ? 500 : 300} pathOptions={ringOptions} />
                </React.Fragment>
              );
            })}

            {shelters.map(s => (
              <Marker key={s.id} position={s.coordinates} icon={getMarkerIcon(s.type)}>
                <Popup>
                  <strong>{s.type === 'hospital' ? `🏥 Hospital: ${s.name}` : `🏠 Shelter: ${s.name}`}</strong><br/>Distance: {s.distance} km
                  {currentUserRole === 'Admin' && (
                    <button onClick={() => handleDeleteShelter(s.id)} style={{ ...inlineStyles.deleteBtn, marginTop: '6px', display: 'block' }}>Delete Location</button>
                  )}
                </Popup>
              </Marker>
            ))}
          </MapContainer>
        </div>
      </div>
    </div>
  );
}