
const express = require("express");

const app = express();
const PORT = process.env.PORT || 3000;

const MM2_PLACE_ID = 142823291;

const USER_API =
  "https://users.roblox.com/v1/usernames/users";

const PRESENCE_API =
  "https://presence.roblox.com/v1/presence/users";

const userCache = new Map();
const resultCache = new Map();

let lastPresenceRequest = 0;
let activeLookups = new Map();

const CACHE_TIME = 60 * 1000;
const USER_CACHE_TIME = 10 * 60 * 1000;
const REQUEST_INTERVAL = 2000;

async function robloxRequest(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    signal: AbortSignal.timeout(12000),
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...options.headers
    }
  });

  const text = await response.text();

  let data;

  try {
    data = JSON.parse(text);
  } catch {
    data = { message: text.slice(0, 300) };
  }

  if (!response.ok) {
    const error = new Error("Roblox API request failed");
    error.status = response.status;
    error.details = data;
    throw error;
  }

  return data;
}

async function getUserId(username) {
  const key = username.toLowerCase();
  const cached = userCache.get(key);

  if (cached && Date.now() - cached.time < USER_CACHE_TIME) {
    return cached.user;
  }

  const data = await robloxRequest(USER_API, {
    method: "POST",
    body: JSON.stringify({
      usernames: [username],
      excludeBannedUsers: false
    })
  });

  if (!data.data || !data.data.length) {
    return null;
  }

  const user = data.data[0];

  userCache.set(key, {
    user,
    time: Date.now()
  });

  return user;
}

async function getPresence(userId) {
  const now = Date.now();

  if (now - lastPresenceRequest < REQUEST_INTERVAL) {
    const error = new Error("Please wait before another lookup.");
    error.status = 429;
    throw error;
  }

  lastPresenceRequest = now;

  const data = await robloxRequest(PRESENCE_API, {
    method: "POST",
    body: JSON.stringify({
      userIds: [Number(userId)]
    })
  });

  return data.userPresences?.[0] || null;
}

function getStatus(type) {
  const statuses = {
    0: "OFFLINE",
    1: "ONLINE",
    2: "IN GAME",
    3: "IN STUDIO"
  };

  return statuses[type] || "UNKNOWN";
}

app.get("/", (req, res) => {
  res.json({
    name: "NTR MM2 Finder",
    version: "4.0.0",
    status: "online",
    features: [
      "Username lookup",
      "Online status",
      "Game presence",
      "MM2 detection",
      "Public join information"
    ]
  });
});

app.get("/health", (req, res) => {
  res.json({
    success: true,
    status: "online",
    version: "4.0.0"
  });
});

app.get("/lookup", async (req, res) => {
  const username = String(req.query.username || "").trim();

  if (!username || username.length > 20) {
    return res.status(400).json({
      success: false,
      error: "Enter a valid Roblox username."
    });
  }

  const cacheKey = username.toLowerCase();
  const cached = resultCache.get(cacheKey);

  if (cached && Date.now() - cached.time < CACHE_TIME) {
    return res.json({
      ...cached.result,
      cached: true
    });
  }

  if (activeLookups.has(cacheKey)) {
    try {
      return res.json(await activeLookups.get(cacheKey));
    } catch (error) {
      return res.status(error.status || 500).json({
        success: false,
        error: error.message
      });
    }
  }

  const lookup = (async () => {
    const user = await getUserId(username);

    if (!user) {
      return {
        success: false,
        error: "Roblox username not found."
      };
    }

    const presence = await getPresence(user.id);

    if (!presence) {
      return {
        success: true,
        player: {
          username: user.name,
          displayName: user.displayName,
          userId: user.id
        },
        status: "UNKNOWN",
        message: "Roblox returned no presence information."
      };
    }

    const inGame = presence.userPresenceType === 2;

    const isMM2 =
      inGame &&
      (
        Number(presence.rootPlaceId) === MM2_PLACE_ID ||
        Number(presence.placeId) === MM2_PLACE_ID
      );

    const serverId = isMM2
      ? presence.gameId
      : null;

    return {
      success: true,

      player: {
        username: user.name,
        displayName: user.displayName,
        userId: user.id
      },

      status: getStatus(presence.userPresenceType),

      presence: {
        lastLocation: presence.lastLocation || null,
        placeId: presence.placeId || null,
        rootPlaceId: presence.rootPlaceId || null
      },

      mm2: {
        playing: isMM2,
        serverFound: Boolean(serverId),
        serverId: serverId || null,
        joinUrl: serverId
          ? `https://www.roblox.com/games/start?placeId=${MM2_PLACE_ID}&gameInstanceId=${encodeURIComponent(serverId)}`
          : null
      },

      message: isMM2
        ? serverId
          ? "MM2 server information available."
          : "Playing MM2, but server information is hidden."
        : inGame
          ? "Playing another Roblox experience."
          : "Not currently in a game."
    };
  })();

  activeLookups.set(cacheKey, lookup);

  try {
    const result = await lookup;

    if (result.success) {
      resultCache.set(cacheKey, {
        result,
        time: Date.now()
      });
    }

    return res.json(result);

  } catch (error) {
    return res.status(error.status || 500).json({
      success: false,
      error: error.message,
      robloxStatus: error.status || null,
      details: error.details || null
    });

  } finally {
    activeLookups.delete(cacheKey);
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("NTR MM2 Finder v4.0 online");
});
