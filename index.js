
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

const MM2_PLACE_ID = "142823291";

app.get("/", (req, res) => {
  res.json({
    name: "NTR MM2 Finder API",
    status: "online",
    version: "1.0.0"
  });
});

app.get("/servers", async (req, res) => {
  try {
    const response = await fetch(
      `https://games.roblox.com/v1/games/${MM2_PLACE_ID}/servers/Public?limit=100`
    );

    if (!response.ok) {
      throw new Error("Roblox server lookup failed");
    }

    const data = await response.json();

    res.json({
      success: true,
      servers: data.data.map(server => ({
        id: server.id,
        playing: server.playing,
        maxPlayers: server.maxPlayers
      }))
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.listen(PORT, () => {
  console.log("NTR MM2 Finder API online");
});
