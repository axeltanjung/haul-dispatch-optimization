import React, { useEffect, useState } from 'react';
import { Clock, Truck, Pickaxe, Activity, AlertTriangle, TrendingUp } from 'lucide-react';
import { fetchDashboard } from '../api/client';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';

const RISK_COLORS = { high: '#ef4444', medium: '#f59e0b', low: '#22c55e' };
const SHOVEL_COLORS = ['#6366f1', '#f59e0b', '#22c55e', '#ef4444', '#8b5cf6', '#06b6d4'];

function StatCard({ icon: Icon, label, value, sub, color }) {
  return (
    <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5 hover:border-gray-600 transition-all">
      <div className="flex items-center justify-between mb-3">
        <span className="text-xs font-medium text-gray-400 uppercase tracking-wide">{label}</span>
        <div className={`w-8 h-8 rounded-lg flex items-center justify-center ${color}`}>
          <Icon className="w-4 h-4 text-white" />
        </div>
      </div>
      <p className="text-2xl font-bold text-white">{value}</p>
      {sub && <p className="text-xs text-gray-500 mt-1">{sub}</p>}
    </div>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboard().then(setData).finally(() => setLoading(false));
  }, []);

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-amber-500" />
      </div>
    );
  }

  if (!data) return <p className="text-gray-500">Failed to load dashboard</p>;

  const { kpis, shovel_stats, dispatch_summary, model_info } = data;

  const shovelData = Object.entries(shovel_stats).map(([id, s]) => ({
    name: id, avg_wait: s.avg_wait, avg_queue: s.avg_queue, loads: s.total_loads,
  }));

  const utilizationData = dispatch_summary.shovel_utilization
    ? Object.entries(dispatch_summary.shovel_utilization).map(([id, u]) => ({
        name: id, value: u.assigned_trucks,
      }))
    : [];

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-xl font-bold text-white">Operations Dashboard</h2>
        <p className="text-sm text-gray-400 mt-1">Real-time fleet dispatch overview</p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard icon={Clock} label="Avg Wait Time" value={`${kpis.avg_wait_time} min`} sub="At shovel queue" color="bg-amber-500" />
        <StatCard icon={Activity} label="Throughput" value={`${kpis.throughput_cycles_per_hour}/hr`} sub="Cycles per hour" color="bg-green-500" />
        <StatCard icon={Truck} label="Fleet Size" value={kpis.total_trucks} sub={`${kpis.total_shovels} shovels active`} color="bg-indigo-500" />
        <StatCard icon={AlertTriangle} label="Bottleneck" value={kpis.bottleneck_shovel || 'None'} sub="Highest avg wait" color="bg-red-500" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
          <h3 className="text-sm font-semibold text-gray-300 mb-4">Avg Wait Time by Shovel</h3>
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={shovelData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
              <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} />
              <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} label={{ value: 'Minutes', angle: -90, position: 'insideLeft', fontSize: 11, fill: '#9ca3af' }} />
              <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px', color: '#f3f4f6' }} />
              <Bar dataKey="avg_wait" fill="#f59e0b" radius={[6, 6, 0, 0]} name="Avg Wait (min)" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
          <h3 className="text-sm font-semibold text-gray-300 mb-4">Truck Assignment Distribution</h3>
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie data={utilizationData} cx="50%" cy="50%" innerRadius={60} outerRadius={100} dataKey="value" paddingAngle={2}>
                {utilizationData.map((_, i) => (
                  <Cell key={i} fill={SHOVEL_COLORS[i % SHOVEL_COLORS.length]} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px', color: '#f3f4f6' }} />
              <Legend wrapperStyle={{ color: '#9ca3af' }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
        <h3 className="text-sm font-semibold text-gray-300 mb-4">Avg Queue Length by Shovel</h3>
        <ResponsiveContainer width="100%" height={240}>
          <BarChart data={shovelData}>
            <CartesianGrid strokeDasharray="3 3" stroke="#374151" />
            <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#9ca3af' }} />
            <YAxis tick={{ fontSize: 11, fill: '#9ca3af' }} />
            <Tooltip contentStyle={{ background: '#1f2937', border: '1px solid #374151', borderRadius: '12px', color: '#f3f4f6' }} />
            <Bar dataKey="avg_queue" fill="#6366f1" radius={[6, 6, 0, 0]} name="Avg Queue" />
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5">
        <h3 className="text-sm font-semibold text-gray-300 mb-3">Model Coefficients (Cox PH)</h3>
        <p className="text-xs text-gray-500 mb-4">C-Index: {model_info.c_index} | Samples: {model_info.n_samples}</p>
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
          {model_info.coefficients && Object.entries(model_info.coefficients).map(([feat, info]) => (
            <div key={feat} className="bg-gray-900 rounded-xl p-3 border border-gray-700">
              <p className="text-xs text-gray-500 truncate">{feat}</p>
              <p className={`text-sm font-bold ${info.coef > 0 ? 'text-red-400' : 'text-green-400'}`}>
                {info.coef > 0 ? '+' : ''}{info.coef}
              </p>
              <p className="text-xs text-gray-600">HR={info.exp_coef}</p>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
