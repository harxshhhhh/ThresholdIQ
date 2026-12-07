
const API_BASE_URL = "http://localhost:5000/api";

// Common API request function
async function apiRequest(endpoint, options = {}) {
    try {
        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers: {
                "Content-Type": "application/json",
                ...options.headers
            }
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || "API request failed");
        }

        return result;

    } catch (error) {
        console.error("API Error:", error.message);
        throw error;
    }
}

// Get all devices
async function getDevices() {
    return await apiRequest("/devices");
}

// Register a device
async function registerDevice(deviceData) {
    return await apiRequest("/devices", {
        method: "POST",
        body: JSON.stringify(deviceData)
    });
}

// Update device thresholds
async function updateDeviceThresholds(deviceId, min, max) {
    return await apiRequest(`/devices/${encodeURIComponent(deviceId)}`, {
        method: "PUT",
        body: JSON.stringify({ min, max })
    });
}

// Delete device
async function deleteDevice(deviceId) {
    return await apiRequest(`/devices/${encodeURIComponent(deviceId)}`, {
        method: "DELETE"
    });
}

// Get sensor readings
async function getSensorReadings(deviceId = "") {
    const query = deviceId
        ? `?deviceId=${encodeURIComponent(deviceId)}`
        : "";

    return await apiRequest(`/sensors${query}`);
}

// Get alerts
async function getAlerts() {
    return await apiRequest("/alerts");
}
