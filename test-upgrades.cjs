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
    await call(
      "messages",
      { name: "Tester", email: account.email, message: "Help" },
      201,
    );
    await call("messages", null, 403);
    await call(
      "messages/000000000000000000000000",
      { status: "resolved" },
      403,
      "PATCH",
    );
    const local = client.db();
    await local
      .collection("users")
      .updateOne({ email: account.email }, { $set: { role: "admin" } });
    token = (await call("auth/login", account)).token;
    await call(
      "contact",
      { name: "Tester", email: account.email, message: "Legacy" },
      201,
    );
    const messages = await call("messages");
    assert.equal(messages.length, 2);
    for (const m of messages) {
      const path = "messages/" + m._id;
      await call(path, { status: "unknown" }, 400, "PATCH");
      for (const status of ["resolved", "new"])
        assert.equal(
          (await call(path, { status }, 200, "PATCH")).status,
          status,
        );
    }
    console.log("PASS 3 - Inbox permissions and status");
    await call("bookings", tour, 409);
    await call("bookings/" + first.reference, null, 204, "DELETE");
    await call("bookings", tour, 201);
    const parallel = await Promise.all(
      [1, 2].map(() =>
        fetch("http://127.0.0.1:51591/api/bookings", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: "Bearer " + token,
          },
          body: JSON.stringify({ ...tour, date: "2039-12-02" }),
        }),
      ),
    );
    assert.deepEqual(parallel.map((r) => r.status).sort(), [201, 409]);
    console.log("PASS 4 - Duplicate prevention and rebooking");
    assert.equal((await call("admin")).analytics.revenue, 0);
    await local.collection("bookings").insertMany([
      { paymentStatus: "paid", total: 500 },
      { paymentStatus: "pending", total: 200 },
    ]);
    const stats = (await call("admin")).analytics;
    assert.deepEqual([stats.paid, stats.pending, stats.revenue], [1, 1, 500]);
    console.log("PASS 5 - Paid totals and pending count");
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
