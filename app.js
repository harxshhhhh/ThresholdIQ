
/* ThresholdIQ dashboard logic - browser-local demonstration */

"use strict";

const STORAGE_KEY = "thresholdIQState_v1";
const THEME_KEY = "thresholdIQTheme";
const OFFLINE_AFTER_MS = 30000;

const $ = (id) => document.getElementById(id);


// DEFAULT APPLICATION DATA

const defaultState = {
    devices: [
        {
            id: "dev-1",
            name: "Temperature Sensor 01",
            type: "Temperature",
            unit: "°C",
            value: 65,
            min: 20,
            max: 80,
            online: true,
            lastSeen: Date.now(),
            history: []
        },
        {
            id: "dev-2",
            name: "Pressure Sensor 01",
            type: "Pressure",
            unit: "bar",
            value: 72,
            min: 30,
            max: 90,
            online: true,
            lastSeen: Date.now(),
            history: []
        },
        {
            id: "dev-3",
            name: "Humidity Sensor 01",
            type: "Humidity",
            unit: "%",
            value: 48,
            min: 25,
            max: 70,
            online: true,
            lastSeen: Date.now(),
            history: []
        }
    ],

    alerts: [],
    maintenance: [],
    activity: [],
    notifications: [],
    soundEnabled: false
};


// GLOBAL VARIABLES

let state = loadState();

let currentRole = "admin";
let readingChart = null;
let simulationTimer = null;


// LOAD SAVED DATA

function loadState() {
    try {
        const raw = localStorage.getItem(STORAGE_KEY);

        if (!raw) {
            return structuredCloneSafe(defaultState);
        }

        const saved = JSON.parse(raw);

        return {
            devices: Array.isArray(saved.devices)
                ? saved.devices
                : structuredCloneSafe(defaultState.devices),

            alerts: Array.isArray(saved.alerts)
                ? saved.alerts
                : [],

            maintenance: Array.isArray(saved.maintenance)
                ? saved.maintenance
                : [],

            activity: Array.isArray(saved.activity)
                ? saved.activity
                : [],

            notifications: Array.isArray(saved.notifications)
                ? saved.notifications
                : [],

            soundEnabled: Boolean(saved.soundEnabled)
        };

    } catch (error) {
        console.warn("Could not load saved dashboard data:", error);

        return structuredCloneSafe(defaultState);
    }
}


// SAFE OBJECT CLONING

function structuredCloneSafe(value) {
    return JSON.parse(JSON.stringify(value));
}


// SAVE DATA

function saveState() {
    try {
        localStorage.setItem(
            STORAGE_KEY,
            JSON.stringify(state)
        );

    } catch (error) {
        console.warn("Could not save dashboard data:", error);

        toast(
            "Storage is unavailable. Changes may not persist.",
            "error"
        );
    }
}


// HTML ESCAPING

function escapeHTML(value) {
    return String(value ?? "").replace(
        /[&<>"']/g,
        (char) => ({
            "&": "&amp;",
            "<": "&lt;",
            ">": "&gt;",
            '"': "&quot;",
            "'": "&#39;"
        }[char])
    );
}


// FORMAT TIME

function formatTime(timestamp) {
    if (!timestamp) {
        return "—";
    }

    return new Date(timestamp).toLocaleString([], {
        month: "short",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit"
    });
}


// FORMAT DEVICE VALUE

function formatValue(value) {
    return Number.isFinite(Number(value))
        ? Number(value).toLocaleString(undefined, {
            maximumFractionDigits: 2
        })
        : "—";
}


// SHOW TOAST MESSAGE

function toast(message, type = "") {
    const region = $("toastRegion");

    if (!region) {
        return;
    }

    const item = document.createElement("div");

    item.className = `toast ${type}`;
    item.textContent = message;

    region.appendChild(item);

    window.setTimeout(() => {
        item.remove();
    }, 3500);
}


// CREATE ACTIVITY LOG

function logActivity(action, details) {
    state.activity.unshift({
        id: makeId("log"),
        action,
        details,
        by: currentRole,
        timestamp: Date.now()
    });

    state.activity = state.activity.slice(0, 250);
}


// GENERATE UNIQUE ID

function makeId(prefix) {
    return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}


// DETERMINE DEVICE SEVERITY

function severityFor(device, value) {
    const min = Number(device.min);
    const max = Number(device.max);
    const reading = Number(value);

    if (
        !Number.isFinite(reading) ||
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        max <= min
    ) {
        return "warning";
    }

    const span = max - min;
    const margin = span * 0.10;

    if (
        reading < min - margin ||
        reading > max + margin
    ) {
        return "critical";
    }

    if (
        reading < min ||
        reading > max ||
        reading <= min + margin ||
        reading >= max - margin
    ) {
        return "warning";
    }

    return "normal";
}


// CONVERT SEVERITY INTO TEXT

function statusText(severity) {
    return severity === "critical"
        ? "CRITICAL"
        : severity === "warning"
            ? "WARNING"
            : "NORMAL";
}


// GENERATE CSS STATUS CLASS

function statusClass(status) {
    return `status-${String(status).toLowerCase()}`;
}


// FIND ACTIVE ALERT

function activeAlertFor(deviceId) {
    return state.alerts.find(
        a => a.deviceId === deviceId && a.status !== "resolved"
    );
}


// CHECK EVERY NEW READING

function evaluateReading(device, value, timestamp = Date.now()) {
    const severity = severityFor(device, value);

    const previous = activeAlertFor(device.id);

    if (severity === "normal") {

        if (previous) {
            previous.status = "resolved";
            previous.resolvedAt = timestamp;

            logActivity(
                "Alert auto-resolved",
                `${device.name} returned to normal range.`
            );
        }

        return;
    }

    if (previous) {
        previous.value = Number(value);
        previous.severity = severity;
        previous.updatedAt = timestamp;

        return;
    }

    const alert = {
        id: makeId("alert"),
        deviceId: device.id,
        deviceName: device.name,
        value: Number(value),
        unit: device.unit,
        severity,
        status: "active",
        createdAt: timestamp,
        updatedAt: timestamp
    };

    state.alerts.unshift(alert);

    state.notifications.unshift({
        id: makeId("notice"),
        message: `${statusText(severity)}: ${device.name} reading ${formatValue(value)} ${device.unit}`,
        timestamp,
        read: false
    });

    notifyBrowser(alert);

    if (severity === "critical" && state.soundEnabled) {
        playAlertTone();
    }
}


// BROWSER NOTIFICATIONS

function notifyBrowser(alert) {
    if (
        !("Notification" in window) ||
        Notification.permission !== "granted"
    ) {
        return;
    }

    try {
        new Notification(
            `${statusText(alert.severity)} device alert`,
            {
                body: `${alert.deviceName}: ${formatValue(alert.value)} ${alert.unit}`
            }
        );

    } catch (error) {
        console.warn("Browser notification unavailable:", error);
    }
}


// PLAY ALERT SOUND

function playAlertTone() {
    try {
        const AudioContextClass =
            window.AudioContext || window.webkitAudioContext;

        if (!AudioContextClass) {
            return;
        }

        const context = new AudioContextClass();

        const oscillator = context.createOscillator();
        const gain = context.createGain();

        oscillator.connect(gain);
        gain.connect(context.destination);

        oscillator.frequency.value = 880;
        gain.gain.value = 0.08;

        oscillator.start();
        oscillator.stop(context.currentTime + 0.18);

        oscillator.onended = () => context.close();

    } catch (error) {
        console.warn("Audio notification unavailable:", error);
    }
}


// STORE DEVICE READING

function recordReading(device, value, timestamp = Date.now()) {
    device.value = Number(value);
    device.lastSeen = timestamp;
    device.online = true;

    device.history = Array.isArray(device.history)
        ? device.history
        : [];

    device.history.push({
        time: timestamp,
        value: Number(value)
    });

    device.history = device.history.slice(-60);

    evaluateReading(device, value, timestamp);
}


// GET DEVICE STATUS

function getDeviceStatus(device) {
    return severityFor(device, device.value);
}


// CALCULATE THRESHOLD PERCENTAGE

function getThresholdPercent(device) {
    const span = Number(device.max) - Number(device.min);

    if (span <= 0) {
        return 0;
    }

    return Math.max(
        0,
        Math.min(
            100,
            (
                (Number(device.value) - Number(device.min)) / span
            ) * 100
        )
    );
}


// UPDATE DEVICE CONNECTIVITY

function updateConnectivity() {
    const now = Date.now();

    state.devices.forEach(device => {
        device.online = Boolean(
            device.lastSeen &&
            now - device.lastSeen <= OFFLINE_AFTER_MS
        );
    });
}


// RENDER ALL DASHBOARD SECTIONS

function renderAll() {
    updateConnectivity();

    renderOverview();
    renderLiveDevices();
    renderDeviceTable();
    renderAnalytics();
    renderAlerts();
    renderPrediction();
    renderConnectivity();
    renderMaintenance();
    renderActivity();

    populateDeviceSelects();

    $("lastRefreshed").textContent =
        new Date().toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit"
        });

    $("currentYear").textContent = new Date().getFullYear();

    saveState();
}


// RENDER OVERVIEW

function renderOverview() {
    const active = state.alerts.filter(
        a => a.status !== "resolved"
    );

    $("totalDevices").textContent = state.devices.length;

    $("activeAlerts").textContent = active.length;

    $("criticalAlerts").textContent = active.filter(
        a => a.severity === "critical"
    ).length;

    $("onlineDevices").textContent = state.devices.filter(
        d => d.online
    ).length;

    $("deviceSummary").textContent =
        `${state.devices.length} registered`;

    $("offlineSummary").textContent =
        `${state.devices.length - state.devices.filter(d => d.online).length} offline`;

    $("navAlertCount").textContent = active.length;

    $("notificationDot").style.display =
        state.notifications.some(n => !n.read)
            ? "block"
            : "none";
}


// RENDER LIVE DEVICE CARDS

function renderLiveDevices() {
    const grid = $("liveDeviceGrid");

    if (!state.devices.length) {
        grid.innerHTML = `
            <p class="empty-state visible">
                Add a device to start monitoring.
            </p>
        `;

        return;
    }

    grid.innerHTML = state.devices.map(device => {
        const severity = getDeviceStatus(device);

        const status = device.online
            ? statusText(severity)
            : "OFFLINE";

        const cls = device.online
            ? statusClass(severity)
            : "status-offline";

        const pct = getThresholdPercent(device);

        return `
            <article class="device-card">

                <div class="device-card-top">

                    <div>
                        <div class="device-name">
                            ${escapeHTML(device.name)}
                        </div>

                        <div class="device-type">
                            ${escapeHTML(device.type)}
                        </div>
                    </div>

                    <span class="status-pill ${cls}">
                        ${status}
                    </span>

                </div>

                <div class="device-value-row">

                    <strong class="device-value">
                        ${formatValue(device.value)}
                    </strong>

                    <span class="device-unit">
                        ${escapeHTML(device.unit)}
                    </span>

                </div>

                <div class="meter-track">
                    <div
                        class="meter-fill ${severity}"
                        style="width:${pct}%"
                    ></div>
                </div>

                <div class="device-meta">

                    <span>
                        Min: ${formatValue(device.min)}
                        ${escapeHTML(device.unit)}
                    </span>

                    <span>
                        Max: ${formatValue(device.max)}
                        ${escapeHTML(device.unit)}
                    </span>

                </div>

                <div class="device-card-bottom">

                    <span>
                        ${device.online ? "● Connected" : "● No recent data"}
                    </span>

                    <span>
                        Updated
                        ${device.lastSeen
                            ? escapeHTML(formatTime(device.lastSeen))
                            : "Never"}
                    </span>

                </div>

            </article>
        `;
    }).join("");
}


// RENDER DEVICE TABLE

function renderDeviceTable() {
    const body = $("devicesTableBody");

    body.innerHTML = state.devices.map(device => `
        <tr>

            <td>
                <strong>${escapeHTML(device.name)}</strong>
                <br>
                <small class="muted">
                    ${escapeHTML(device.type)}
                </small>
            </td>

            <td>
                ${formatValue(device.min)}
                –
                ${formatValue(device.max)}
                ${escapeHTML(device.unit)}
            </td>

            <td>
                <span class="connection-pill ${device.online ? "online" : "offline"}">
                    ${device.online ? "Online" : "Offline"}
                </span>
            </td>

            <td>

                <button
                    class="table-action"
                    type="button"
                    data-action="edit-threshold"
                    data-id="${escapeHTML(device.id)}"
                >
                    Edit limits
                </button>

                <button
                    class="table-action danger"
                    type="button"
                    data-action="delete-device"
                    data-id="${escapeHTML(device.id)}"
                >
                    Delete
                </button>

            </td>

        </tr>
    `).join("");

    $("devicesEmpty").classList.toggle(
        "visible",
        state.devices.length === 0
    );

    $("registeredDeviceCount").textContent =
        `${state.devices.length} device${state.devices.length === 1 ? "" : "s"}`;
}


// POPULATE DEVICE DROPDOWNS

function populateDeviceSelects() {
    const analytics = $("analyticsDeviceSelect");
    const maintenance = $("maintenanceDevice");

    const previousAnalytics = analytics.value;
    const previousMaintenance = maintenance.value;

    const options = state.devices.map(d => `
        <option value="${escapeHTML(d.id)}">
            ${escapeHTML(d.name)}
        </option>
    `).join("");

    analytics.innerHTML = options ||
        '<option value="">No devices available</option>';

    maintenance.innerHTML = options ||
        '<option value="">No devices available</option>';

    if (state.devices.some(d => d.id === previousAnalytics)) {
        analytics.value = previousAnalytics;
    }

    if (state.devices.some(d => d.id === previousMaintenance)) {
        maintenance.value = previousMaintenance;
    }
}


// RENDER ANALYTICS CHART

function renderAnalytics() {
    if (!window.Chart) {
        $("chartDeviceName").textContent =
            "Chart library unavailable";

        return;
    }

    const device = state.devices.find(
        d => d.id === $("analyticsDeviceSelect").value
    ) || state.devices[0];

    $("chartDeviceName").textContent =
        device ? device.name : "No device selected";

    const history = device
        ? device.history.slice(-30)
        : [];

    const labels = history.map(item =>
        new Date(item.time).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit"
        })
    );

    const values = history.map(item => item.value);

    const canvas = $("readingChart");

    if (readingChart) {
        readingChart.destroy();
    }

    readingChart = new Chart(canvas, {
        type: "line",

        data: {
            labels,

            datasets: [
                {
                    label: "Reading",
                    data: values,
                    borderColor: "#4263eb",
                    backgroundColor: "rgba(66,99,235,.10)",
                    fill: true,
                    tension: .32,
                    pointRadius: 2,
                    borderWidth: 2
                },

                {
                    label: "Minimum",
                    data: labels.map(() => device ? Number(device.min) : 0),
                    borderColor: "#20a47b",
                    borderDash: [5, 5],
                    pointRadius: 0,
                    borderWidth: 1.5,
                    fill: false
                },

                {
                    label: "Maximum",
                    data: labels.map(() => device ? Number(device.max) : 0),
                    borderColor: "#df9b39",
                    borderDash: [5, 5],
                    pointRadius: 0,
                    borderWidth: 1.5,
                    fill: false
                }
            ]
        },

        options: {
            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                mode: "index",
                intersect: false
            },

            plugins: {
                legend: {
                    display: false
                }
            },

            scales: {
                x: {
                    grid: {
                        display: false
                    },

                    ticks: {
                        color: "#8c97a9",
                        maxTicksLimit: 8,

                        font: {
                            size: 9
                        }
                    }
                },

                y: {
                    grid: {
                        color: "rgba(140,151,169,.13)"
                    },

                    ticks: {
                        color: "#8c97a9",

                        font: {
                            size: 9
                        }
                    }
                }
            }
        }
    });
}


// RENDER ALERT TABLE

function renderAlerts() {
    const search = $("alertSearch").value.trim().toLowerCase();

    const status = $("alertStatusFilter").value;
    const severity = $("alertSeverityFilter").value;

    const filtered = state.alerts.filter(alert => {
        const matchesSearch =
            `${alert.deviceName} ${alert.severity} ${alert.value}`
                .toLowerCase()
                .includes(search);

        return (
            matchesSearch &&
            (status === "all" || alert.status === status) &&
            (severity === "all" || alert.severity === severity)
        );
    });

    $("alertsTableBody").innerHTML = filtered.map(alert => {

        const actions = alert.status === "active"

            ? `
                <button
                    class="table-action"
                    type="button"
                    data-action="ack-alert"
                    data-id="${escapeHTML(alert.id)}"
                >
                    Acknowledge
                </button>

                <button
                    class="table-action"
                    type="button"
                    data-action="resolve-alert"
                    data-id="${escapeHTML(alert.id)}"
                >
                    Resolve
                </button>
            `

            : alert.status === "acknowledged"

                ? `
                    <button
                        class="table-action"
                        type="button"
                        data-action="resolve-alert"
                        data-id="${escapeHTML(alert.id)}"
                    >
                        Resolve
                    </button>
                `

                : "—";

        return `
            <tr>

                <td>
                    <strong>
                        ${escapeHTML(statusText(alert.severity))} threshold
                    </strong>
                </td>

                <td>
                    ${escapeHTML(alert.deviceName)}
                </td>

                <td>
                    ${formatValue(alert.value)}
                    ${escapeHTML(alert.unit)}
                </td>

                <td>
                    <span class="status-pill ${statusClass(alert.severity)}">
                        ${escapeHTML(alert.severity)}
                    </span>
                </td>

                <td>
                    ${escapeHTML(formatTime(alert.createdAt))}
                </td>

                <td>
                    <span class="status-pill ${statusClass(alert.status)}">
                        ${escapeHTML(alert.status)}
                    </span>
                </td>

                <td>${actions}</td>

            </tr>
        `;
    }).join("");

    $("alertsEmpty").classList.toggle(
        "visible",
        filtered.length === 0
    );
}


// PREDICTIVE MONITORING

function renderPrediction() {
    const panel = $("predictionPanel");

    let candidate = null;

    for (const device of state.devices) {
        const h = device.history.slice(-5);

        if (h.length < 3) {
            continue;
        }

        const first = h[0].value;
        const last = h[h.length - 1].value;

        const slope = (last - first) / (h.length - 1);

        if (Math.abs(slope) < 0.0001) {
            continue;
        }

        const target = slope > 0
            ? device.max
            : device.min;

        const samples = (target - last) / slope;

        if (
            samples > 0 &&
            samples <= 10 &&
            (!candidate || samples < candidate.samples)
        ) {
            candidate = {
                device,
                samples,
                direction: slope > 0 ? "upper" : "lower"
            };
        }
    }

    if (!candidate) {
        $("predictionText").textContent =
            "No device is currently trending rapidly toward a configured limit. More readings improve this estimate.";

        panel.querySelector(".prediction-icon").style.color =
            "var(--primary)";

        return;
    }

    $("predictionText").textContent =
        `${candidate.device.name} is trending toward its ${candidate.direction} limit. At the recent rate, it may reach the threshold in approximately ${candidate.samples.toFixed(1)} samples.`;

    panel.querySelector(".prediction-icon").style.color =
        "var(--orange)";
}


// RENDER CONNECTIVITY STATUS

function renderConnectivity() {
    $("connectivityList").innerHTML = state.devices.map(device => `
        <div class="connectivity-row">

            <div>
                <strong>${escapeHTML(device.name)}</strong>

                <small>
                    Last data:
                    ${device.lastSeen
                        ? escapeHTML(formatTime(device.lastSeen))
                        : "No data received"}
                </small>
            </div>

            <span class="connection-pill ${device.online ? "online" : "offline"}">
                ${device.online ? "Online" : "Offline"}
            </span>

        </div>
    `).join("") || '<p class="muted">No registered devices.</p>';
}


// RENDER MAINTENANCE REQUESTS

function renderMaintenance() {
    $("maintenanceTableBody").innerHTML =
        state.maintenance.map(item => `

            <tr>

                <td>
                    ${escapeHTML(item.id.slice(-7).toUpperCase())}
                </td>

                <td>
                    ${escapeHTML(item.deviceName)}
                </td>

                <td>
                    ${escapeHTML(item.issue)}
                </td>

                <td>
                    ${escapeHTML(item.technician)}
                </td>

                <td>
                    <span class="status-pill ${
                        item.status === "completed"
                            ? "status-resolved"
                            : item.status === "in progress"
                                ? "status-acknowledged"
                                : "status-warning"
                    }">
                        ${escapeHTML(item.status)}
                    </span>
                </td>

                <td>

                    <select
                        aria-label="Update maintenance status"
                        data-action="maintenance-status"
                        data-id="${escapeHTML(item.id)}"
                    >
                        <option
                            value="pending"
                            ${item.status === "pending" ? "selected" : ""}
                        >
                            Pending
                        </option>

                        <option
                            value="in progress"
                            ${item.status === "in progress" ? "selected" : ""}
                        >
                            In progress
                        </option>

                        <option
                            value="completed"
                            ${item.status === "completed" ? "selected" : ""}
                        >
                            Completed
                        </option>
                    </select>

                </td>

            </tr>

        `).join("");

    $("maintenanceEmpty").classList.toggle(
        "visible",
        state.maintenance.length === 0
    );
}


// RENDER ACTIVITY LOG

function renderActivity() {
    $("activityTableBody").innerHTML =
        state.activity.slice(0, 100).map(item => `

            <tr>

                <td>
                    <strong>${escapeHTML(item.action)}</strong>
                </td>

                <td>
                    ${escapeHTML(item.details)}
                </td>

                <td>
                    ${escapeHTML(item.by)}
                </td>

                <td>
                    ${escapeHTML(formatTime(item.timestamp))}
                </td>

            </tr>

        `).join("");

    $("activityEmpty").classList.toggle(
        "visible",
        state.activity.length === 0
    );
}


// ADD NEW DEVICE USING THE DATABASE API

async function handleDeviceSubmit(event) {
    event.preventDefault();

    const name = $("deviceName").value.trim();
    const type = $("deviceType").value.trim();
    const unit = $("deviceUnit").value.trim();
    const min = Number($("deviceMin").value);
    const max = Number($("deviceMax").value);

    if (
        !name ||
        !type ||
        !unit ||
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        max <= min
    ) {
        toast(
            "Enter valid device details. Maximum must be greater than minimum.",
            "error"
        );
        return;
    }

    const deviceId =
        name.toUpperCase().replace(/[^A-Z0-9]+/g, "-").replace(/^-|-$/g, "") +
        "-" +
        Date.now().toString(36).toUpperCase();

    try {
        await registerDevice({
            deviceId,
            name,
            type,
            unit,
            min,
            max
        });

        $("deviceForm").reset();

        await loadBackendDevices();
        await loadBackendSensorHistory();

        renderAll();

        toast("Device saved to MongoDB.", "success");

    } catch (error) {
        toast(error.message || "Could not register device.", "error");
    }
}


// OPEN THRESHOLD EDITOR

function openThresholdEditor(id) {
    const device = state.devices.find(d => d.id === id);

    if (!device) {
        return;
    }

    $("editDeviceId").value = device.id;
    $("editMin").value = device.min;
    $("editMax").value = device.max;

    $("thresholdModal").hidden = false;
}


// SAVE UPDATED THRESHOLDS TO THE DATABASE

async function saveThresholds(event) {
    event.preventDefault();

    const device = state.devices.find(
        d => d.id === $("editDeviceId").value
    );

    if (!device) return;

    const min = Number($("editMin").value);
    const max = Number($("editMax").value);

    if (
        !Number.isFinite(min) ||
        !Number.isFinite(max) ||
        max <= min
    ) {
        toast(
            "Maximum threshold must be greater than minimum.",
            "error"
        );
        return;
    }

    try {
        await updateDeviceThresholds(device.id, min, max);

        $("thresholdModal").hidden = true;

        await loadBackendDevices();
        await loadBackendSensorHistory();
        await loadBackendAlerts();

        renderAll();

        toast("Thresholds updated in MongoDB.", "success");

    } catch (error) {
        toast(error.message || "Could not update thresholds.", "error");
    }
}


// HANDLE DEVICE AND ALERT TABLE ACTIONS

async function handleTableClick(event) {
    const button = event.target.closest("button[data-action]");

    if (!button) {
        return;
    }

    const { action, id } = button.dataset;

    if (action === "edit-threshold") {
        openThresholdEditor(id);
    }

    if (action === "delete-device") {
        const device = state.devices.find(d => d.id === id);

        if (!device) {
            return;
        }

        if (
            !window.confirm(
                `Delete ${device.name}? Related alert history will remain.`
            )
        ) {
            return;
        }

        try {
            await deleteDevice(id);

            await loadBackendDevices();
            await loadBackendSensorHistory();

            renderAll();

            toast("Device deleted from MongoDB.", "success");

        } catch (error) {
            toast(error.message || "Could not delete device.", "error");
        }
    }

    if (
        action === "ack-alert" ||
        action === "resolve-alert"
    ) {
        const alert = state.alerts.find(a => a.id === id);

        if (!alert) {
            return;
        }

        try {
            if (action === "ack-alert") {
                await acknowledgeAlert(id);
                alert.status = "acknowledged";
            } else {
                await resolveAlert(id);
                alert.status = "resolved";
                alert.resolvedAt = Date.now();
            }

            logActivity(
                action === "ack-alert"
                    ? "Alert acknowledged"
                    : "Alert resolved",
                `${alert.deviceName} ${statusText(alert.severity).toLowerCase()} alert.`
            );

            renderAll();

            toast(
                action === "ack-alert"
                    ? "Alert acknowledged and saved."
                    : "Alert resolved and saved.",
                "success"
            );

        } catch (error) {
            console.error("Alert update failed:", error);
            toast(error.message || "Could not update alert.", "error");
        }
    }
}


// CREATE MAINTENANCE REQUEST

function handleMaintenanceSubmit(event) {
    event.preventDefault();

    const device = state.devices.find(
        d => d.id === $("maintenanceDevice").value
    );

    const issue = $("maintenanceIssue").value.trim();

    const technician =
        $("maintenanceTechnician").value.trim();

    if (!device || !issue || !technician) {
        toast(
            "Complete all maintenance fields.",
            "error"
        );

        return;
    }

    state.maintenance.unshift({
        id: makeId("maint"),
        deviceId: device.id,
        deviceName: device.name,
        issue,
        technician,
        status: "pending",
        createdAt: Date.now()
    });

    logActivity(
        "Maintenance request created",
        `${device.name}: ${issue} Assigned to ${technician}.`
    );

    $("maintenanceForm").reset();

    renderAll();

    toast(
        "Maintenance request created.",
        "success"
    );
}


// UPDATE MAINTENANCE STATUS

function handleMaintenanceChange(event) {
    const select = event.target.closest(
        'select[data-action="maintenance-status"]'
    );

    if (!select) {
        return;
    }

    const item = state.maintenance.find(
        m => m.id === select.dataset.id
    );

    if (!item) {
        return;
    }

    item.status = select.value;

    logActivity(
        "Maintenance status changed",
        `${item.deviceName} request is now ${item.status}.`
    );

    renderAll();
}


// ENABLE BROWSER NOTIFICATIONS

async function enableBrowserNotifications() {
    if (!("Notification" in window)) {
        toast(
            "This browser does not support notifications.",
            "error"
        );

        return;
    }

    try {
        const permission = await Notification.requestPermission();

        if (permission === "granted") {
            toast(
                "Browser notifications enabled.",
                "success"
            );

        } else {
            toast(
                "Notification permission was not granted.",
                "error"
            );
        }

    } catch (error) {
        toast(
            "Could not request notification permission.",
            "error"
        );
    }
}


// SHOW NOTIFICATION CENTER

function showNotificationCenter() {
    const unread = state.notifications.filter(
        n => !n.read
    );

    const message = unread.length
        ? unread.slice(0, 5).map(n => `• ${n.message}`).join("\n")
        : "No new notifications.";

    window.alert(
        `Recent notifications\n\n${message}`
    );

    state.notifications.forEach(n => {
        n.read = true;
    });

    renderOverview();
    saveState();
}


// GET REPORT DATA

function selectedReportData() {
    const period = $("reportPeriod").value;

    const duration =
        period === "day"
            ? 86400000
            : period === "week"
                ? 7 * 86400000
                : period === "month"
                    ? 30 * 86400000
                    : Infinity;

    const since = Date.now() - duration;

    const readings = [];

    state.devices.forEach(device => {
        device.history.forEach(point => {

            if (point.time >= since) {
                readings.push({
                    time: point.time,
                    device: device.name,
                    value: point.value,
                    unit: device.unit,
                    min: device.min,
                    max: device.max,
                    severity: statusText(
                        severityFor(device, point.value)
                    )
                });
            }

        });
    });

    readings.sort(
        (a, b) => a.time - b.time
    );

    return readings;
}


// DOWNLOAD FILE

function downloadBlob(content, type, filename) {
    const blob = new Blob(
        [content],
        { type }
    );

    const url = URL.createObjectURL(blob);

    const link = document.createElement("a");

    link.href = url;
    link.download = filename;

    document.body.appendChild(link);

    link.click();
    link.remove();

    URL.revokeObjectURL(url);
}


// DOWNLOAD CSV REPORT

function downloadCSV() {
    const rows = selectedReportData();

    const header = [
        "Timestamp",
        "Device",
        "Reading",
        "Unit",
        "Minimum",
        "Maximum",
        "Severity"
    ];

    const csv = [
        header,

        ...rows.map(r => [
            new Date(r.time).toISOString(),
            r.device,
            r.value,
            r.unit,
            r.min,
            r.max,
            r.severity
        ])

    ].map(row =>
        row.map(value =>
            `"${String(value).replace(/"/g, '""')}"`
        ).join(",")
    ).join("\r\n");

    downloadBlob(
        csv,
        "text/csv;charset=utf-8",
        `threshold-report-${$("reportPeriod").value}.csv`
    );

    logActivity(
        "Report downloaded",
        `CSV report exported (${rows.length} readings).`
    );

    renderActivity();
    saveState();

    toast(
        "CSV report downloaded.",
        "success"
    );
}


// DOWNLOAD PDF REPORT

function downloadPDF() {
    if (!window.jspdf || !window.jspdf.jsPDF) {
        toast(
            "PDF library is unavailable. Check your internet connection.",
            "error"
        );

        return;
    }

    const rows = selectedReportData();

    const doc = new window.jspdf.jsPDF();

    doc.setFontSize(17);

    doc.text(
        "ThresholdIQ - Monitoring Report",
        14,
        18
    );

    doc.setFontSize(10);

    doc.text(
        `Period: ${$("reportPeriod").selectedOptions[0].text}`,
        14,
        26
    );

    doc.text(
        `Generated: ${new Date().toLocaleString()}`,
        14,
        32
    );

    let y = 43;

    doc.setFontSize(8);

    const lines = [
        ["Timestamp", "Device", "Value", "Unit", "Severity"],

        ...rows.map(r => [
            new Date(r.time).toLocaleString(),
            r.device,
            String(r.value),
            r.unit,
            r.severity
        ])
    ];

    lines.forEach((line, index) => {

        if (y > 280) {
            doc.addPage();
            y = 18;
        }

        const x = [14, 62, 117, 142, 162];

        line.forEach((cell, i) => {
            doc.text(
                String(cell).slice(0, 28),
                x[i],
                y
            );
        });

        if (index === 0) {
            doc.line(14, y + 2, 190, y + 2);
        }

        y += 7;
    });

    if (rows.length === 0) {
        doc.text(
            "No readings found for this period.",
            14,
            45
        );
    }

    doc.save(
        `threshold-report-${$("reportPeriod").value}.pdf`
    );

    logActivity(
        "Report downloaded",
        `PDF report exported (${rows.length} readings).`
    );

    renderActivity();
    saveState();

    toast(
        "PDF report downloaded.",
        "success"
    );
}


// CHANGE THEME

function setTheme(dark) {
    document.body.classList.toggle("dark", dark);

    $("themePreference").checked = dark;

    $("themeToggle").innerHTML = dark
        ? '<i class="fa-solid fa-sun"></i>'
        : '<i class="fa-solid fa-moon"></i>';

    $("themeToggle").setAttribute(
        "aria-label",
        dark ? "Switch to light mode" : "Switch to dark mode"
    );

    localStorage.setItem(
        THEME_KEY,
        dark ? "dark" : "light"
    );

    if (readingChart) {
        renderAnalytics();
    }
}


// CHANGE DEMO ROLE

function setRole(role) {
    currentRole = role;

    $("roleGreeting").textContent =
        role === "admin"
            ? "Administrator"
            : "Operator";

    document.body.dataset.role = role;

    // Demo role selector changes the dashboard greeting only;
    // it is not authentication.

    toast(
        `Demo view set to ${role}.`,
        "success"
    );
}


// SIMULATE DEVICE READINGS

function simulateReadings() {
    state.devices.forEach(device => {

        if (
            !device.online &&
            Date.now() - device.lastSeen > OFFLINE_AFTER_MS
        ) {
            return;
        }

        const span = device.max - device.min;

        const drift = (Math.random() - .5) * span * .12;

        let next = Number(device.value) + drift;

        // Occasionally simulate an out-of-range value
        // to demonstrate alert handling.

        if (Math.random() < .035) {
            next = Math.random() < .5
                ? device.min - span * .15
                : device.max + span * .15;
        }

        next = Math.max(
            device.min - span * .3,
            Math.min(device.max + span * .3, next)
        );

        recordReading(device, next);
    });

    renderAll();
}


// CONNECT EVENT LISTENERS

function bindEvents() {

    $("deviceForm").addEventListener(
        "submit",
        handleDeviceSubmit
    );

    $("thresholdForm").addEventListener(
        "submit",
        saveThresholds
    );

    $("devicesTableBody").addEventListener(
        "click",
        handleTableClick
    );

    $("alertsTableBody").addEventListener(
        "click",
        handleTableClick
    );

    $("maintenanceForm").addEventListener(
        "submit",
        handleMaintenanceSubmit
    );

    $("maintenanceTableBody").addEventListener(
        "change",
        handleMaintenanceChange
    );


    // ALERT FILTERS

    ["alertSearch", "alertStatusFilter", "alertSeverityFilter"]
        .forEach(id => {

            $(id).addEventListener(
                id === "alertSearch" ? "input" : "change",
                renderAlerts
            );

        });


    // ANALYTICS

    $("analyticsDeviceSelect").addEventListener(
        "change",
        renderAnalytics
    );


    // NOTIFICATIONS

    $("enableNotifications").addEventListener(
        "click",
        enableBrowserNotifications
    );

    $("notificationSettingsButton").addEventListener(
        "click",
        enableBrowserNotifications
    );

    $("notificationButton").addEventListener(
        "click",
        showNotificationCenter
    );


    // REPORTS

    $("downloadCsv").addEventListener(
        "click",
        downloadCSV
    );

    $("downloadPdf").addEventListener(
        "click",
        downloadPDF
    );


    // THEME

    $("themeToggle").addEventListener(
        "click",
        () => setTheme(!document.body.classList.contains("dark"))
    );

    $("themePreference").addEventListener(
        "change",
        event => setTheme(event.target.checked)
    );


    // SOUND SETTINGS

    $("soundToggle").addEventListener(
        "change",
        event => {
            state.soundEnabled = event.target.checked;

            saveState();

            logActivity(
                "Sound preference changed",
                `Critical alert sound ${event.target.checked ? "enabled" : "disabled"}.`
            );
        }
    );


    // ROLE SELECTOR

    $("roleSelect").addEventListener(
        "change",
        event => setRole(event.target.value)
    );


    // CLEAR ACTIVITY LOG

    $("clearActivity").addEventListener(
        "click",
        () => {

            if (!state.activity.length) {
                return;
            }

            if (window.confirm("Clear the activity log?")) {

                state.activity = [];

                renderActivity();
                saveState();

                toast("Activity log cleared.");
            }
        }
    );


    // MODAL BUTTONS

    $("closeThresholdModal").addEventListener(
        "click",
        () => $("thresholdModal").hidden = true
    );

    $("cancelThresholdEdit").addEventListener(
        "click",
        () => $("thresholdModal").hidden = true
    );

    $("thresholdModal").addEventListener(
        "click",
        event => {
            if (event.target === $("thresholdModal")) {
                $("thresholdModal").hidden = true;
            }
        }
    );


    // MOBILE MENU

    $("menuToggle").addEventListener(
        "click",
        () => $("sidebar").classList.toggle("open")
    );

    document.querySelectorAll(".nav-link").forEach(link => {

        link.addEventListener(
            "click",
            () => $("sidebar").classList.remove("open")
        );

    });

}


// LOAD REAL DEVICES FROM MONGODB

async function loadBackendDevices() {
    try {
        const result = await getDevices();

        if (!result.success || !Array.isArray(result.data)) {
            throw new Error("Invalid device API response");
        }

        state.devices = result.data.map(device => ({
            id: device.deviceId,
            name: device.name,
            type: device.type,
            unit: device.unit,
            value: device.lastValue ?? null,
            min: device.min,
            max: device.max,
            online: Boolean(
                device.lastSeen &&
                Date.now() - new Date(device.lastSeen).getTime() <= OFFLINE_AFTER_MS
            ),
            lastSeen: device.lastSeen
                ? new Date(device.lastSeen).getTime()
                : null,
            history: []
        }));

        console.log("MongoDB devices loaded:", state.devices);

    } catch (error) {
        console.error("Could not load backend devices:", error);
        toast("Could not load devices from MongoDB.", "error");
    }
}


// LOAD SENSOR HISTORY FROM MONGODB

async function loadBackendSensorHistory() {
    try {
        const result = await getSensorReadings();

        if (!result.success || !Array.isArray(result.data)) {
            throw new Error("Invalid sensor readings response");
        }

        state.devices.forEach(device => {
            device.history = result.data
                .filter(reading => reading.deviceId === device.id)
                .map(reading => ({
                    time: new Date(reading.timestamp).getTime(),
                    value: Number(reading.value)
                }))
                .sort((a, b) => a.time - b.time)
                .slice(-60);

            if (device.history.length > 0) {
                const latest = device.history[device.history.length - 1];

                device.value = latest.value;
                device.lastSeen = latest.time;
            }
        });

        console.log("MongoDB sensor history loaded:", state.devices);

    } catch (error) {
        console.error("Could not load sensor history:", error);
        toast("Could not load sensor history.", "error");
    }
}


// LOAD ALERTS FROM MONGODB

async function loadBackendAlerts() {
    try {
        const result = await getAlerts();

        if (!result.success || !Array.isArray(result.data)) {
            throw new Error("Invalid alerts API response");
        }

        state.alerts = result.data.map(alert => ({
            id: alert._id,
            deviceId: alert.deviceId,
            deviceName: alert.deviceName,
            value: Number(alert.value),
            unit: alert.unit,
            severity: alert.severity,
            status: alert.status,
            createdAt: new Date(alert.createdAt).getTime(),
            resolvedAt: alert.resolvedAt
                ? new Date(alert.resolvedAt).getTime()
                : null
        }));

        console.log("MongoDB alerts loaded:", state.alerts);

    } catch (error) {
        console.error("Could not load backend alerts:", error);
        toast("Could not load alerts from MongoDB.", "error");
    }
}


// INITIALIZE APPLICATION

async function initialize() {

    // Check authentication token
    if (!getAuthToken()) {
        location.replace("login.html");
        return;
    }

    let signedInUser;

    try {
        const authResult = await getCurrentUser();

        signedInUser = authResult.user;

        sessionStorage.setItem(
            "thresholdIQUser",
            JSON.stringify(signedInUser)
        );

        currentRole = signedInUser.role.toLowerCase();

        // Apply authenticated user details
        $("roleGreeting").textContent =
            currentRole === "admin" ? "Administrator" : "Operator";

        document.body.dataset.role = currentRole;

        const roleSelect = $("roleSelect");

        if (roleSelect) {
            roleSelect.value = currentRole;
            roleSelect.disabled = true;
        }

    } catch (error) {
        clearAuth();
        location.replace("login.html");
        return;
    }


    // ROLE-BASED ACCESS AND VISIBILITY

    const roleControl = document.querySelector(".role-control");

    if (roleControl) {
        roleControl.hidden = true;
    }

    const adminOnlySections = [
        "devices",
        "maintenance",
        "reports",
        "activity"
    ];

    // Show administrator sections only to administrators
    adminOnlySections.forEach(id => {
        const node = $(id);

        if (node) {
            node.hidden = currentRole !== "admin";
        }

        const navLink = document.querySelector(
            `.nav-link[href="#${id}"]`
        );

        if (navLink) {
            navLink.hidden = currentRole !== "admin";
        }
    });

    // Show operator submission only to operators
    const operatorOnly = $("operatorSubmit");

    if (operatorOnly) {
        operatorOnly.hidden = currentRole !== "operator";
    }


    // SIGN OUT BUTTON

    const logout = document.createElement("button");

    logout.type = "button";
    logout.textContent = "Sign out";

    logout.style.cssText =
        "position:fixed;right:20px;top:16px;z-index:1000;padding:10px 14px;border:0;border-radius:8px;background:#4263eb;color:white;cursor:pointer";

    logout.addEventListener("click", () => {
        clearAuth();
        location.replace("login.html");
    });

    document.body.appendChild(logout);


    // RESET DASHBOARD DATA BEFORE LOADING DATABASE DATA

    state.devices = [];
    state.alerts = [];

    state.devices.forEach(device => {
        if (!Array.isArray(device.history)) {
            device.history = [];
        }
    });

    $("soundToggle").checked = state.soundEnabled;

    setTheme(localStorage.getItem(THEME_KEY) === "dark");

    bindEvents();


    // LOAD DATABASE DATA

    try {
        await loadBackendDevices();
        await loadBackendSensorHistory();
        await loadBackendAlerts();

    } catch (error) {
        toast(
            error.message || "Unable to load dashboard data.",
            "error"
        );
    }


    // OPERATOR SENSOR SUBMISSION

    if (currentRole !== "admin") {

        const deviceSelect = $("operatorDevice");

        if (deviceSelect) {
            deviceSelect.innerHTML = state.devices.map(d =>
                `<option value="${escapeHTML(d.id)}">${escapeHTML(d.name)}</option>`
            ).join("");
        }

        const readingForm = $("operatorReadingForm");

        if (readingForm) {
            readingForm.addEventListener("submit", async event => {

                event.preventDefault();

                const message = $("operatorSubmitMessage");

                const deviceId = $("operatorDevice").value;
                const rawValue = $("operatorValue").value;
                const value = Number(rawValue);

                if (
                    !deviceId ||
                    rawValue.trim() === "" ||
                    !Number.isFinite(value)
                ) {
                    message.textContent =
                        "Choose a device and enter a valid number.";

                    return;
                }

                try {
                    const result = await submitSensorReading(
                        deviceId,
                        value
                    );

                    message.textContent =
                        result.message + " — status: " + result.data.severity;

                    $("operatorValue").value = "";

                    await loadBackendSensorHistory();
                    await loadBackendAlerts();

                    renderAll();

                } catch (error) {
                    message.textContent =
                        error.message || "Could not submit reading.";
                }
            });
        }
    }


    // FINAL DASHBOARD RENDER

    renderAll();

    window.addEventListener("beforeunload", () => {
        if (simulationTimer) {
            window.clearInterval(simulationTimer);
        }
    });
}


// START APPLICATION AFTER HTML LOADS

document.addEventListener(
    "DOMContentLoaded",
    initialize
);
