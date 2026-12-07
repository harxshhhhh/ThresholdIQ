console.log("HEALTH ROUTE REGISTERED");

const express = require("express");
const cors = require("cors");
require("dotenv").config();

const connectDB = require("./config/database");

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Sensor API
const sensorRoutes = require("./routes/sensorRoutes");
app.use("/api/sensors", sensorRoutes);

// Alert API
const alertRoutes = require("./routes/alertRoutes");
app.use("/api/alerts", alertRoutes);

// Device API
const deviceRoutes = require("./routes/deviceRoutes");
app.use("/api/devices", deviceRoutes);

// Home route
app.get("/", (req, res) => {
    res.json({
        success: true,
        message: "ThresholdIQ Backend is Running!",
        database: "MongoDB Atlas"
    });
});

// Health check
app.get("/api/health", (req, res) => {
    res.status(200).json({
        success: true,
        message: "Server is healthy"
    });
});

// Start server
const startServer = async () => {
    try {
        await connectDB();

        const PORT = process.env.PORT || 5000;

        app.listen(PORT, () => {
            console.log(`ThresholdIQ server running on port ${PORT}`);
        });

    } catch (error) {
        console.error("Server startup failed:", error);
        process.exit(1);
    }
};

startServer();
