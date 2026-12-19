
const express = require("express");

const app = express();
app.use(express.json());

app.get("/", (req, res) => {
    res.json({
        name: "VOID MM2 PLAYER API",
        status: "online",
        version: "1.0"
    });
});

app.listen(process.env.PORT || 3000, () => {
    console.log("VOID MM2 API is online!");
});
