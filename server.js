require("dotenv").config();
const { app, PORT } = require("./app");

const server = app.listen(PORT, () => {
  console.log(`Server running at http://localhost:${PORT}`);
});

setInterval(() => {
  console.log("Server alive", new Date().toISOString());
}, 5000);

process.on("SIGINT", () => {
  server.close(() => {
    process.exit(0);
  });
});
