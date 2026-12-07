
const Alert = require("../models/Alert");

// Get all alerts
exports.getAlerts = async (req, res) => {
    try {
        const alerts = await Alert.find()
            .sort({ createdAt: -1 });

        res.status(200).json({
            success: true,
            count: alerts.length,
            data: alerts
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to retrieve alerts",
            error: error.message
        });
    }
};

// Acknowledge an alert
exports.acknowledgeAlert = async (req, res) => {
    try {
        const alert = await Alert.findById(req.params.id);

        if (!alert) {
            return res.status(404).json({
                success: false,
                message: "Alert not found"
            });
        }

        if (alert.status !== "active") {
            return res.status(400).json({
                success: false,
                message: "Only active alerts can be acknowledged"
            });
        }

        alert.status = "acknowledged";
        await alert.save();

        res.status(200).json({
            success: true,
            message: "Alert acknowledged successfully",
            data: alert
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to acknowledge alert",
            error: error.message
        });
    }
};

// Resolve an alert
exports.resolveAlert = async (req, res) => {
    try {
        const alert = await Alert.findById(req.params.id);

        if (!alert) {
            return res.status(404).json({
                success: false,
                message: "Alert not found"
            });
        }

        if (alert.status === "resolved") {
            return res.status(400).json({
                success: false,
                message: "Alert is already resolved"
            });
        }

        alert.status = "resolved";
        alert.resolvedAt = new Date();

        await alert.save();

        res.status(200).json({
            success: true,
            message: "Alert resolved successfully",
            data: alert
        });

    } catch (error) {
        res.status(500).json({
            success: false,
            message: "Failed to resolve alert",
            error: error.message
        });
    }
};
