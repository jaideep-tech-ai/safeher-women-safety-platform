import React, { useEffect, useRef } from 'react';
import L from 'leaflet';

function createPinIcon(color, label, pulse = false) {
  const pulseRing = pulse
    ? `<span style="position:absolute;inset:-8px;border-radius:9999px;background:${color};opacity:0.35;animation:ping 1.5s cubic-bezier(0,0,0.2,1) infinite;"></span>`
    : '';
  return L.divIcon({
    className: 'custom-safety-pin',
    html: `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;width:30px;height:30px;">
        ${pulseRing}
        <div style="position:relative;z-index:2;width:26px;height:26px;border-radius:9999px;background:${color};color:#fff;font-size:11px;font-weight:700;display:flex;align-items:center;justify-content:center;border:2.5px solid #fff;box-shadow:0 3px 10px rgba(15,23,42,0.3);">
          ${label}
        </div>
      </div>
    `,
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -14]
  });
}

const RESOURCE_COLORS = {
  safe_zone: '#10b981',
  support_team: '#6366f1',
  hospital: '#0ea5e9',
  police_helpdesk: '#1d4ed8',
  shelter: '#8b5cf6'
};

const RESOURCE_LABELS = {
  safe_zone: 'SZ',
  support_team: 'ST',
  hospital: 'H',
  police_helpdesk: 'PD',
  shelter: 'SH'
};

export default function SafetyMap({
  center = [12.9716, 77.5946],
  userPosition = null,
  alerts = [],
  resources = [],
  responders = [],
  breadcrumb = [],
  heightClass = 'h-80 sm:h-96',
  onMapClick = null
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center,
      zoom: 13,
      zoomControl: true
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    return () => {
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const handler = (e) => {
      onMapClick?.({ lat: Number(e.latlng.lat.toFixed(5)), lng: Number(e.latlng.lng.toFixed(5)) });
    };
    if (onMapClick) {
      map.on('click', handler);
    }
    return () => {
      map.off('click', handler);
    };
  }, [onMapClick]);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const boundsPoints = [];

    // 1. User / self position
    if (userPosition && typeof userPosition.lat === 'number' && typeof userPosition.lng === 'number') {
      const m = L.marker([userPosition.lat, userPosition.lng], {
        icon: createPinIcon('#0f172a', 'YOU', false)
      }).bindPopup(`<strong>Your Location</strong><br/>${userPosition.lat.toFixed(4)}, ${userPosition.lng.toFixed(4)}`);
      m.addTo(group);
      boundsPoints.push([userPosition.lat, userPosition.lng]);
    }

    // 2. Safety resources (Safe Zones, Hospitals, Support Hubs)
    for (const r of resources) {
      const color = RESOURCE_COLORS[r.type] || '#10b981';
      const lbl = RESOURCE_LABELS[r.type] || 'SZ';
      const m = L.marker([r.lat, r.lng], {
        icon: createPinIcon(color, lbl, false)
      }).bindPopup(
        `<div style="min-width:170px">
          <strong>${r.name}</strong><br/>
          <span style="color:#475569;font-size:12px">${r.type.replace('_', ' ').toUpperCase()} • ${r.hours}</span><br/>
          <span style="font-size:12px">${r.address}</span><br/>
          <span style="font-size:12px;font-weight:600">Tel: ${r.phone}</span>
        </div>`
      );
      m.addTo(group);
    }

    // 3. Active Verified Responders / Volunteers
    for (const v of responders) {
      const m = L.marker([v.lat, v.lng], {
        icon: createPinIcon('#7c3aed', v.volunteerType === 'support_team' ? 'TM' : 'V', false)
      }).bindPopup(
        `<div>
          <strong>${v.name}</strong> (${v.badgeCode})<br/>
          <span style="font-size:12px">${v.organization}</span><br/>
          <span style="font-size:12px;color:#059669">${v.availability.replace('_', ' ').toUpperCase()}</span>
        </div>`
      );
      m.addTo(group);
    }

    // 4. Alerts (Active SOS pulsing pins)
    for (const a of alerts) {
      const isOpen = ['active', 'acknowledged', 'en_route', 'arrived'].includes(a.status);
      const color = a.status === 'active' ? '#e11d48' : isOpen ? '#f59e0b' : '#64748b';
      const m = L.marker([a.currentLat, a.currentLng], {
        icon: createPinIcon(color, 'SOS', isOpen)
      }).bindPopup(
        `<div style="min-width:180px">
          <strong style="color:#be123c">SOS #${a.id} — ${a.category}</strong><br/>
          <span style="font-size:12px">User: ${a.userName}</span><br/>
          <span style="font-size:12px">Status: <b>${a.status.toUpperCase()}</b></span><br/>
          <span style="font-size:12px">${a.addressLabel}</span>
          ${a.assignedVolunteer ? `<br/><span style="font-size:12px;color:#4f46e5">Responder: ${a.assignedVolunteer.name}</span>` : ''}
        </div>`
      );
      m.addTo(group);
      boundsPoints.push([a.currentLat, a.currentLng]);

      if (a.assignedVolunteer?.lat && a.assignedVolunteer?.lng) {
        L.polyline(
          [
            [a.assignedVolunteer.lat, a.assignedVolunteer.lng],
            [a.currentLat, a.currentLng]
          ],
          { color: '#6366f1', weight: 2.5, dashArray: '6 6' }
        ).addTo(group);
      }
    }

    // 5. Live location breadcrumb polyline
    if (breadcrumb.length > 1) {
      L.polyline(
        breadcrumb.map((p) => [p.lat, p.lng]),
        { color: '#e11d48', weight: 3.5, opacity: 0.85 }
      ).addTo(group);
    }

    if (boundsPoints.length === 1) {
      map.setView(boundsPoints[0], 14, { animate: true });
    } else if (boundsPoints.length > 1) {
      map.fitBounds(boundsPoints, { padding: [40, 40], maxZoom: 15 });
    }
  }, [userPosition, alerts, resources, responders, breadcrumb]);

  return (
    <div className="relative rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-slate-100">
      <div ref={containerRef} className={`w-full ${heightClass}`} />
      <div className="bg-white/95 backdrop-blur px-3 py-2 border-t border-slate-200 flex flex-wrap items-center gap-3 text-xs text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-rose-600 inline-block" /> Active SOS
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-violet-600 inline-block" /> Verified Volunteer
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Safe Zone
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-full bg-indigo-500 inline-block" /> Support Hub
        </span>
        {onMapClick && (
          <span className="ml-auto text-slate-500 italic">Tip: Click anywhere on map to update simulated GPS pin</span>
        )}
      </div>
    </div>
  );
}
