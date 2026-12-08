
const express = require("express");
const mongoose = require("mongoose");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const User =
  mongoose.models.User ||
  mongoose.model(
    "User",
    new mongoose.Schema(
      {
        name: {
          type: String,
          required: true,
          trim: true,
          maxlength: 80
        },
        email: {
          type: String,
          required: true,
          unique: true,
          lowercase: true,
          trim: true
        },
        password: {
          type: String,
          required: true,
          select: false
        },
        role: {
          type: String,
          enum: ["OPERATOR", "ADMIN"],
          default: "OPERATOR",
          required: true
        }
      },
      { timestamps: true }
    )
  );

const router = express.Router();

const tokenFor = (user) =>
  jwt.sign(
    { id: user._id },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || "1d" }
  );

// OPERATOR Registration
router.post("/register", async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (
      !name ||
      !email ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password (minimum 8 characters) are required"
      });
    }

    const normalized = String(email).trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid email"
      });
    }

    if (await User.exists({ email: normalized })) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    const user = await User.create({
      name: String(name).trim(),
      email: normalized,
      password: await bcrypt.hash(password, 12),
      role: "OPERATOR"
    });

    return res.status(201).json({
      success: true,
      token: tokenFor(user),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error("Registration error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Registration failed"
    });
  }
});

// Login (ADMIN / OPERATOR)
router.post("/login", async (req, res) => {
  try {
    const email = String(req.body.email || "").trim().toLowerCase();

    const user = await User.findOne({ email }).select("+password");

    if (
      !user ||
      !(await bcrypt.compare(
        String(req.body.password || ""),
        user.password
      ))
    ) {
      return res.status(401).json({
        success: false,
        message: "Invalid email or password"
      });
    }

    return res.json({
      success: true,
      token: tokenFor(user),
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error("Login error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Login failed"
    });
  }
});

// One-time ADMIN Bootstrap
router.post("/bootstrap-admin", async (req, res) => {
  try {
    const receivedKey = req.get("x-admin-bootstrap-key");

    if (
      !process.env.ADMIN_BOOTSTRAP_KEY ||
      receivedKey !== process.env.ADMIN_BOOTSTRAP_KEY
    ) {
      return res.status(403).json({
        success: false,
        message: "Invalid bootstrap key"
      });
    }

    const { name, email, password } = req.body;

    if (
      !name ||
      !email ||
      typeof password !== "string" ||
      password.length < 8
    ) {
      return res.status(400).json({
        success: false,
        message: "Name, email and password (minimum 8 characters) are required"
      });
    }

    if (await User.exists({ role: "ADMIN" })) {
      return res.status(409).json({
        success: false,
        message: "An administrator has already been bootstrapped"
      });
    }

    const normalized = String(email).trim().toLowerCase();

    if (await User.exists({ email: normalized })) {
      return res.status(409).json({
        success: false,
        message: "Email already registered"
      });
    }

    const user = await User.create({
      name: String(name).trim(),
      email: normalized,
      password: await bcrypt.hash(password, 12),
      role: "ADMIN"
    });

    return res.status(201).json({
      success: true,
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        role: user.role
      }
    });

  } catch (error) {
    console.error("Admin bootstrap error:", error.message);

    return res.status(500).json({
      success: false,
      message: "Admin setup failed"
    });
  }
});

// Authentication Middleware
router.use(async (req, res, next) => {
  try {
    const header = req.get("authorization") || "";

    if (!header.startsWith("Bearer ")) {
      return res.status(401).json({
        success: false,
        message: "Authentication required"
      });
    }

    const decoded = jwt.verify(
      header.slice(7),
      process.env.JWT_SECRET
    );

    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: "Account not found"
      });
    }

    req.user = user;
    next();

  } catch (error) {
    return res.status(401).json({
      success: false,
      message: "Invalid or expired token"
    });
  }
});

// Get Current User
router.get("/me", (req, res) => {
  return res.json({
    success: true,
    user: {
      id: req.user._id,
      name: req.user.name,
      email: req.user.email,
      role: req.user.role
    }
  });
});

module.exports = router;

