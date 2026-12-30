const assert = require("node:assert/strict");
const { chromium } = require("playwright");
async function test() {
  const browser = await chromium.launch({ channel: "chrome", headless: true });
  try {
    const page = await browser.newPage({
      viewport: { width: 390, height: 844 },
    });
    page.setDefaultTimeout(6000);
    page.on("pageerror", (e) => console.error(e));
    await page.route("https://**/*", (route) => route.abort());
    await page.goto("http://localhost:5173/");
    const click = (text) =>
      page.getByText(text, { exact: true }).first().click();
    await click("Sign in");
    await click("Create an account");
    const email = "trav@example.org";
    for (const [k, v] of Object.entries({
      name: "Test",
      email,
      password: "test-only-987",
    }))
      await page.fill("[name=" + k + "]", v);
    await click("Register");
    await page.waitForURL("**/packages");
    await click("Explore");
    await page.locator(".save").first().click();
    await page.waitForSelector(".saved");
    await page.reload();
    await page.waitForSelector(".saved");
    await click("Hotels");
    await click("Reserve →");
    await page.fill("[type=date]", "2031-01-01");
    await click("Check availability");
    await click("Reserve without payment");
    await page.waitForSelector(".booking");
    await page.reload();
    await page.waitForSelector(".booking");
    console.log(
      "mobile, registration, wishlist and booking reload passed",
      await page.evaluate(() => document.body.scrollWidth),
    );
    const token = await page.evaluate(() =>
      localStorage.getItem("travio.token"),
    );
    const call = (route, body, auth = token) =>
      fetch("http://127.0.0.1:5055/api/" + route, {
        headers: {
          authorization: "Bearer " + auth,
          "Content-Type": "application/json",
        },
        method: body ? "POST" : "GET",
        body: body && JSON.stringify(body),
      });
    assert.equal((await call("admin")).status, 403);
    assert.equal((await call("messages")).status, 403);
    assert.equal((await call("bookings", null, "")).status, 401);
    assert.equal(
      (
        await call("messages", {
          name: "Test",
          email,
          message: "Testing support",
        })
      ).status,
      201,
    );
    const support = await call("contact", {
      name: "Test",
      email,
      message: "Legacy endpoint",
    });
    assert.equal(support.status, 201);
    assert.equal((await support.json()).contactMessage.status, "new");
    const review = await fetch("http://127.0.0.1:5055/api/reviews/1", {
      method: "PUT",
      headers: {
        authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ rating: 5, comment: "Wonderful" }),
    });
    assert.equal(review.status, 204);
    assert.equal((await (await call("reviews/1")).json())[0].rating, 5);
    const tour = await call("bookings", {
      kind: "tour",
      itemId: 1,
      date: "2032-03-01",
      guests: 2,
      total: 1,
    });
    assert.equal(tour.status, 201);
    const row = (await (await call("bookings")).json())[0];
    assert.equal(row.total, 24800);
    assert.equal(
      (
        await fetch("http://127.0.0.1:5055/api/bookings/" + row.reference, {
          method: "DELETE",
          headers: { authorization: "Bearer " + token },
        })
      ).status,
      204,
    );
    const b = {
      kind: "hotel",
      itemId: 2,
      date: "2032-02-02",
      guests: 6,
      rooms: 6,
      roomType: "Standard",
      nights: 2,
    };
    assert.equal(
      (await call("bookings", { ...b, date: "2020-01-01" })).status,
      400,
    );
    const results = await Promise.all([
      call("bookings", b),
      call("bookings", b),
    ]);
    assert.deepEqual(results.map((r) => r.status).sort(), [201, 409]);
    assert.equal(
      (await (await call("availability", { ...b, date: "2032-02-03" })).json())
        .available,
      0,
    );
    console.log(
      "authorization, contact, validation, concurrent booking and overlap passed",
    );
  } finally {
    await browser.close();
  }
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
