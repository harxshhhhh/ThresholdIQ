
const express = require("express");
const router = express.Router();

const {
    receiveSensorData,
    getSensorReadings
} = require("../controllers/sensorController");

// Receive sensor data
router.post("/", receiveSensorData);

// Retrieve sensor readings
router.get("/", getSensorReadings);

module.exports = router;
