import React, { useState } from 'react';
import { LayoutDashboard, Truck, Shovel, SlidersHorizontal, Activity } from 'lucide-react';
import Dashboard from './components/Dashboard';
import DispatchPanel from './components/DispatchPanel';
import ShovelAnalytics from './components/ShovelAnalytics';
import SimulationPanel from './components/SimulationPanel';

const NAV_ITEMS = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'dispatch', label: 'Dispatch', icon: Truck },
  { id: 'shovels', label: 'Shovel Analytics', icon: Shovel },
  { id: 'simulation', label: 'Simulation', icon: SlidersHorizontal },
];

export default function App() {
  const [activeView, setActiveView] = useState('dashboard');

  const renderView = () => {
    switch (activeView) {
      case 'dashboard': return <Dashboard />;
      case 'dispatch': return <DispatchPanel />;
      case 'shovels': return <ShovelAnalytics />;
      case 'simulation': return <SimulationPanel />;
      default: return <Dashboard />;
    }
  };

  return (
    <div className="flex h-screen bg-gray-900 text-gray-100">
      <aside className="w-64 bg-gray-950 border-r border-gray-800 flex flex-col">
        <div className="p-6 border-b border-gray-800">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-amber-500 rounded-xl flex items-center justify-center">
              <Activity className="w-5 h-5 text-gray-900" />
            </div>
            <div>
              <h1 className="text-sm font-bold text-white">TruckDispatch</h1>
              <p className="text-xs text-gray-500">Survival-Based AI</p>
            </div>
          </div>
        </div>
        <nav className="flex-1 p-4 space-y-1">
          {NAV_ITEMS.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              onClick={() => setActiveView(id)}
              className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all ${
                activeView === id
                  ? 'bg-amber-500/10 text-amber-400 border border-amber-500/20'
                  : 'text-gray-400 hover:bg-gray-800 hover:text-gray-200'
              }`}
            >
              <Icon className="w-4.5 h-4.5" />
              {label}
            </button>
          ))}
        </nav>
        <div className="p-4 border-t border-gray-800">
          <div className="bg-gray-800/50 rounded-xl p-3">
            <p className="text-xs font-medium text-gray-400">Model: Cox PH</p>
            <p className="text-xs text-gray-600 mt-1">lifelines + dispatch optimizer</p>
          </div>
        </div>
      </aside>
      <main className="flex-1 overflow-y-auto">
        <div className="p-8">{renderView()}</div>
      </main>
    </div>
  );
}
