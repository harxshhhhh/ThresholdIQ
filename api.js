"use strict";

const API_BASE_URL = (window.THRESHOLDIQ_API_URL || "http://localhost:5000/api").replace(/\/$/, "");
const AUTH_TOKEN_KEY = "thresholdIQToken";

function getAuthToken() { return sessionStorage.getItem(AUTH_TOKEN_KEY); }
function setAuthToken(token) { sessionStorage.setItem(AUTH_TOKEN_KEY, token); }
function clearAuth() {
  sessionStorage.removeItem(AUTH_TOKEN_KEY);
  sessionStorage.removeItem("thresholdIQUser");
}

async function apiRequest(endpoint, options = {}) {
  const headers = { "Content-Type": "application/json", ...(options.headers || {}) };
  const token = getAuthToken();
  if (token) headers.Authorization = `Bearer ${token}`;

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, { ...options, headers });
  } catch (error) {
    throw new Error("Cannot reach the ThresholdIQ API. Check that the backend is running and its CLIENT_ORIGIN includes this frontend address.");
  }

  const result = await response.json().catch(() => ({ message: "Invalid server response" }));
  if (!response.ok) throw new Error(result.message || `Request failed (${response.status})`);
  return result;
}

async function registerAccount(data) { return apiRequest("/auth/register", { method: "POST", body: JSON.stringify(data) }); }
async function loginAccount(data) { return apiRequest("/auth/login", { method: "POST", body: JSON.stringify(data) }); }
async function getCurrentUser() { return apiRequest("/auth/me"); }
async function getDevices() { return apiRequest("/devices"); }
async function registerDevice(data) { return apiRequest("/devices", { method: "POST", body: JSON.stringify(data) }); }
async function updateDeviceThresholds(deviceId, min, max) {
  return apiRequest(`/devices/${encodeURIComponent(deviceId)}`, { method: "PUT", body: JSON.stringify({ min, max }) });
}
async function deleteDevice(deviceId) { return apiRequest(`/devices/${encodeURIComponent(deviceId)}`, { method: "DELETE" }); }
async function getSensorReadings(deviceId = "") {
  const query = deviceId ? `?deviceId=${encodeURIComponent(deviceId)}` : "";
  return apiRequest(`/sensors${query}`);
}
async function submitSensorReading(deviceId, value) {
  return apiRequest("/sensors", { method: "POST", body: JSON.stringify({ deviceId, value }) });
}
async function getAlerts() { return apiRequest("/alerts"); }
async function acknowledgeAlert(id) { return apiRequest(`/alerts/${encodeURIComponent(id)}/acknowledge`, { method: "PATCH" }); }
async function resolveAlert(id) { return apiRequest(`/alerts/${encodeURIComponent(id)}/resolve`, { method: "PATCH" }); }
