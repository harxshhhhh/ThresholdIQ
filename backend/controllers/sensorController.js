
const Device = require("../models/Device");
const Sensor = require("../models/Sensor");
const Alert = require("../models/Alert");

// Calculate threshold severity
const calculateSeverity = (value, min, max) => {
    const span = max - min;
    const margin = span * 0.10;

    if (value < min - margin || value > max + margin) {
        return "critical";
    }

    if (
        value < min ||
        value > max ||
        value <= min + margin ||
        value >= max - margin
    ) {
        return "warning";
    }

    return "normal";
};

// Receive and process sensor readings
exports.receiveSensorData = async (req, res) => {
    try {
        const {
            deviceId,
            name,
            type,
            unit,
            value,
            min,
            max
        } = req.body;

        // Validate incoming data
        if (
            typeof deviceId !== "string" || !deviceId.trim() ||
            typeof name !== "string" || !name.trim() ||
            typeof type !== "string" || !type.trim() ||
            typeof unit !== "string" || !unit.trim() ||
            typeof value !== "number" || !Number.isFinite(value) ||
            typeof min !== "number" || !Number.isFinite(min) ||
            typeof max !== "number" || !Number.isFinite(max) ||
            max <= min
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid sensor data"
            });
        }

        // Find or register device
        const device = await Device.findOneAndUpdate(
            { deviceId },
            {
                $set: {
                    name,
                    type,
                    unit,
                    min,
                    max,
                    lastValue: value,
                    lastSeen: new Date()
                }
            },
            {
                new: true,
                upsert: true,
                runValidators: true
            }
        );

        // Evaluate reading
        const severity = calculateSeverity(value, min, max);

        // Save sensor reading
        const reading = await Sensor.create({
            deviceId,
            value,
            unit,
            severity
        });

        // Find unresolved alert
        let alert = await Alert.findOne({
            deviceId,
            status: { $in: ["active", "acknowledged"] }
        });

        if (severity === "normal") {

            // Automatically resolve existing alert
            if (alert) {
                alert.status = "resolved";
                alert.resolvedAt = new Date();
                await alert.save();
            }

        } else {

            if (alert) {
                // Update existing alert
                alert.value = value;
                alert.severity = severity;
                await alert.save();

            } else {
                // Create new alert
                alert = await Alert.create({
                    deviceId,
                    deviceName: name,
                    value,
                    unit,
                    severity,
                    status: "active"
                });
            }
        }

        return res.status(201).json({
            success: true,
            message: "Sensor reading processed successfully",
            data: {
                device,
                reading,
                severity,
                alert
            }
        });

    } catch (error) {
        console.error("Sensor processing error:", error);

        return res.status(500).json({
            success: false,
            message: "Failed to process sensor reading",
            error: error.message
        });
    }
};

// Retrieve sensor readings
exports.getSensorReadings = async (req, res) => {
    try {
        const filter = {};

        if (req.query.deviceId) {
            filter.deviceId = req.query.deviceId;
        }

        const readings = await Sensor.find(filter)
            .sort({ timestamp: -1 })
            .limit(500);

        return res.status(200).json({
            success: true,
            count: readings.length,
            data: readings
        });

    } catch (error) {
        return res.status(500).json({
            success: false,
            message: "Unable to retrieve sensor readings",
            error: error.message
        });
    }
};
