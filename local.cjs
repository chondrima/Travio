const { spawn } = require("node:child_process");
const { MongoMemoryServer } = require("mongodb-memory-server-core");
const fs = require("node:fs"),
  path = require("node:path");
const config = path.join(require("node:os").homedir(), ".travio-services.env");
if (!process.env.TRAVIO_HOME) {
  for (const file of [config, path.join(__dirname, "server", ".env")]) {
    if (!fs.existsSync(file)) continue;
    const values = require("./server/node_modules/dotenv").parse(
      fs.readFileSync(file),
    );
    for (const [key, value] of Object.entries(values)) {
      if (
        /^(MONGODB_URI|STRIPE_SECRET_KEY|STRIPE_WEBHOOK_SECRET|SMTP_HOST|SMTP_PORT|SMTP_USER|SMTP_PASS|SMTP_FROM|SUPPORT_TO)$/.test(
          key,
        ) &&
        value
      )
        process.env[key] ??= value;
    }
  }
}
const external = process.env.TRAVIO_HOME ? "" : process.env.MONGODB_URI;
const home =
  process.env.TRAVIO_HOME || path.join(require("node:os").homedir(), ".travio");
fs.mkdirSync(home, { recursive: true, mode: 0o700 });
const secret = path.join(home, "secret");
if (!fs.existsSync(secret))
  fs.writeFileSync(
    secret,
    require("node:crypto").randomBytes(48).toString("hex"),
    { mode: 0o600, flag: "wx" },
  );
let db,
  closing = false;
const children = [];
async function stop(code) {
  if (closing) return;
  closing = true;
  for (const c of children) c.kill();
  if (db) await db.stop({ doCleanup: false });
  process.exit(code);
}
function start(dir, args, env = {}) {
  const child = spawn(process.execPath, args, {
    cwd: dir,
    stdio: "inherit",
    env: { ...process.env, ...env },
  });
  children.push(child);
  child.on("exit", (code) => stop(code ?? 1));
}
// Serialize startup before mongod can open the same WiredTiger directory twice.
const guard = require("node:net").createServer((socket) => socket.end());
async function alreadyRunning() {
  try {
    const api = await fetch("http://127.0.0.1:5055/api/health", {
      signal: AbortSignal.timeout(1000),
    });
    if (!api.ok) return false;
    const res = await fetch("http://localhost:5173/api/health", {
      signal: AbortSignal.timeout(1500),
    });
    const health = await res.json();
    return (
      res.ok && health.connected === true && typeof health.stripe === "boolean"
    );
  } catch {
    return false;
  }
}
function databaseInUse() {
  try {
    const pid = Number(fs.readFileSync(path.join(home, "mongod.lock"), "utf8"));
    if (!Number.isSafeInteger(pid) || pid <= 0) return false;
    process.kill(pid, 0);
    return true;
  } catch (err) {
    if (["ENOENT", "ESRCH"].includes(err.code)) return false;
    throw err;
  }
}
function showSite() {
  console.log("Travio • http://localhost:5173/ • Press Control+C to stop");
  if (process.argv[2] === "--open" && process.platform === "darwin")
    spawn("/usr/bin/open", ["http://localhost:5173/"]);
}
async function main() {
  const acquired = await new Promise((resolve, reject) => {
    guard.once("error", (e) =>
      e.code === "EADDRINUSE" ? resolve(false) : reject(e),
    );
    guard.listen(5056, "127.0.0.1", () => resolve(true));
  });
  if (!acquired || databaseInUse() || (await alreadyRunning())) {
    if (process.argv[2] === "promote" || process.env.TRAVIO_HOME)
      throw Error("Stop the running Travio server first.");
    for (let attempt = 0; attempt < 12; attempt++) {
      if (await alreadyRunning()) {
        guard.close();
        showSite();
        return;
      }
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
    throw Error(
      "Travio is busy. Check the running server or port 5056 and retry.",
    );
  }
  if (!external)
    db = await MongoMemoryServer.create({
      instance: { dbPath: home, storageEngine: "wiredTiger" },
    });
  console.log(
    external ? "Travio • configured MongoDB" : "Travio • local MongoDB",
  );
  start("server", ["index.js", ...process.argv.slice(2)], {
    MONGODB_URI: external || db.getUri("travio"),
    JWT_SECRET: fs.readFileSync(secret, "utf8"),
    ALLOW_UNPAID: external ? "false" : "true",
    PORT: "5055",
    HOST: "127.0.0.1",
    LOCAL_CHECKOUT_SYNC: "true",
    CLIENT_URL: "http://localhost:5173",
  });
  if (!["promote", "check-services"].includes(process.argv[2])) {
    start("client", ["node_modules/vite/bin/vite.js"]);
    for (let i = 0; i < 180 && !closing; i++) {
      await new Promise((resolve) => setTimeout(resolve, 350));
      if (await alreadyRunning()) return showSite();
    }
    if (!closing)
      throw Error("Travio failed to start. Check the terminal output.");
  }
}
process.on("SIGINT", () => stop(0));
process.on("SIGTERM", () => stop(0));
main().catch((e) => {
  console.error(e);
  stop(1);
});
