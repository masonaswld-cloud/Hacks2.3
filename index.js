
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

const USER_CACHE_TIME = 10 * 60 * 1000;
const RESULT_CACHE_TIME = 60 * 1000;

let lastPresenceRequest = 0;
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

async function getUser(username) {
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

  const user = data.data?.[0] || null;

  if (user) {
    userCache.set(key, {
      user,
      time: Date.now()
    });
  }

  return user;
}

async function getPresence(userId) {
  const wait = Date.now() - lastPresenceRequest;

  if (wait < REQUEST_INTERVAL) {
    return {
      available: false,
      reason: "RATE_LIMITED"
    };
  }

  lastPresenceRequest = Date.now();

  try {
    const data = await robloxRequest(PRESENCE_API, {
      method: "POST",
      body: JSON.stringify({
        userIds: [Number(userId)]
      })
    });

    return {
      available: true,
      presence: data.userPresences?.[0] || null
    };
  } catch (error) {
    return {
      available: false,
      reason: error.status === 401
        ? "AUTHENTICATION_REQUIRED"
        : error.status === 429
          ? "RATE_LIMITED"
          : "PRESENCE_UNAVAILABLE"
    };
  }
}

function getStatus(type) {
  const statuses = {
    0: "OFFLINE",
    1: "ONLINE",
    2: "ONLINE",
    3: "ONLINE"
  };

  return statuses[type] || "UNKNOWN";
}

app.get("/", (req, res) => {
  res.json({
    name: "NTR MM2 Finder",
    version: "5.0.0",
    status: "online",
    features: [
      "Roblox username lookup",
      "Player ID",
      "Presence status when available",
      "MM2 detection when available",
      "Public server join link when available"
    ]
  });
});

app.get("/health", (req, res) => {
  res.json({
    success: true,
    status: "online",
    version: "5.0.0"
  });
});

app.get("/lookup", async (req, res) => {
  const username = String(req.query.username || "").trim();

  if (!/^[a-zA-Z0-9_]{3,20}$/.test(username)) {
    return res.status(400).json({
      success: false,
      error: "Enter a valid Roblox username."
    });
  }

  const key = username.toLowerCase();
  const cached = resultCache.get(key);

  if (cached && Date.now() - cached.time < RESULT_CACHE_TIME) {
    return res.json({
      ...cached.result,
      cached: true
    });
  }

  try {
    const user = await getUser(username);

    if (!user) {
      return res.status(404).json({
        success: false,
        error: "Roblox username not found."
      });
    }

    const result = {
      success: true,

      player: {
        username: user.name,
        displayName: user.displayName,
        userId: user.id,
        profileUrl: `https://www.roblox.com/users/${user.id}/profile`
      },

      status: "UNKNOWN",

      mm2: {
        playing: null,
        serverFound: false,
        serverId: null,
        joinUrl: null
      },

      presenceAvailable: false,
      message: "Player found. Presence has not been verified."
    };

    const presenceResult = await getPresence(user.id);

    if (presenceResult.available) {
      const presence = presenceResult.presence;

      result.presenceAvailable = true;

      if (presence) {
        result.status = getStatus(
          presence.userPresenceType
        );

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

        result.mm2 = {
          playing: isMM2,
          serverFound: Boolean(serverId),
          serverId: serverId || null,
          joinUrl: serverId
            ? `https://www.roblox.com/games/start?placeId=${MM2_PLACE_ID}&gameInstanceId=${encodeURIComponent(serverId)}`
            : null
        };

        result.message = isMM2
          ? serverId
            ? "MM2 server information found."
            : "Playing MM2, but server information unavailable."
          : inGame
            ? "Playing another Roblox experience."
            : result.status === "OFFLINE"
              ? "Player is offline."
              : "Player is online.";
      } else {
        result.message = "Roblox returned no presence information.";
      }
    } else {
      result.presenceReason = presenceResult.reason;
      result.message = "Player found, but Roblox presence is unavailable.";
    }

    resultCache.set(key, {
      result,
      time: Date.now()
    });

    return res.json(result);

  } catch (error) {
    return res.status(error.status || 500).json({
      success: false,
      error: error.message,
      details: error.details || null
    });
  }
});

app.listen(PORT, "0.0.0.0", () => {
  console.log("NTR MM2 Finder v5.0 online");
});
