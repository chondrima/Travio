import "dotenv/config";
import express from "express";
import cors from "cors";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import mongoose from "mongoose";
import Stripe from "stripe";
import nodemailer from "nodemailer";
import { randomUUID } from "node:crypto";
const env = process.env;
if (!env.MONGODB_URI || !(env.JWT_SECRET?.length >= 32))
  throw Error("Set MONGODB_URI and JWT_SECRET (32+ characters)");
const localSync =
  env.LOCAL_CHECKOUT_SYNC === "true" && env.HOST === "127.0.0.1";
const origin = env.CLIENT_URL || "http://localhost:5173";
if (
  env.STRIPE_SECRET_KEY &&
  (!/^[rs]k_test_[a-zA-Z0-9]+$/.test(env.STRIPE_SECRET_KEY) ||
    (!localSync && !env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_")))
)
  throw Error("Requires Stripe test key and webhook secret");
const stripe = env.STRIPE_SECRET_KEY ? new Stripe(env.STRIPE_SECRET_KEY) : null;
const mail =
  env.SMTP_HOST && env.SUPPORT_TO && env.SMTP_FROM
    ? nodemailer.createTransport({
        host: env.SMTP_HOST,
        port: Number(env.SMTP_PORT || 587),
        secure: env.SMTP_PORT === "465",
        requireTLS: Boolean(env.SMTP_USER),
        auth: env.SMTP_USER
          ? { user: env.SMTP_USER, pass: env.SMTP_PASS }
          : undefined,
        connectionTimeout: 8000,
      })
    : null;
const model = (name, fields) =>
  mongoose.model(name, new mongoose.Schema(fields, { timestamps: true }));
const User = model("User", {
  name: String,
  email: { type: String, unique: true },
  password: String,
  role: { type: String, default: "traveler" },
  wishlist: [Number],
});
// Keep the original contact API and collection available to existing clients.
const messageFields = {
  name: { type: String, required: true },
  email: { type: String, required: true },
  message: { type: String, required: true },
  status: { type: String, default: "new" },
  delivered: Boolean,
};
const ContactMessage = model("ContactMessage", messageFields);
const Message = model("Message", messageFields);
const bookingFields = {
  userId: mongoose.Schema.Types.ObjectId,
  reference: { type: String, unique: true, sparse: true },
  kind: String,
  itemId: Number,
  title: String,
  date: String,
  guests: Number,
  rooms: Number,
  roomType: String,
  nights: Number,
  total: Number,
  paymentStatus: String,
  slots: { type: [String], default: undefined, unique: true, sparse: true },
  session: String,
};
const bookingSchema = new mongoose.Schema(bookingFields, { timestamps: true });
// Database uniqueness also protects simultaneous submissions.
bookingSchema.index(
  { userId: 1, itemId: 1, date: 1 },
  {
    unique: true,
    name: "active_tour",
    partialFilterExpression: {
      kind: "tour",
      paymentStatus: { $in: ["pending", "unpaid", "paid"] },
    },
  },
);
const Booking = mongoose.model("Booking", bookingSchema);
try {
  await mongoose.connect(env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
} catch {
  console.error(
    "MongoDB connection failed. Check URI, credentials and network access.",
  );
  process.exit(1);
}
await Promise.all([User.init(), Booking.init()]);
console.log("Booking indexes ready");
if (process.argv[2] === "promote") {
  const user = await User.findOneAndUpdate(
    { email: process.argv[3]?.toLowerCase() || "" },
    { role: "admin" },
  );
  if (!user) throw Error("Register the account first");
  console.log("Admin access granted. Sign in again.");
  await mongoose.disconnect();
  process.exit(0);
}
if (process.argv[2] === "check-services") {
  console.log("MongoDB connected");
  for (const [name, verify] of [
    ["SMTP", mail && (() => mail.verify())],
    [
      "Stripe test",
      stripe && (() => stripe.checkout.sessions.list({ limit: 1 })),
    ],
  ]) {
    if (!verify) {
      console.log(name, "not configured");
      continue;
    }
    try {
      await verify();
      console.log(name, "connected");
    } catch {
      console.error(name, "verification failed");
      process.exitCode = 1;
    }
  }
  await mongoose.disconnect();
  process.exit(process.exitCode || 0);
}
const app = express();
const run = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);
function check(ok, message, status = 400) {
  if (!ok) throw Object.assign(Error(message), { http: status });
}
const clean = (value, max = 100) => {
  check(
    typeof value === "string" && value.trim() && value.length <= max,
    "Check required fields and length",
  );
  return value.trim();
};
function emailOf(value) {
  const email = clean(value, 254).toLowerCase();
  check(/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email), "Invalid email");
  return email;
}
app.use(cors({ origin }));
async function updatePayment(session) {
  const filter = { session: session.id, paymentStatus: "pending" };
  if (
    session.payment_status === "paid" &&
    session.currency === "bdt" &&
    session.mode === "payment"
  )
    await Booking.updateOne(
      {
        ...filter,
        total: session.amount_total / 100,
        reference: session.client_reference_id,
      },
      { paymentStatus: "paid" },
    );
  else if (session.status === "expired")
    await Booking.updateOne(filter, {
      paymentStatus: "expired",
      $unset: { slots: 1 },
    });
}
// Local checkout has no public webhook URL. Reconcile pending sessions
// from Stripe directly, including those left open when Travio stopped.
if (stripe && localSync) {
  async function syncPending() {
    try {
      const cursor = Booking.find({
        paymentStatus: "pending",
        session: { $type: "string" },
      })
        .select("session")
        .lean()
        .cursor();
      for await (const booking of cursor) {
        try {
          await updatePayment(
            await stripe.checkout.sessions.retrieve(booking.session),
          );
        } catch {
          console.warn("Stripe session check failed. Will retry.");
        }
      }
    } catch {
      console.warn("Could not read pending bookings.");
    }
    setTimeout(syncPending, 60000).unref();
  }
  syncPending();
}
app.post(
  "/api/stripe/webhook",
  express.raw({ type: "application/json" }),
  run(async (req, res) => {
    if (!stripe || !env.STRIPE_WEBHOOK_SECRET?.startsWith("whsec_"))
      return res.sendStatus(404);
    let event;
    try {
      event = stripe.webhooks.constructEvent(
        req.body,
        req.headers["stripe-signature"],
        env.STRIPE_WEBHOOK_SECRET,
      );
    } catch {
      return res.sendStatus(400);
    }
    if (
      ["checkout.session.completed", "checkout.session.expired"].includes(
        event.type,
      )
    )
      await updatePayment(event.data.object);
    res.sendStatus(200);
  }),
);
app.use(express.json({ limit: "20kb" }));
app.get("/api/health", (_, res) =>
  res.json({
    status: "ok",
    service: "Travio API",
    stripe: !!stripe,
    connected: mongoose.connection.readyState === 1,
  }),
);
function profile({ _id, name, email, role, wishlist }) {
  return { id: _id, name, email, role, wishlist };
}
app.post(
  ["/api/auth/register", "/api/auth/login"],
  run(async (req, res) => {
    const email = emailOf(req.body.email),
      password = req.body.password;
    check(
      typeof password === "string" &&
        password.length >= 8 &&
        Buffer.byteLength(password) <= 72,
      "Password must be 8–72 bytes and at least 8 characters",
    );
    let user;
    if (req.path.endsWith("register")) {
      check(
        /[A-Z]/.test(password) &&
          /[a-z]/.test(password) &&
          /[0-9]/.test(password) &&
          /[^a-zA-Z0-9\s]/.test(password),
        "Include uppercase, lowercase, a number and a symbol.",
      );
      user = await User.create({
        email,
        name: clean(req.body.name),
        password: await bcrypt.hash(password, 12),
      });
    } else {
      user = await User.findOne({ email });
      check(
        user && (await bcrypt.compare(password, user.password)),
        "Incorrect email or password",
        401,
      );
    }
    res.json({
      user: profile(user),
      token: jwt.sign({ id: user.id, role: user.role }, env.JWT_SECRET, {
        expiresIn: "7d",
      }),
    });
  }),
);
const auth = run(async (req, res, next) => {
  let claims;
  try {
    claims = jwt.verify(
      req.get("authorization")?.match(/^Bearer (.+)$/)?.[1],
      env.JWT_SECRET,
    );
  } catch {
    return res.status(401).json({ message: "Sign in again" });
  }
  req.user = await User.findById(claims.id);
  check(req.user, "Sign in again", 401);
  req.admin = claims.role === "admin" && req.user.role === "admin";
  next();
});
const admin = (req, res, next) =>
  req.admin
    ? next()
    : res.status(403).json({ message: "Admin access required" });
app.get("/api/me", auth, (req, res) => res.json(profile(req.user)));
app.put(
  "/api/wishlist",
  auth,
  run(async (req, res) => {
    const { id, saved } = req.body;
    check(
      [1, 2, 3, 4].includes(id) && typeof saved === "boolean",
      "Invalid destination",
    );
    const user = await User.findByIdAndUpdate(
      req.user.id,
      { [saved ? "$addToSet" : "$pull"]: { wishlist: id } },
      { new: true },
    );
    res.json(user.wishlist);
  }),
);
app.post(
  ["/api/messages", "/api/contact"],
  run(async (req, res) => {
    const legacy = req.path === "/api/contact";
    const Inbox = legacy ? ContactMessage : Message;
    const m = await Inbox.create({
      email: emailOf(req.body.email),
      name: clean(req.body.name),
      message: clean(req.body.message, 3000),
      delivered: false,
    });
    if (mail)
      try {
        await mail.sendMail({
          from: env.SMTP_FROM,
          to: env.SUPPORT_TO,
          replyTo: m.email,
          subject: "Travio support request",
          text: [m.name, m.email, m.message].join("\n"),
        });
        m.delivered = true;
        await m.save();
      } catch {
        console.warn("Support email failed", m.id);
      }
    if (legacy)
      return res.status(201).json({
        message: "Your support message was received.",
        contactMessage: m,
        delivered: m.delivered,
      });
    res.status(201).json({ delivered: m.delivered });
  }),
);
app.get(
  "/api/messages",
  auth,
  admin,
  run(async (_, res) => {
    const inboxes = await Promise.all(
      [Message, ContactMessage].map((collection) =>
        collection.find().sort({ createdAt: -1 }).limit(100).lean(),
      ),
    );
    res.json(
      inboxes
        .flat()
        .sort((a, b) => b.createdAt - a.createdAt)
        .slice(0, 100),
    );
  }),
);
app.patch(
  "/api/messages/:id",
  auth,
  admin,
  run(async (req, res) => {
    const { id } = req.params;
    check(mongoose.isObjectIdOrHexString(id), "Invalid message ID");
    const { status } = req.body;
    check(["new", "resolved"].includes(status), "Invalid message status");
    for (const inbox of [Message, ContactMessage]) {
      const row = await inbox.findByIdAndUpdate(
        id,
        { $set: { status } },
        { new: true },
      );
      if (row) return res.json(row);
    }
    check(false, "Message not found", 404);
  }),
);
app.get(
  "/api/admin",
  auth,
  admin,
  run(async (_, res) =>
    res.json({
      analytics: (
        await Booking.aggregate([
          {
            $group: {
              _id: null,
              revenue: {
                $sum: {
                  $cond: [{ $eq: ["$paymentStatus", "paid"] }, "$total", 0],
                },
              },
              paid: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "paid"] }, 1, 0] },
              },
              pending: {
                $sum: { $cond: [{ $eq: ["$paymentStatus", "pending"] }, 1, 0] },
              },
            },
          },
        ])
      )[0] || { revenue: 0, paid: 0, pending: 0 },
      users: await User.countDocuments(),
      count: await Booking.countDocuments(),
      bookings: await Booking.find().sort({ _id: -1 }).limit(20),
    }),
  ),
);
const catalog = {
  tour: [
    ["Cox’s Bazar Coastal Escape", 12400],
    ["Sajek Cloud Retreat", 8900],
    ["Santorini Blue Hour", 87900],
  ],
  hotel: [
    ["Sea Pearl Beach Resort", 6200],
    ["Megh Machang Retreat", 4800],
    ["Aegean Pearl Suites", 21300],
  ],
};
const day = 86400000;
async function quote({ kind, itemId, date, guests, rooms, roomType, nights }) {
  const hotel = kind === "hotel";
  check(
    (hotel || kind === "tour") && [1, 2, 3].includes(itemId),
    "Unknown listing",
  );
  const [title, price] = catalog[kind][itemId - 1];
  const start = Date.parse(date);
  check(
    typeof date === "string" &&
      Number.isFinite(start) &&
      new Date(start).toISOString().slice(0, 10) === date &&
      date >= new Date(Date.now() + 6 * 3600000).toISOString().slice(0, 10),
    "Choose a valid upcoming date",
  );
  const valid = (v, max) => Number.isInteger(v) && v >= 1 && v <= max;
  check(valid(guests, 12), "Select 1–12 guests");
  if (hotel)
    check(
      valid(rooms, 6) &&
        valid(nights, 30) &&
        ["Standard", "Deluxe"].includes(roomType) &&
        guests <= 2 * rooms &&
        guests >= rooms,
      "Select 1–6 rooms, 1–2 guests per room and 1–30 nights",
    );
  else {
    rooms = 0;
    roomType = "";
    nights = 0;
  }
  const total = hotel
    ? (price + (roomType === "Deluxe" ? 1500 : 0)) * rooms * nights
    : price * guests;
  const needed = hotel ? rooms : guests;
  const slots = [];
  let available = Infinity;
  // A unique multikey index reserves all nightly room units or departure seats in one insert.
  for (let i = 0; i < (nights || 1); i++) {
    const prefix = [
      kind,
      itemId,
      roomType,
      new Date(start + i * day).toISOString().slice(0, 10),
    ].join(":");
    const units = Array.from(
      { length: hotel ? 6 : 20 },
      (_, j) => prefix + ":" + j,
    );
    const used = await Booking.distinct("slots", { slots: { $in: units } });
    const free = units.filter((s) => !used.includes(s));
    available = Math.min(available, free.length);
    slots.push(...free.slice(0, needed));
  }
  return {
    data: {
      kind,
      itemId,
      title,
      date,
      guests,
      rooms,
      roomType,
      nights,
      total,
      slots,
    },
    available,
    ok: available >= needed,
  };
}
app.post(
  "/api/availability",
  auth,
  run(async (req, res) => {
    const { data, available, ok } = await quote(req.body);
    res.json({ total: data.total, available, ok, stripe: !!stripe });
  }),
);
app.get(
  "/api/bookings",
  auth,
  run(async (req, res) => {
    const { date, status } = req.query;
    const filter = { userId: req.user.id };
    if (date !== undefined) {
      check(
        typeof date === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(date) &&
          Number.isFinite(Date.parse(date)) &&
          new Date(date).toISOString().slice(0, 10) === date,
        "Invalid travel date",
      );
      filter.date = date;
    }
    if (status !== undefined) {
      check(
        ["paid", "pending", "unpaid", "expired", "cancelled"].includes(status),
        "Invalid status",
      );
      filter.paymentStatus = status;
    }
    res.json(
      await Booking.find(filter).select("-slots -session").sort({ _id: -1 }),
    );
  }),
);
app.post(
  "/api/bookings",
  auth,
  run(async (req, res) => {
    const { data, ok } = await quote(req.body);
    if (data.kind === "tour") {
      const duplicate = await Booking.exists({
        userId: req.user.id,
        kind: "tour",
        itemId: data.itemId,
        date: data.date,
        paymentStatus: { $in: ["pending", "unpaid", "paid"] },
      });
      check(!duplicate, "You already booked this tour for this date.", 409);
    }
    check(ok, "Insufficient availability", 409);
    check(
      stripe || env.ALLOW_UNPAID === "true",
      "Stripe is not configured",
      503,
    );
    check(
      !stripe || data.total < 1000000,
      "Reduce the booking total below BDT 1,000,000 for checkout",
    );
    const reference = "TRV-" + randomUUID().toUpperCase();
    const b = await Booking.create({
      ...data,
      userId: req.user.id,
      reference,
      paymentStatus: stripe ? "pending" : "unpaid",
    });
    if (!stripe) return res.status(201).json({ reference });
    try {
      const session = await stripe.checkout.sessions.create({
        mode: "payment",
        client_reference_id: reference,
        customer_email: req.user.email,
        line_items: [
          {
            quantity: 1,
            price_data: {
              currency: "bdt",
              unit_amount: data.total * 100,
              product_data: { name: data.title },
            },
          },
        ],
        success_url: origin + "/bookings?session={CHECKOUT_SESSION_ID}",
        cancel_url: origin + "/bookings",
        expires_at: Math.floor(Date.now() / 1000) + 1900,
      });
      b.session = session.id;
      await b.save();
      res.status(201).json({ url: session.url });
    } catch {
      await Booking.deleteOne({ _id: b.id });
      check(false, "Checkout unavailable. Please retry.", 502);
    }
  }),
);
app.post(
  "/api/bookings/verify",
  auth,
  run(async (req, res) => {
    const session = clean(req.body.session, 255);
    check(
      stripe && (await Booking.exists({ userId: req.user.id, session })),
      "Checkout not found",
      404,
    );
    await updatePayment(await stripe.checkout.sessions.retrieve(session));
    res.sendStatus(204);
  }),
);
app.delete(
  "/api/bookings/:reference",
  auth,
  run(async (req, res) => {
    const b = await Booking.findOne({
      reference: req.params.reference,
      userId: req.user.id,
    });
    check(
      b && ["unpaid", "pending"].includes(b.paymentStatus),
      "Cannot cancel this booking",
      409,
    );
    if (b.session) await stripe.checkout.sessions.expire(b.session);
    await Booking.updateOne(
      { _id: b.id, paymentStatus: b.paymentStatus },
      { paymentStatus: "cancelled", $unset: { slots: 1 } },
    );
    res.sendStatus(204);
  }),
);
const reviewSchema = new mongoose.Schema(
  {
    destination: Number,
    userId: mongoose.Schema.Types.ObjectId,
    author: String,
    rating: Number,
    comment: String,
  },
  { timestamps: true },
);
reviewSchema.index({ destination: 1, userId: 1 }, { unique: true });
const Review = mongoose.model("Review", reviewSchema);
let reviewReady = false;
Review.init()
  .then(() => {
    reviewReady = true;
  })
  .catch(() => console.error("Review index not ready"));
app.get(
  "/api/reviews/:id",
  run(async (req, res) => {
    const destination = Number(req.params.id);
    check([1, 2, 3, 4].includes(destination), "Invalid destination");
    res.json(
      await Review.find({ destination })
        .select("author rating comment")
        .sort({ updatedAt: -1 })
        .limit(30),
    );
  }),
);
app.put(
  "/api/reviews/:id",
  auth,
  run(async (req, res) => {
    const destination = Number(req.params.id),
      { rating, comment } = req.body;
    check(
      [1, 2, 3, 4].includes(destination) && [1, 2, 3, 4, 5].includes(rating),
      "Invalid destination or rating",
    );
    check(reviewReady, "Reviews are starting up. Please retry shortly.", 503);
    await Review.updateOne(
      { destination, userId: req.user.id },
      { author: req.user.name, rating, comment: clean(comment, 500) },
      { upsert: true },
    );
    res.sendStatus(204);
  }),
);

app.use((err, req, res, next) => {
  if (err.code === 11000)
    return res.status(409).json({
      message: err.keyPattern?.email
        ? "Email already registered"
        : "Availability changed. Check again.",
    });
  res.status(err.http || err.status || 500).json({
    message: err.http ? err.message : "Request failed. Please try again.",
  });
});
app.listen(env.PORT || 5000, env.HOST || "127.0.0.1", () =>
  console.log("Travio API ready"),
);
