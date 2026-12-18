import http from "node:http";
import fs from "node:fs";

const PORT = Number(process.env.LOGGER_PORT ?? 3001);

const server = http.createServer((req, res) => {
  if (req.method === "POST" && req.url === "/cs2_logs") {
    let body = "";
    req.on("data", (chunk) => (body += chunk));
    req.on("end", () => {
      if (body.trim()) {
        process.stdout.write(body);
        fs.appendFileSync("match.log", body);
      }
      res.writeHead(200);
      res.end("ok");
    });
    return;
  }
  res.writeHead(404);
  res.end();
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`Listening for CS2 logs on http://127.0.0.1:${PORT}/cs2_logs`);
});
