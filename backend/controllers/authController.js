const jwt = require("jsonwebtoken");
const User = require("../models/User");

const tokenFor = user => jwt.sign({ sub:user._id, role:user.role }, process.env.JWT_SECRET, { expiresIn:"1d" });
const publicUser = user => ({ id:user._id, name:user.name, email:user.email, role:user.role });

exports.register = async (req, res) => {
  try {
    const { name, email, password, role = "OPERATOR", adminCode } = req.body;
    if (!name || !email || typeof password !== "string" || password.length < 8)
      return res.status(400).json({ success:false, message:"Name, valid email and password (minimum 8 characters) are required" });
    const normalizedEmail = String(email).trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail))
      return res.status(400).json({ success:false, message:"Enter a valid email address" });
    if (!["ADMIN","OPERATOR"].includes(role))
      return res.status(400).json({ success:false, message:"Invalid role" });
    if (role === "ADMIN" && (!process.env.ADMIN_REGISTRATION_CODE || adminCode !== process.env.ADMIN_REGISTRATION_CODE))
      return res.status(403).json({ success:false, message:"A valid admin registration code is required" });
    const user = await User.create({ name:String(name).trim(), email:normalizedEmail, password, role });
    return res.status(201).json({ success:true, message:"Registration successful", token:tokenFor(user), user:publicUser(user) });
  } catch (error) {
    if (error.code === 11000) return res.status(409).json({ success:false, message:"An account with this email already exists" });
    return res.status(500).json({ success:false, message:"Registration failed" });
  }
};

exports.login = async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();
    const user = await User.findOne({ email }).select("+password");
    if (!user || !(await user.comparePassword(String(req.body.password || ""))))
      return res.status(401).json({ success:false, message:"Invalid email or password" });
    return res.json({ success:true, message:"Login successful", token:tokenFor(user), user:publicUser(user) });
  } catch (error) {
    return res.status(500).json({ success:false, message:"Login failed" });
  }
};
exports.me = (req, res) => res.json({ success:true, user:publicUser(req.user) });
