
const mongoose = require("mongoose");

const sensorSchema = new mongoose.Schema({
    deviceId: {
        type: String,
        required: true,
        index: true
    },
    value: {
        type: Number,
        required: true
    },
    unit: {
        type: String,
        required: true
    },
    severity: {
        type: String,
        enum: ["normal", "warning", "critical"],
        required: true
    },
    timestamp: {
        type: Date,
        default: Date.now
    }
}, {
    timestamps: true
});

module.exports = mongoose.model("Sensor", sensorSchema);
