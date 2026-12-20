
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

const PLACE_ID = "142823291";
const API_URL =
  `https://games.roblox.com/v1/games/${PLACE_ID}/servers/Public`;

let cachedServers = null;
let lastFetch = 0;
let fetching = false;

const CACHE_TIME = 60 * 1000;

app.get("/", (req, res) => {
  res.json({
    name: "NTR MM2 Finder",
    version: "3.0.0",
    status: "online"
  });
});

app.get("/health", (req, res) => {
  res.json({
    success: true,
    status: "online",
    cacheAvailable: !!cachedServers,
    cacheAge: cachedServers
      ? Math.floor((Date.now() - lastFetch) / 1000)
      : null
  });
});

app.get("/servers", async (req, res) => {
  try {
    const now = Date.now();

    // Return cached results
    if (cachedServers && now - lastFetch < CACHE_TIME) {
      return res.json({
        success: true,
        cached: true,
        servers: cachedServers
      });
    }

    // Avoid simultaneous Roblox requests
    if (fetching) {
      if (cachedServers) {
        return res.json({
          success: true,
          cached: true,
          servers: cachedServers
        });
      }

      return res.status(503).json({
        success: false,
        error: "Server lookup already running. Try again shortly."
      });
    }

    fetching = true;

    try {
      const response = await fetch(
        `${API_URL}?limit=100&sortOrder=Asc`,
        {
          headers: {
            Accept: "application/json"
          }
        }
      );

      if (!response.ok) {
        const details = await response.text();

        return res.status(502).json({
          success: false,
          error: "Roblox server lookup failed",
          robloxStatus: response.status,
          details: details.slice(0, 300),
          cachedAvailable: !!cachedServers
        });
      }

      const data = await response.json();

      cachedServers = data.data.map(server => ({
        id: server.id,
        playing: server.playing,
        maxPlayers: server.maxPlayers
      }));

      lastFetch = Date.now();

      return res.json({
        success: true,
        cached: false,
        count: cachedServers.length,
        servers: cachedServers
      });

    } finally {
      fetching = false;
    }

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("NTR MM2 Finder v3.0 online");
});
