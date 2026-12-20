/* ----------------------------------------------------
   NAVIGATION & LEAFLET MAP - STEP PROGRESSION & OFF-ROUTE
   Created by Syed Hasan Shah (AI HUB)
---------------------------------------------------- */

let mapInstance = null;
let currentRouteLayer = null;
let isVoiceMuted = false;
let watchPositionId = null;
let currentRouteSteps = [];
let currentStepIndex = 0;
let userLocationMarker = null;
let routeCoordinates = [];

document.addEventListener('DOMContentLoaded', () => {
  initMap();
  initRoutingControls();
});

function initMap() {
  mapInstance = L.map('leaflet-map').setView([24.8607, 67.0011], 13);

  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom: 19,
    attribution: '&copy; OpenStreetMap contributors'
  }).addTo(mapInstance);

  window.leafletMap = mapInstance;

  if (navigator.geolocation) {
    navigator.geolocation.getCurrentPosition(pos => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;
      mapInstance.setView([lat, lon], 14);
      userLocationMarker = L.marker([lat, lon]).addTo(mapInstance)
        .bindPopup('<b>You are here</b>')
        .openPopup();
    });
  }
}

function initRoutingControls() {
  const calcBtn = document.getElementById('calc-route-btn');
  const voiceToggle = document.getElementById('voice-toggle-btn');
  const repeatBtn = document.getElementById('repeat-inst-btn');
  const stopNavBtn = document.getElementById('stop-nav-btn');

  calcBtn.addEventListener('click', calculateRoute);

  voiceToggle.addEventListener('click', () => {
    isVoiceMuted = !isVoiceMuted;
    voiceToggle.innerHTML = isVoiceMuted ? '<i class="fa-solid fa-volume-xmark"></i>' : '<i class="fa-solid fa-volume-high"></i>';
  });

  repeatBtn.addEventListener('click', () => {
    if (currentRouteSteps.length > 0 && currentStepIndex < currentRouteSteps.length) {
      speakInstruction(generateInstructionText(currentRouteSteps[currentStepIndex]));
    } else {
      speakInstruction('No active instructions.');
    }
  });

  stopNavBtn.addEventListener('click', stopNavigation);
}

async function calculateRoute() {
  const destQuery = document.getElementById('route-to').value.trim();
  if (!destQuery) {
    alert('Please enter a destination.');
    return;
  }

  try {
    const geoRes = await fetch(`https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(destQuery)}`);
    const geoData = await geoRes.json();

    if (!geoData || geoData.length === 0) {
      alert('Destination not found.');
      return;
    }

    const destLat = parseFloat(geoData[0].lat);
    const destLon = parseFloat(geoData[0].lon);

    navigator.geolocation.getCurrentPosition(async pos => {
      const startLat = pos.coords.latitude;
      const startLon = pos.coords.longitude;

      const osrmUrl = `https://router.project-osrm.org/route/v1/driving/${startLon},${startLat};${destLon},${destLat}?overview=full&geometries=geojson&steps=true`;
      const routeRes = await fetch(osrmUrl);
      const routeData = await routeRes.json();

      if (routeData.routes && routeData.routes.length > 0) {
        const route = routeData.routes[0];
        routeCoordinates = route.geometry.coordinates.map(c => [c[1], c[0]]);

        if (currentRouteLayer) mapInstance.removeLayer(currentRouteLayer);

        currentRouteLayer = L.polyline(routeCoordinates, { color: '#16866A', weight: 5 }).addTo(mapInstance);
        mapInstance.fitBounds(currentRouteLayer.getBounds());

        const distKm = (route.distance / 1000).toFixed(1);
        const timeMin = Math.round(route.duration / 60);

        document.getElementById('route-dist').textContent = `${distKm} km`;
        document.getElementById('route-time').textContent = `${timeMin} min`;
        document.getElementById('route-summary').classList.remove('hidden');

        currentRouteSteps = route.legs[0].steps || [];
        currentStepIndex = 0;

        if (currentRouteSteps.length > 0) {
          speakInstruction(generateInstructionText(currentRouteSteps[0]));
        }

        startGPSWatch();
      }
    });
  } catch (e) {
    console.error('Routing error:', e);
  }
}

function generateInstructionText(step) {
  const maneuver = step.maneuver;
  const roadName = step.name ? ` onto ${step.name}` : '';
  const type = maneuver.type;
  const modifier = maneuver.modifier || '';

  if (type === 'depart') return `Start heading${roadName}.`;
  if (type === 'arrive') return 'You have arrived at your destination.';
  if (type === 'turn') {
    if (modifier.includes('left')) return `Turn left${roadName}.`;
    if (modifier.includes('right')) return `Turn right${roadName}.`;
    return `Make a turn${roadName}.`;
  }
  if (type === 'continue') return `Continue straight${roadName}.`;
  if (type === 'roundabout') return `Enter the roundabout and take the exit${roadName}.`;
  
  return `Proceed${roadName}.`;
}

function startGPSWatch() {
  if (watchPositionId) navigator.geolocation.clearWatch(watchPositionId);
  if (navigator.geolocation) {
    watchPositionId = navigator.geolocation.watchPosition(pos => {
      const lat = pos.coords.latitude;
      const lon = pos.coords.longitude;

      if (userLocationMarker) {
        userLocationMarker.setLatLng([lat, lon]);
      } else {
        userLocationMarker = L.marker([lat, lon]).addTo(mapInstance);
      }

      // Check step maneuver progression
      if (currentRouteSteps.length > 0 && currentStepIndex < currentRouteSteps.length) {
        const stepCoord = currentRouteSteps[currentStepIndex].maneuver.location; // [lon, lat]
        const distToStep = getDistanceFromLatLonInMeters(lat, lon, stepCoord[1], stepCoord[0]);
        if (distToStep < 25) {
          currentStepIndex++;
          if (currentStepIndex < currentRouteSteps.length) {
            speakInstruction(generateInstructionText(currentRouteSteps[currentStepIndex]));
          }
        }
      }

      // Check off-route (> 60 meters from route polyline)
      if (routeCoordinates.length > 0) {
        let minRouteDist = Infinity;
        for (let rc of routeCoordinates) {
          const d = getDistanceFromLatLonInMeters(lat, lon, rc[0], rc[1]);
          if (d < minRouteDist) minRouteDist = d;
        }
        if (minRouteDist > 60) {
          speakInstruction('You are off route. Recalculating route.');
          calculateRoute(); // Auto-recalculate
        }
      }

    }, err => console.error('GPS watch error:', err), { enableHighAccuracy: true });
  }
}

function getDistanceFromLatLonInMeters(lat1, lon1, lat2, lon2) {
  const R = 6371000; // Radius of earth in meters
  const dLat = (lat2 - lat1) * Math.PI / 180;
  const dLon = (lon2 - lon1) * Math.PI / 180;
  const a = Math.sin(dLat/2) * Math.sin(dLat/2) +
            Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
            Math.sin(dLon/2) * Math.sin(dLon/2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
  return R * c;
}

function stopNavigation() {
  if (currentRouteLayer) {
    mapInstance.removeLayer(currentRouteLayer);
    currentRouteLayer = null;
  }
  if (watchPositionId) {
    navigator.geolocation.clearWatch(watchPositionId);
    watchPositionId = null;
  }
  currentRouteSteps = [];
  currentStepIndex = 0;
  routeCoordinates = [];
  document.getElementById('route-summary').classList.add('hidden');
  speakInstruction('Navigation ended.');
}

function speakInstruction(text, lang = 'en-US') {
  if (isVoiceMuted) return;
  if ('speechSynthesis' in window) {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = lang;
    window.speechSynthesis.speak(utterance);
  }
}
