import React, { useState } from 'react';
import { KundliProfile } from '../types/astro';
import { User, MapPin, Calendar, Clock, Plus, Check } from 'lucide-react';

interface Props {
  profiles: KundliProfile[];
  activeProfileId: string;
  onSelectProfile: (id: string) => void;
  onAddProfile: (profile: KundliProfile) => void;
}

const CITY_PRESETS = [
  { name: 'New Delhi, India', lat: 28.6139, lon: 77.2090, tz: 5.5 },
  { name: 'Mumbai, India', lat: 19.0760, lon: 72.8777, tz: 5.5 },
  { name: 'Bengaluru, India', lat: 12.9716, lon: 77.5946, tz: 5.5 },
  { name: 'San Francisco, CA, USA', lat: 37.7749, lon: -122.4194, tz: -8.0 },
  { name: 'New York, NY, USA', lat: 40.7128, lon: -74.0060, tz: -5.0 },
  { name: 'London, UK', lat: 51.5074, lon: -0.1278, tz: 0.0 },
  { name: 'Dubai, UAE', lat: 25.2048, lon: 55.2708, tz: 4.0 },
  { name: 'Tokyo, Japan', lat: 35.6762, lon: 139.6503, tz: 9.0 },
];

export const KundliManager: React.FC<Props> = ({
  profiles,
  activeProfileId,
  onSelectProfile,
  onAddProfile,
}) => {
  const [showNewModal, setShowNewModal] = useState(false);
  const [name, setName] = useState('');
  const [gender, setGender] = useState<'male' | 'female' | 'other'>('male');
  const [dob, setDob] = useState('1995-05-20');
  const [tob, setTob] = useState('12:00');
  const [place, setPlace] = useState('New Delhi, India');
  const [lat, setLat] = useState(28.6139);
  const [lon, setLon] = useState(77.2090);
  const [tz, setTz] = useState(5.5);
  const [notes, setNotes] = useState('');

  const handleCitySelect = (e: React.ChangeEvent<HTMLSelectElement>) => {
    const selected = CITY_PRESETS.find((c) => c.name === e.target.value);
    if (selected) {
      setPlace(selected.name);
      setLat(selected.lat);
      setLon(selected.lon);
      setTz(selected.tz);
    }
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newProfile: KundliProfile = {
      id: `profile-${Date.now()}`,
      name: name.trim(),
      gender,
      date_of_birth: dob,
      time_of_birth: tob,
      place_name: place,
      latitude: Number(lat),
      longitude: Number(lon),
      timezone: Number(tz),
      notes: notes.trim(),
      created_at: new Date().toISOString(),
    };

    onAddProfile(newProfile);
    setShowNewModal(false);
    setName('');
    setNotes('');
  };

  return (
    <div className="w-full space-y-4">
      {/* Profile Selector Tabs & Add button */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-semibold text-slate-400 mr-1 flex items-center gap-1.5">
            <User size={14} className="text-sky-400" /> Active Kundli:
          </span>

          {profiles.map((p) => {
            const isCurrent = p.id === activeProfileId;
            return (
              <button
                key={p.id}
                onClick={() => onSelectProfile(p.id)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-lg text-xs font-medium transition-all ${
                  isCurrent
                    ? 'bg-blue-600 text-white shadow-md shadow-blue-500/20 ring-1 ring-blue-400'
                    : 'bg-slate-950 text-slate-300 hover:bg-slate-800 border border-slate-800'
                }`}
              >
                <span>{p.name}</span>
                {isCurrent && <Check size={12} className="text-blue-200" />}
              </button>
            );
          })}
        </div>

        <button
          onClick={() => setShowNewModal(true)}
          className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-xs font-semibold text-white shadow-sm transition-all"
        >
          <Plus size={14} /> New Birth Chart
        </button>
      </div>

      {/* Modal for adding a new chart profile */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-700 bg-slate-900 shadow-2xl p-6 space-y-5 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-center justify-between border-b border-slate-800 pb-3">
              <h3 className="text-sm font-bold text-slate-100 flex items-center gap-2">
                <Calendar size={16} className="text-sky-400" /> Generate New Vedic Kundli Chart
              </h3>
              <button
                onClick={() => setShowNewModal(false)}
                className="text-slate-400 hover:text-slate-200 text-xs"
              >
                ✕ Close
              </button>
            </div>

            <form onSubmit={handleCreate} className="space-y-4 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Full Name *</label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. John Doe"
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-300 mb-1">Gender</label>
                  <select
                    value={gender}
                    onChange={(e) => setGender(e.target.value as any)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                  >
                    <option value="male">Male</option>
                    <option value="female">Female</option>
                    <option value="other">Other</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-medium text-slate-300 mb-1">Date of Birth *</label>
                  <input
                    type="date"
                    required
                    value={dob}
                    onChange={(e) => setDob(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>

                <div>
                  <label className="block font-medium text-slate-300 mb-1">Time of Birth (24h) *</label>
                  <input
                    type="time"
                    required
                    value={tob}
                    onChange={(e) => setTob(e.target.value)}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-300 mb-1">City Preset</label>
                <select
                  onChange={handleCitySelect}
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-sky-400 font-medium focus:outline-none focus:border-blue-500"
                >
                  <option value="">Select popular coordinates preset...</option>
                  {CITY_PRESETS.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} (UTC {c.tz >= 0 ? `+${c.tz}` : c.tz})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-3 gap-2">
                <div>
                  <label className="block font-medium text-slate-400 mb-1 text-[11px]">Latitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={lat}
                    onChange={(e) => setLat(parseFloat(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-1.5 text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-400 mb-1 text-[11px]">Longitude</label>
                  <input
                    type="number"
                    step="0.0001"
                    required
                    value={lon}
                    onChange={(e) => setLon(parseFloat(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-1.5 text-slate-100 font-mono"
                  />
                </div>
                <div>
                  <label className="block font-medium text-slate-400 mb-1 text-[11px]">Timezone (UTC)</label>
                  <input
                    type="number"
                    step="0.5"
                    required
                    value={tz}
                    onChange={(e) => setTz(parseFloat(e.target.value))}
                    className="w-full rounded-lg bg-slate-950 border border-slate-800 px-2 py-1.5 text-slate-100 font-mono"
                  />
                </div>
              </div>

              <div>
                <label className="block font-medium text-slate-300 mb-1">Notes / Tags</label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="e.g. Astro research profile"
                  className="w-full rounded-lg bg-slate-950 border border-slate-800 px-3 py-2 text-slate-100 focus:outline-none focus:border-blue-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-800">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-300 font-medium"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow-md shadow-blue-500/20"
                >
                  Calculate Ephemeris
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
