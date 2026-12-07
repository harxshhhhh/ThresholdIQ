
const mongoose = require("mongoose");

const alertSchema = new mongoose.Schema({
    deviceId: {
        type: String,
        required: true,
        index: true
    },
    deviceName: {
        type: String,
        required: true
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
        enum: ["warning", "critical"],
        required: true
    },
    status: {
        type: String,
        enum: ["active", "acknowledged", "resolved"],
        default: "active"
    },
    resolvedAt: {
        type: Date,
        default: null
    }
}, {
    timestamps: true
});

module.exports = mongoose.model("Alert", alertSchema);
