require("dotenv").config();
const express = require("express");
const cors = require("cors");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const connectDB = require("./config/database");
const authRoutes = require("./auth");
const User = mongoose.models.User || mongoose.model("User", new mongoose.Schema({
  name: String, email: String, password: String, role: String
}, { timestamps: true }));

const app = express();
app.use(cors({ origin: process.env.CLIENT_ORIGIN ? process.env.CLIENT_ORIGIN.split(",") : true }));
app.use(express.json({ limit: "1mb" }));

app.get("/", (req,res)=>res.json({success:true,message:"ThresholdIQ API is running"}));
app.get("/api/health",(req,res)=>res.status(200).json({success:true,message:"Server is healthy"}));
app.use("/api/auth", authRoutes);

const authenticate = async (req,res,next) => {
  try {
    const header=req.get("authorization") || "";
    if (!header.startsWith("Bearer ")) return res.status(401).json({success:false,message:"Authentication required"});
    const payload=jwt.verify(header.slice(7),process.env.JWT_SECRET);
    const user=await User.findById(payload.id);
    if (!user) return res.status(401).json({success:false,message:"Account not found"});
    req.user=user; next();
  } catch(e) { return res.status(401).json({success:false,message:"Invalid or expired token"}); }
};
const adminOnly=(req,res,next)=>req.user?.role==="ADMIN" ? next() : res.status(403).json({success:false,message:"ADMIN role required"});

app.use("/api", authenticate);
app.use("/api/devices", (req,res,next) => req.method === "GET" ? next() : adminOnly(req,res,next), require("./routes/deviceRoutes"));
app.use("/api/sensors", require("./routes/sensorRoutes"));
app.use("/api/alerts", require("./routes/alertRoutes"));

const startServer=async()=>{
  try {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not configured");
    if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) throw new Error("JWT_SECRET must contain at least 32 characters");
    await connectDB();
    const PORT=process.env.PORT || 5000;
    app.listen(PORT,()=>console.log(`ThresholdIQ server running on port ${PORT}`));
  } catch(error) { console.error("Server startup failed:",error.message); process.exit(1); }
};
if (require.main===module) startServer();
module.exports={app,startServer};
