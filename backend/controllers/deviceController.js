
const Device = require("../models/Device");

// Register a device
exports.createDevice = async (req, res) => {
    try {
        const { deviceId, name, type, unit, min, max } = req.body;

        if (
            !deviceId || !name || !type || !unit ||
            !Number.isFinite(min) ||
            !Number.isFinite(max) ||
            max <= min
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid device details"
            });
        }

        const existing = await Device.findOne({ deviceId });

        if (existing) {
            return res.status(409).json({
                success: false,
                message: "Device already exists"
            });
        }

        const device = await Device.create({
            deviceId,
            name,
            type,
            unit,
            min,
            max
        });

        res.status(201).json({
            success: true,
            message: "Device registered successfully",
            data: device
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Get all devices
exports.getDevices = async (req, res) => {
    try {
        const devices = await Device.find();

        res.status(200).json({
            success: true,
            count: devices.length,
            data: devices
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Get device by ID
exports.getDeviceById = async (req, res) => {
    try {
        const device = await Device.findOne({
            deviceId: req.params.deviceId
        });

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device not found"
            });
        }

        res.status(200).json({
            success: true,
            data: device
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Update threshold limits
exports.updateDevice = async (req, res) => {
    try {
        const { min, max } = req.body;

        if (
            !Number.isFinite(min) ||
            !Number.isFinite(max) ||
            max <= min
        ) {
            return res.status(400).json({
                success: false,
                message: "Invalid threshold limits"
            });
        }

        const device = await Device.findOneAndUpdate(
            { deviceId: req.params.deviceId },
            { $set: { min, max } },
            { new: true, runValidators: true }
        );

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Thresholds updated successfully",
            data: device
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};

// Delete device
exports.deleteDevice = async (req, res) => {
    try {
        const device = await Device.findOneAndDelete({
            deviceId: req.params.deviceId
        });

        if (!device) {
            return res.status(404).json({
                success: false,
                message: "Device not found"
            });
        }

        res.status(200).json({
            success: true,
            message: "Device deleted successfully"
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: error.message
        });
    }
};
