import React, { useState, useCallback } from 'react';
import { SlidersHorizontal, RotateCcw, Play, TrendingDown, TrendingUp } from 'lucide-react';
import { simulate } from '../api/client';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  Legend, RadarChart, PolarGrid, PolarAngleAxis, PolarRadiusAxis, Radar,
} from 'recharts';

const DEFAULTS = {
  n_trucks: 30,
  traffic_index: 0.5,
  shift: 'day',
  shovel_productivity_modifier: 1.0,
  queue_modifier: 1.0,
};

export default function SimulationPanel() {
  const [params, setParams] = useState({ ...DEFAULTS });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);

  const runSimulation = useCallback(async () => {
    setLoading(true);
    try {
      const data = await simulate(params);
      setResult(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [params]);

  const reset = () => {
    setParams({ ...DEFAULTS });
    setResult(null);
  };

  const updateParam = (key, value) => {
    setParams((prev) => ({ ...prev, [key]: value }));
  };

  const comparisonData = result ? [
    { metric: 'Avg Wait', baseline: result.baseline.avg_wait_time, simulated: result.simulated.summary.avg_wait_time },
    { metric: 'Total Idle', baseline: result.baseline.total_idle_time, simulated: result.simulated.summary.total_idle_time },
    { metric: 'Throughput', baseline: result.baseline.throughput_cycles_per_hour, simulated: result.simulated.summary.throughput_cycles_per_hour },
  ] : [];

  const shovelCompare = result && result.simulated.summary.shovel_utilization
    ? Object.entries(result.simulated.summary.shovel_utilization).map(([sid, u]) => ({
        shovel: sid,
        sim_trucks: u.assigned_trucks,
        base_trucks: result.baseline.shovel_utilization?.[sid]?.assigned_trucks || 0,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">What-If Simulation</h2>
        <p className="text-sm text-gray-400 mt-1">Adjust fleet and operational parameters to see impact on dispatch</p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-1 space-y-4">
          <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
            <div className="flex items-center justify-between mb-5">
              <h3 className="text-sm font-semibold text-gray-300">Parameters</h3>
              <button onClick={reset} className="text-xs text-gray-500 hover:text-gray-300 flex items-center gap-1">
                <RotateCcw className="w-3 h-3" /> Reset
              </button>
            </div>

            <div className="space-y-5">
              <div>
                <div className="flex justify-between mb-1.5">
                  <label className="text-xs text-gray-400">Number of Trucks</label>
                  <span className="text-xs font-medium text-white">{params.n_trucks}</span>
                </div>
                <input type="range" min="5" max="80" step="1" value={params.n_trucks}
                  onChange={(e) => updateParam('n_trucks', parseInt(e.target.value))}
                  className="w-full h-1.5 bg-gray-600 rounded-full appearance-none cursor-pointer accent-amber-500"
                />
                <div className="flex justify-between text-[10px] text-gray-600 mt-0.5">
                  <span>5</span><span>80</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1.5">
                  <label className="text-xs text-gray-400">Traffic Congestion</label>
                  <span className="text-xs font-medium text-white">{params.traffic_index.toFixed(2)}</span>
                </div>
                <input type="range" min="0" max="1" step="0.05" value={params.traffic_index}
                  onChange={(e) => updateParam('traffic_index', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-gray-600 rounded-full appearance-none cursor-pointer accent-amber-500"
                />
                <div className="flex justify-between text-[10px] text-gray-600 mt-0.5">
                  <span>Clear</span><span>Heavy</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1.5">
                  <label className="text-xs text-gray-400">Shovel Productivity</label>
                  <span className="text-xs font-medium text-white">{(params.shovel_productivity_modifier * 100).toFixed(0)}%</span>
                </div>
                <input type="range" min="0.3" max="2.0" step="0.05" value={params.shovel_productivity_modifier}
                  onChange={(e) => updateParam('shovel_productivity_modifier', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-gray-600 rounded-full appearance-none cursor-pointer accent-amber-500"
                />
                <div className="flex justify-between text-[10px] text-gray-600 mt-0.5">
                  <span>30%</span><span>200%</span>
                </div>
              </div>

              <div>
                <div className="flex justify-between mb-1.5">
                  <label className="text-xs text-gray-400">Queue Congestion</label>
                  <span className="text-xs font-medium text-white">{params.queue_modifier.toFixed(1)}x</span>
                </div>
                <input type="range" min="0.5" max="3.0" step="0.1" value={params.queue_modifier}
                  onChange={(e) => updateParam('queue_modifier', parseFloat(e.target.value))}
                  className="w-full h-1.5 bg-gray-600 rounded-full appearance-none cursor-pointer accent-amber-500"
                />
                <div className="flex justify-between text-[10px] text-gray-600 mt-0.5">
                  <span>Low</span><span>3x</span>
                </div>
              </div>

              <div>
                <label className="text-xs text-gray-400 block mb-1.5">Shift</label>
                <select value={params.shift} onChange={(e) => updateParam('shift', e.target.value)}
                  className="w-full px-3 py-2 bg-gray-700 border border-gray-600 rounded-xl text-sm text-gray-200 focus:outline-none focus:ring-2 focus:ring-amber-500"
                >
                  <option value="day">Day Shift</option>
                  <option value="night">Night Shift</option>
                </select>
              </div>
            </div>

            <button
              onClick={runSimulation}
              disabled={loading}
              className="w-full mt-5 flex items-center justify-center gap-2 px-4 py-2.5 bg-amber-500 text-gray-900 text-sm font-semibold rounded-xl hover:bg-amber-400 disabled:bg-gray-600 disabled:text-gray-400 disabled:cursor-not-allowed transition-colors"
            >
              {loading ? (
                <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-gray-900" />
              ) : (
                <><Play className="w-4 h-4" /> Run Simulation</>
              )}
            </button>
          </div>
        </div>

        <div className="lg:col-span-2 space-y-4">
          {result ? (
            <>
              <div className="grid grid-cols-3 gap-4">
                <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
                  <p className="text-xs text-gray-400">Avg Wait Change</p>
                  <p className={`text-xl font-bold mt-1 ${result.impact.avg_wait_change > 0 ? 'text-red-400' : 'text-green-400'}`}>
                    {result.impact.avg_wait_change > 0 ? '+' : ''}{result.impact.avg_wait_change} min
                  </p>
                </div>
                <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
                  <p className="text-xs text-gray-400">Throughput Change</p>
                  <p className={`text-xl font-bold mt-1 ${result.impact.throughput_change > 0 ? 'text-green-400' : 'text-red-400'}`}>
                    {result.impact.throughput_change > 0 ? '+' : ''}{result.impact.throughput_change}/hr
                  </p>
                </div>
                <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
                  <p className="text-xs text-gray-400">Idle Time Change</p>
                  <p className={`text-xl font-bold mt-1 ${result.impact.idle_time_change > 0 ? 'text-red-400' : 'text-green-400'}`}>
                    {result.impact.idle_time_change > 0 ? '+' : ''}{result.impact.idle_time_change} min
                  </p>
                </div>
              </div>

              <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
                <h3 className="text-sm font-semibold text-gray-300 mb-4">Baseline vs Simulated</h3>
                <ResponsiveContainer width="100%" height={300}>
                  <BarChart data={comparisonData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="metric" tick={{ fontSize: 12, fill: '#9ca3af' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
                    <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px', color: '#f3f4f6' }} />
                    <Legend wrapperStyle={{ color: '#9ca3af' }} />
                    <Bar dataKey="baseline" fill="#6366f1" radius={[6, 6, 0, 0]} name="Baseline" />
                    <Bar dataKey="simulated" fill="#f59e0b" radius={[6, 6, 0, 0]} name="Simulated" />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
                <h3 className="text-sm font-semibold text-gray-300 mb-4">Shovel Assignment Comparison</h3>
                <ResponsiveContainer width="100%" height={260}>
                  <BarChart data={shovelCompare}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
                    <XAxis dataKey="shovel" tick={{ fontSize: 11, fill: '#9ca3af' }} />
                    <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
                    <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px', color: '#f3f4f6' }} />
                    <Legend wrapperStyle={{ color: '#9ca3af' }} />
                    <Bar dataKey="base_trucks" fill="#6366f1" name="Baseline Trucks" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="sim_trucks" fill="#f59e0b" name="Simulated Trucks" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>

              <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
                <h3 className="text-sm font-semibold text-gray-300 mb-3">Simulation Parameters</h3>
                <div className="grid grid-cols-3 gap-3">
                  {Object.entries(result.parameters).filter(([k]) => k !== 'disabled_shovels' && k !== 'simulated_queues').map(([k, v]) => (
                    <div key={k} className="bg-gray-900 rounded-xl p-2.5 border border-gray-700">
                      <p className="text-[10px] text-gray-500">{k.replace(/_/g, ' ')}</p>
                      <p className="text-sm font-medium text-gray-200">{typeof v === 'number' ? v.toFixed(2) : String(v)}</p>
                    </div>
                  ))}
                </div>
              </div>
            </>
          ) : (
            <div className="bg-gray-800 rounded-2xl border border-gray-700 p-12 flex flex-col items-center justify-center text-center">
              <SlidersHorizontal className="w-12 h-12 text-gray-600 mb-4" />
              <h3 className="text-lg font-semibold text-gray-300">Configure Simulation</h3>
              <p className="text-sm text-gray-500 mt-2 max-w-md">
                Adjust fleet size, traffic, and shovel productivity to see how changes affect dispatch efficiency.
              </p>
              <div className="mt-6 grid grid-cols-2 gap-3 text-left">
                <div className="bg-red-500/5 rounded-xl p-3 border border-red-500/10">
                  <TrendingDown className="w-4 h-4 text-red-400 mb-1" />
                  <p className="text-xs text-red-300 font-medium">More trucks / congestion</p>
                  <p className="text-[10px] text-red-400/70 mt-0.5">Increases wait times</p>
                </div>
                <div className="bg-green-500/5 rounded-xl p-3 border border-green-500/10">
                  <TrendingUp className="w-4 h-4 text-green-400 mb-1" />
                  <p className="text-xs text-green-300 font-medium">Higher productivity</p>
                  <p className="text-[10px] text-green-400/70 mt-0.5">Reduces wait times</p>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
