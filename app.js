const express = require("express");
const cors = require("cors");
const path = require("path");
const {
  PORT,
  API_BASE_URL,
  CHECKIN_BASE_URL,
  PUBLIC_BASE_URL,
} = require("./config/appConfig");

const guestRoutes = require("./routes/guestRoutes");
const checkinRoutes = require("./routes/checkinRoutes");
const adminRoutes = require("./routes/adminRoutes");
const webhookRoutes = require("./routes/webhookRoutes");

const app = express();

app.use(cors());
app.use(express.json());

app.get("/config.js", (req, res) => {
  const payload = {
    apiBaseUrl: API_BASE_URL,
    checkinBaseUrl: CHECKIN_BASE_URL,
    publicBaseUrl: PUBLIC_BASE_URL,
  };
  res.type("application/javascript");
  res.send(`window.APP_CONFIG = ${JSON.stringify(payload)};`);
});

app.get("/", (req, res) => {
  res.redirect(301, "/ticket.html");
});

app.use(express.static(path.join(__dirname, "public")));

app.use("/api/guests", guestRoutes);
app.use("/api/checkin", checkinRoutes);
app.use("/admin", adminRoutes);
app.use("/webhooks", webhookRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ ok: false, message: "Internal error" });
});

module.exports = { app, PORT };
