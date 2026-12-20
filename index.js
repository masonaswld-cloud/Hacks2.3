
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

const MM2_PLACE_ID = "142823291";
const ROBLOX_API =
  `https://games.roblox.com/v1/games/${MM2_PLACE_ID}/servers/Public`;

app.get("/", (req, res) => {
  res.json({
    name: "NTR MM2 Finder",
    version: "2.0.0",
    status: "online",
    endpoints: ["/health", "/servers"]
  });
});

app.get("/health", (req, res) => {
  res.json({
    success: true,
    status: "online"
  });
});

app.get("/servers", async (req, res) => {
  try {
    const limit = Math.min(
      Math.max(Number(req.query.limit) || 25, 1),
      100
    );

    const cursor = req.query.cursor;

    const url = new URL(ROBLOX_API);
    url.searchParams.set("limit", String(limit));
    url.searchParams.set("sortOrder", "Asc");

    if (cursor) {
      url.searchParams.set("cursor", cursor);
    }

    const response = await fetch(url, {
      headers: {
        "Accept": "application/json",
        "User-Agent": "NTR-MM2-Finder/2.0"
      }
    });

    const body = await response.text();

    if (!response.ok) {
      return res.status(502).json({
        success: false,
        error: "Roblox rejected the request",
        robloxStatus: response.status,
        details: body.slice(0, 500)
      });
    }

    const data = JSON.parse(body);

    res.json({
      success: true,
      game: "Murder Mystery 2",
      placeId: MM2_PLACE_ID,
      count: data.data.length,
      servers: data.data.map(server => ({
        id: server.id,
        playing: server.playing,
        maxPlayers: server.maxPlayers,
        ping: server.ping
      })),
      nextPageCursor: data.nextPageCursor || null
    });

  } catch (error) {
    res.status(500).json({
      success: false,
      error: error.message
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("NTR MM2 Finder v2.0 online");
});
