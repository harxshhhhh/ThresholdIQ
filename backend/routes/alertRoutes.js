
const express = require("express");
const router = express.Router();

const {
    getAlerts,
    acknowledgeAlert,
    resolveAlert
} = require("../controllers/alertController");

// Get all alerts
router.get("/", getAlerts);

// Acknowledge alert
router.patch("/:id/acknowledge", acknowledgeAlert);

// Resolve alert
router.patch("/:id/resolve", resolveAlert);

module.exports = router;
