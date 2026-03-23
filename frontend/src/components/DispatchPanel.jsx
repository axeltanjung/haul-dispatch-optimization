import React, { useEffect, useState, useCallback } from 'react';
import { Truck, RefreshCw, ArrowRight } from 'lucide-react';
import { dispatchAll, fetchTrucks } from '../api/client';

const RISK_BADGE = {
  low: 'bg-green-500/10 text-green-400 border-green-500/20',
  medium: 'bg-amber-500/10 text-amber-400 border-amber-500/20',
  high: 'bg-red-500/10 text-red-400 border-red-500/20',
  unknown: 'bg-gray-500/10 text-gray-400 border-gray-500/20',
};

export default function DispatchPanel() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [traffic, setTraffic] = useState(0.5);
  const [shift, setShift] = useState('day');
  const [threshold, setThreshold] = useState(10);

  const runDispatch = useCallback(async () => {
    setLoading(true);
    try {
      const data = await dispatchAll({ traffic_index: traffic, shift });
      setResult(data);
    } catch (e) {
      console.error(e);
    } finally {
      setLoading(false);
    }
  }, [traffic, shift]);

  useEffect(() => {
    runDispatch();
  }, []);

  if (loading && !result) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500" />
      </div>
    );
  }

  const assignments = result?.assignments || [];
  const summary = result?.summary || {};

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Dispatch Panel</h2>
          <p className="text-sm text-gray-400 mt-1">Optimal truck-to-shovel assignments based on survival predictions</p>
        </div>
        <button
          onClick={runDispatch}
          disabled={loading}
          className="flex items-center gap-2 px-4 py-2 bg-amber-500 text-gray-900 font-medium text-sm rounded-xl hover:bg-amber-400 disabled:opacity-50 transition-colors"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          Re-dispatch
        </button>
      </div>

      <div className="flex items-center gap-4 bg-gray-800 rounded-xl border border-gray-700 p-4">
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-400">Traffic:</label>
          <input type="range" min="0" max="1" step="0.05" value={traffic}
            onChange={(e) => setTraffic(parseFloat(e.target.value))}
            className="w-28 h-1.5 bg-gray-600 rounded-full appearance-none cursor-pointer accent-amber-500"
          />
          <span className="text-xs text-gray-300 w-8">{traffic.toFixed(2)}</span>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-400">Shift:</label>
          <select value={shift} onChange={(e) => setShift(e.target.value)}
            className="px-2 py-1 bg-gray-700 border border-gray-600 rounded-lg text-xs text-gray-200 focus:outline-none"
          >
            <option value="day">Day</option>
            <option value="night">Night</option>
          </select>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-xs text-gray-400">Threshold (min):</label>
          <input type="number" min="1" max="60" value={threshold}
            onChange={(e) => setThreshold(parseInt(e.target.value) || 10)}
            className="w-14 px-2 py-1 bg-gray-700 border border-gray-600 rounded-lg text-xs text-gray-200 focus:outline-none"
          />
        </div>
        <button onClick={runDispatch} className="ml-auto px-3 py-1.5 bg-gray-700 text-gray-300 text-xs rounded-lg hover:bg-gray-600">
          Apply
        </button>
      </div>

      <div className="grid grid-cols-4 gap-4">
        <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
          <p className="text-xs text-gray-400">Avg Wait</p>
          <p className="text-xl font-bold text-amber-400 mt-1">{summary.avg_wait_time} min</p>
        </div>
        <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
          <p className="text-xs text-gray-400">Total Idle</p>
          <p className="text-xl font-bold text-red-400 mt-1">{summary.total_idle_time} min</p>
        </div>
        <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
          <p className="text-xs text-gray-400">Throughput</p>
          <p className="text-xl font-bold text-green-400 mt-1">{summary.throughput_cycles_per_hour}/hr</p>
        </div>
        <div className="bg-gray-800 rounded-xl border border-gray-700 p-4">
          <p className="text-xs text-gray-400">Bottleneck</p>
          <p className="text-xl font-bold text-indigo-400 mt-1">{summary.bottleneck_shovel}</p>
        </div>
      </div>

      <div className="bg-gray-800 rounded-2xl border border-gray-700 overflow-hidden">
        <div className="p-5 border-b border-gray-700">
          <h3 className="text-sm font-semibold text-gray-300">Truck Assignments</h3>
          <p className="text-xs text-gray-500 mt-1">
            {assignments.filter(a => a.risk_level === 'high').length} high-risk |{' '}
            {assignments.filter(a => a.expected_wait > threshold).length} above {threshold}-min threshold
          </p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-xs text-gray-500 uppercase tracking-wide border-b border-gray-700">
                <th className="text-left px-5 py-3">Truck</th>
                <th className="text-left px-5 py-3">Model</th>
                <th className="text-left px-5 py-3">Best Shovel</th>
                <th className="text-right px-5 py-3">Expected Wait</th>
                <th className="text-right px-5 py-3">Total Delay</th>
                <th className="text-right px-5 py-3">P(Served {'<'}{threshold}m)</th>
                <th className="text-center px-5 py-3">Risk</th>
                <th className="text-left px-5 py-3">Alternatives</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-700/50">
              {assignments.map((a) => {
                const overThreshold = a.expected_wait > threshold;
                return (
                  <tr key={a.truck_id} className={`hover:bg-gray-750 ${overThreshold ? 'bg-red-500/5' : ''}`}>
                    <td className="px-5 py-3 font-medium text-white">{a.truck_id}</td>
                    <td className="px-5 py-3 text-gray-400">{a.truck_model}</td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-amber-500/10 text-amber-400 rounded-lg text-xs font-semibold">
                        <Truck className="w-3 h-3" /> {a.recommended_shovel}
                      </span>
                    </td>
                    <td className={`px-5 py-3 text-right font-semibold ${a.expected_wait > 20 ? 'text-red-400' : a.expected_wait > 10 ? 'text-amber-400' : 'text-green-400'}`}>
                      {a.expected_wait} min
                    </td>
                    <td className="px-5 py-3 text-right text-gray-300">{a.total_delay} min</td>
                    <td className="px-5 py-3 text-right text-gray-300">
                      {(a.prob_served_10min * 100).toFixed(0)}%
                    </td>
                    <td className="px-5 py-3 text-center">
                      <span className={`inline-flex px-2 py-0.5 rounded-full text-xs font-semibold border ${RISK_BADGE[a.risk_level]}`}>
                        {a.risk_level.toUpperCase()}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-xs text-gray-500">
                      {a.alternatives?.slice(0, 2).map((alt, i) => (
                        <span key={i} className="mr-2">{alt.shovel_id} ({alt.expected_wait}m)</span>
                      ))}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
