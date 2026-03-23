import axios from 'axios';

const API_BASE = '/api';
const api = axios.create({ baseURL: API_BASE });

export async function fetchDashboard() {
  const { data } = await api.get('/dashboard');
  return data;
}

export async function fetchTrucks() {
  const { data } = await api.get('/trucks');
  return data;
}

export async function fetchShovels() {
  const { data } = await api.get('/shovels');
  return data;
}

export async function predictWaitTime(payload) {
  const { data } = await api.post('/predict_wait_time', payload);
  return data;
}

export async function recommendShovel(payload) {
  const { data } = await api.post('/recommend_shovel', payload);
  return data;
}

export async function dispatchAll(payload = {}) {
  const { data } = await api.post('/dispatch_all', payload);
  return data;
}

export async function simulate(payload) {
  const { data } = await api.post('/simulate', payload);
  return data;
}

export async function fetchKMCurve(shovelId) {
  const params = shovelId ? { shovel_id: shovelId } : {};
  const { data } = await api.get('/km_curve', { params });
  return data;
}

export async function fetchAllShovelKMCurves() {
  const { data } = await api.get('/shovel_km_curves');
  return data;
}

export async function fetchModelInfo() {
  const { data } = await api.get('/model_info');
  return data;
}
