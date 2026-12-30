// Run from the Travio root. Only a disposable local MongoDB is used.
const req = require("node:module").createRequire(
  require("node:path").resolve("package.json"),
);
const { MongoMemoryServer } = req("mongodb-memory-server-core");
const { MongoClient } = req("./server/node_modules/mongoose").mongo;
const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { randomUUID } = require("node:crypto");
async function test() {
  const db = await MongoMemoryServer.create();
  const uri = db.getUri("check_five");
  const client = new MongoClient(uri);
  const child = spawn(process.execPath, ["server/index.js"], {
    env: {
      ...process.env,
      DOTENV_CONFIG_PATH: require("node:os").devNull,
      HOST: "127.0.0.1",
      PORT: "51591",
      MONGODB_URI: uri,
      JWT_SECRET: randomUUID(),
      STRIPE_SECRET_KEY: "",
      SMTP_HOST: "",
      ALLOW_UNPAID: "true",
    },
    stdio: ["ignore", "pipe", "inherit"],
  });
  try {
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error("Server timeout")), 25000);
      child.stdout.on("data", (d) => {
        if (String(d).includes("Travio API ready")) {
          clearTimeout(timer);
          resolve();
        }
      });
      child.once("exit", () => {
        clearTimeout(timer);
        reject(Error("Server stopped"));
      });
    });
    let token = "";
    const call = async (
      path,
      body,
      status = 200,
      method = body ? "POST" : "GET",
    ) => {
      const response = await fetch("http://127.0.0.1:51591/api/" + path, {
        method,
        headers: {
          "Content-Type": "application/json",
          Authorization: "Bearer " + token,
        },
        body: body ? JSON.stringify(body) : undefined,
      });
      assert.equal(
        response.status,
        status,
        path + " returned " + response.status,
      );
      return response.status === 204 ? null : response.json();
    };
    const account = {
      name: "Test",
      email: "demo@example.org",
      password: "Aa!2" + randomUUID(),
    };
    for (const password of [
      "abcdefgh",
      "Strong12",
      "PASSWORD1!",
      "lowercase1!",
      "Abcdefgh!",
      "Ab1!",
    ])
      await call("auth/register", { ...account, password }, 400);
    token = (await call("auth/register", account)).token;
    console.log("PASS 1 - Registration");
    const tour = { kind: "tour", itemId: 1, date: "2039-12-01", guests: 1 };
    const first = await call("bookings", tour, 201);
    assert.equal(
      (await call("bookings?date=2039-12-01&status=unpaid")).length,
      1,
    );
    assert.equal((await call("bookings?status=paid")).length, 0);
    await call("bookings?date=2039-02-30", null, 400);
    await call("bookings?status=fake", null, 400);
    const originalToken = token;
    token = (
      await call("auth/register", { ...account, email: "other@example.org" })
    ).token;
    assert.equal((await call("bookings?status=unpaid")).length, 0);
    token = originalToken;
    console.log("PASS 2 - Trip filters");
  } finally {
    child.kill();
    await client.close();
    await db.stop();
  }
}
test().catch((e) => {
  console.error(e.message);
  process.exitCode = 1;
});
