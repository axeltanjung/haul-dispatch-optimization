import React, { useEffect, useState } from 'react';
import { Shovel } from 'lucide-react';
import { fetchShovels, fetchAllShovelKMCurves, fetchKMCurve } from '../api/client';
import {
  LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, BarChart, Bar, AreaChart, Area,
} from 'recharts';

const COLORS = ['#6366f1', '#f59e0b', '#22c55e', '#ef4444', '#8b5cf6', '#06b6d4'];

export default function ShovelAnalytics() {
  const [shovels, setShovels] = useState([]);
  const [kmCurves, setKmCurves] = useState({});
  const [globalKm, setGlobalKm] = useState(null);
  const [selectedShovel, setSelectedShovel] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      fetchShovels(),
      fetchAllShovelKMCurves(),
      fetchKMCurve(),
    ]).then(([s, km, gkm]) => {
      setShovels(s);
      setKmCurves(km);
      setGlobalKm(gkm);
      if (s.length > 0) setSelectedShovel(s[0].shovel_id);
    }).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500" />
      </div>
    );
  }

  const survivalChartData = [];
  if (Object.keys(kmCurves).length > 0) {
    const firstKey = Object.keys(kmCurves)[0];
    const times = kmCurves[firstKey].times.filter((_, i) => i % 3 === 0);
    times.forEach((t) => {
      const point = { time: t };
      Object.entries(kmCurves).forEach(([sid, curve]) => {
        const idx = curve.times.findIndex((ct) => ct >= t);
        point[sid] = idx >= 0 ? +(curve.survival[idx] * 100).toFixed(1) : null;
      });
      survivalChartData.push(point);
    });
  }

  const queueData = shovels.map((s) => ({
    name: s.shovel_id,
    avg_queue: s.avg_queue || 0,
    avg_wait: s.avg_wait || 0,
    utilization: s.utilization_pct || 0,
  }));

  const selected = shovels.find((s) => s.shovel_id === selectedShovel);

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Shovel Analytics</h2>
        <p className="text-sm text-gray-400 mt-1">Queue distribution, utilization, and waiting time survival curves</p>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        {shovels.map((s, i) => (
          <button
            key={s.shovel_id}
            onClick={() => setSelectedShovel(s.shovel_id)}
            className={`rounded-xl p-3 border transition-all text-left ${
              selectedShovel === s.shovel_id
                ? 'bg-amber-500/10 border-amber-500/30'
                : 'bg-gray-800 border-gray-700 hover:border-gray-600'
            }`}
          >
            <div className="flex items-center gap-2 mb-2">
              <div className="w-2 h-2 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />
              <p className="text-xs font-semibold text-gray-300">{s.shovel_id}</p>
            </div>
            <p className="text-[10px] text-gray-500">{s.model}</p>
            <p className="text-sm font-bold text-white mt-1">{s.avg_wait || '—'} min</p>
            <p className="text-[10px] text-gray-500">avg wait</p>
          </button>
        ))}
      </div>

      <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
        <h3 className="text-sm font-semibold text-gray-300 mb-1">Waiting Time Survival Curves (All Shovels)</h3>
        <p className="text-xs text-gray-500 mb-4">P(still waiting after X minutes) — lower is better</p>
        <ResponsiveContainer width="100%" height={360}>
          <LineChart data={survivalChartData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="time" tick={{ fontSize: 11, fill: '#9ca3af' }}
              label={{ value: 'Minutes', position: 'insideBottom', offset: -5, fontSize: 11, fill: '#9ca3af' }}
            />
            <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} domain={[0, 100]}
              label={{ value: 'Survival %', angle: -90, position: 'insideLeft', fontSize: 11, fill: '#9ca3af' }}
            />
            <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px', color: '#f3f4f6' }} />
            <Legend wrapperStyle={{ color: '#9ca3af' }} />
            {Object.keys(kmCurves).map((sid, i) => (
              <Line key={sid} type="monotone" dataKey={sid} stroke={COLORS[i % COLORS.length]}
                strokeWidth={2} dot={false} name={sid}
              />
            ))}
          </LineChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
          <h3 className="text-sm font-semibold text-gray-300 mb-4">Queue Distribution</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={queueData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} />
              <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
              <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px', color: '#f3f4f6' }} />
              <Bar dataKey="avg_queue" fill="#6366f1" radius={[6, 6, 0, 0]} name="Avg Queue Length" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
          <h3 className="text-sm font-semibold text-gray-300 mb-4">Utilization Rate (%)</h3>
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={queueData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} />
              <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} domain={[0, 30]} />
              <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px', color: '#f3f4f6' }} />
              <Bar dataKey="utilization" fill="#22c55e" radius={[6, 6, 0, 0]} name="Utilization %" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

      {selected && (
        <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
          <h3 className="text-sm font-semibold text-gray-300 mb-2">
            <Shovel className="w-4 h-4 inline mr-2" />
            {selected.shovel_id} — {selected.model}
          </h3>
          <div className="grid grid-cols-4 gap-4 mt-4">
            <div className="bg-gray-900 rounded-xl p-3 border border-gray-700">
              <p className="text-xs text-gray-500">Productivity</p>
              <p className="text-lg font-bold text-white">{selected.productivity} t/hr</p>
            </div>
            <div className="bg-gray-900 rounded-xl p-3 border border-gray-700">
              <p className="text-xs text-gray-500">Reliability</p>
              <p className="text-lg font-bold text-white">{(selected.reliability * 100).toFixed(1)}%</p>
            </div>
            <div className="bg-gray-900 rounded-xl p-3 border border-gray-700">
              <p className="text-xs text-gray-500">Avg Wait</p>
              <p className={`text-lg font-bold ${(selected.avg_wait || 0) > 10 ? 'text-red-400' : 'text-green-400'}`}>{selected.avg_wait || '—'} min</p>
            </div>
            <div className="bg-gray-900 rounded-xl p-3 border border-gray-700">
              <p className="text-xs text-gray-500">Total Loads</p>
              <p className="text-lg font-bold text-white">{selected.total_loads || '—'}</p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
