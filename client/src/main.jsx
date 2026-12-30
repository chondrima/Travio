import React, { useState } from "react";
import { createRoot } from "react-dom/client";
import {
  BrowserRouter,
  Link,
  NavLink,
  Route,
  Routes,
  useNavigate,
} from "react-router-dom";
import "./styles.css";

const destinations = [
  {
    id: 1,
    name: "Cox’s Bazar",
    country: "Bangladesh",
    category: "Beach",
    rating: 4.9,
    image:
      "https://images.unsplash.com/photo-1518509562904-e7ef99cdcc86?auto=format&fit=crop&w=1200&q=85",
    blurb: "Endless shoreline, soft sunsets and coastal calm.",
  },
  {
    id: 2,
    name: "Sajek Valley",
    country: "Bangladesh",
    category: "Mountain",
    rating: 4.8,
    image:
      "https://images.unsplash.com/photo-1464822759023-fed622ff2c3b?auto=format&fit=crop&w=1200&q=85",
    blurb: "Wake above a rolling sea of clouds.",
  },
  {
    id: 3,
    name: "Santorini",
    country: "Greece",
    category: "Island",
    rating: 4.9,
    image:
      "https://images.unsplash.com/photo-1533105079780-92b9be482077?auto=format&fit=crop&w=1200&q=85",
    blurb: "Whitewashed villages over the Aegean.",
  },
  {
    id: 4,
    name: "Bali",
    country: "Indonesia",
    category: "Culture",
    rating: 4.7,
    image:
      "https://images.unsplash.com/photo-1537996194471-e657df975ab4?auto=format&fit=crop&w=1200&q=85",
    blurb: "Temples, rice terraces, and ocean days.",
  },
];
const packages = [
  {
    id: 1,
    title: "Cox’s Bazar Coastal Escape",
    place: "Cox’s Bazar",
    duration: "3 days · 2 nights",
    price: 12400,
    rating: 4.9,
    image: destinations[0].image,
    tag: "Best seller",
    itinerary: [
      "Airport pickup and beach sunset",
      "Himchari waterfall & Inani beach",
      "Breakfast and return transfer",
    ],
  },
  {
    id: 2,
    title: "Sajek Cloud Retreat",
    place: "Sajek Valley",
    duration: "2 days · 1 night",
    price: 8900,
    rating: 4.8,
    image: destinations[1].image,
    tag: "Weekend",
    itinerary: [
      "Khagrachari pickup",
      "Ruilui Para and sunset viewpoint",
      "Morning clouds and return",
    ],
  },
  {
    id: 3,
    title: "Santorini Blue Hour",
    place: "Santorini",
    duration: "5 days · 4 nights",
    price: 87900,
    rating: 4.9,
    image: destinations[2].image,
    tag: "International",
    itinerary: [
      "Welcome at Fira",
      "Oia village and caldera cruise",
      "Wine tasting & free day",
      "Beach day",
      "Airport transfer",
    ],
  },
];
const hotels = [
  {
    id: 1,
    name: "Sea Pearl Beach Resort",
    place: "Cox’s Bazar",
    price: 6200,
    rating: 4.7,
    image:
      "https://images.unsplash.com/photo-1566073771259-6a8506099945?auto=format&fit=crop&w=1200&q=85",
  },
  {
    id: 2,
    name: "Megh Machang Retreat",
    place: "Sajek Valley",
    price: 4800,
    rating: 4.6,
    image:
      "https://images.unsplash.com/photo-1548013146-72479768bada?auto=format&fit=crop&w=1200&q=85",
  },
  {
    id: 3,
    name: "Aegean Pearl Suites",
    place: "Santorini",
    price: 21300,
    rating: 4.9,
    image:
      "https://images.unsplash.com/photo-1564501049412-61c2a3083791?auto=format&fit=crop&w=1200&q=85",
  },
];
const money = (v) =>
  new Intl.NumberFormat("en-BD", {
    style: "currency",
    currency: "BDT",
    maximumFractionDigits: 0,
  }).format(v);

import axios from "axios";
import { useEffect } from "react";
import { useLocation, Navigate } from "react-router-dom";
const api = axios.create({
  baseURL:
    (import.meta.env.VITE_API_URL || "")
      .replace(/\/$/, "")
      .replace(/\/api$/, "") + "/api",
  timeout: 25000,
});
api.interceptors.request.use((config) => {
  const token = localStorage.getItem("travio.token");
  if (token) config.headers.Authorization = "Bearer " + token;
  return config;
});
const errorText = (e) =>
  e.response?.data?.message || "Cannot reach Travio. Check the API connection.";
function App() {
  const [user, setUser] = useState(null),
    [ready, setReady] = useState(false),
    [booking, setBooking] = useState(null),
    [query, setQuery] = useState(""),
    [notice, setNotice] = useState("");
  const navigate = useNavigate(),
    location = useLocation();
  const wishlist = user?.wishlist || [];
  function logout() {
    localStorage.removeItem("travio.token");
    setUser(null);
    setBooking(null);
    navigate("/login");
  }
  useEffect(() => {
    const id = api.interceptors.response.use(
      (r) => r,
      (e) => {
        if (e.response?.status === 401 && localStorage.getItem("travio.token"))
          logout();
        return Promise.reject(e);
      },
    );
    if (localStorage.getItem("travio.token"))
      api
        .get("/me")
        .then((r) => setUser(r.data))
        .catch((e) => setNotice(errorText(e)))
        .finally(() => setReady(true));
    else setReady(true);
    return () => api.interceptors.response.eject(id);
  }, []);
  function login() {
    navigate("/login", {
      state: { from: location.pathname + location.search },
    });
  }
  async function toggleWish(id) {
    if (!user) return login();
    try {
      const r = await api.put("/wishlist", {
        id,
        saved: !wishlist.includes(id),
      });
      setUser((u) => u && { ...u, wishlist: r.data });
    } catch (e) {
      setNotice(errorText(e));
    }
  }
  const start = (b) => (user ? setBooking(b) : login());
  const shared = { wishlist, toggleWish, query, setQuery, setBooking: start };
  if (!ready) return <p role="status">Loading your trips…</p>;
  return (
    <>
      <header>
        <Link className="brand" to="/">
          <span>✦</span> travio
        </Link>
        <nav>
          <NavLink to="/destinations">Explore</NavLink>
          <NavLink to="/packages">Tours</NavLink>
          <NavLink to="/hotels">Hotels</NavLink>
          <NavLink to="/bookings">My trips</NavLink>
          {user?.role === "admin" && <NavLink to="/admin">Admin</NavLink>}
        </nav>
        <div className="head-actions">
          <label className="search">
            ⌕{" "}
            <input
              value={query}
              onFocus={() => navigate("/destinations")}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Where to?"
            />
          </label>
          <Link className="heart" aria-label="Wishlist" to="/wishlist">
            ♡<i>{wishlist.length}</i>
          </Link>
          {user ? (
            <button title={user.email} onClick={logout}>
              Sign out
            </button>
          ) : (
            <Link to="/login">Sign in</Link>
          )}
        </div>
      </header>
      {notice && (
        <button role="alert" onClick={() => setNotice("")}>
          {notice} ×
        </button>
      )}
      <main>
        <Routes>
          <Route path="/" element={<Home {...shared} />} />
          <Route path="/destinations" element={<Explore {...shared} />} />
          <Route path="/packages" element={<Packages setBooking={start} />} />
          <Route path="/hotels" element={<Hotels setBooking={start} />} />
          <Route path="/login" element={<Login setUser={setUser} />} />
          <Route
            path="/bookings"
            element={
              user ? (
                <Trips />
              ) : (
                <Navigate
                  to="/login"
                  state={{ from: location.pathname + location.search }}
                  replace
                />
              )
            }
          />
          <Route
            path="/wishlist"
            element={
              user ? (
                <Explore {...shared} key="saved" onlySaved />
              ) : (
                <Navigate to="/login" state={{ from: "/wishlist" }} replace />
              )
            }
          />
          <Route
            path="/admin"
            element={
              user?.role === "admin" ? (
                <Admin />
              ) : user ? (
                <Empty text="Administrator access required." />
              ) : (
                <Navigate to="/login" state={{ from: "/admin" }} replace />
              )
            }
          />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <Footer />
      {booking && (
        <Checkout {...booking} user={user} close={() => setBooking(null)} />
      )}
    </>
  );
}
function Login({ setUser }) {
  const [visible, setVisible] = useState(false);
  const [register, setRegister] = useState(false),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const navigate = useNavigate(),
    location = useLocation();
  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const { data } = await api.post(
        "/auth/" + (register ? "register" : "login"),
        Object.fromEntries(new FormData(e.currentTarget)),
      );
      localStorage.setItem("travio.token", data.token);
      setUser(data.user);
      navigate(location.state?.from || "/packages", { replace: true });
    } catch (err) {
      setError(errorText(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="page">
      <form className="checkout account" onSubmit={submit}>
        <p className="eyebrow">TRAVIO ACCOUNT</p>
        <h2>{register ? "Create account" : "Welcome back"}</h2>
        {register && (
          <label>
            Name
            <input name="name" required maxLength={100} />
          </label>
        )}
        <label>
          Email
          <input name="email" type="email" required />
        </label>
        <div className="password-field">
          <label htmlFor="account-password">Password</label>
          <div className="password-control">
            <input id="account-password" name="password" type={visible ? "text" : "password"}
              autoComplete={register ? "new-password" : "current-password"} minLength={8} required />
            <button type="button" aria-label={visible ? "Hide password" : "Show password"}
              onClick={() => setVisible(!visible)}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none"
                stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M2 12Q12 -3 22 12Q12 27 2 12Z" />
                <circle cx="12" cy="12" r="3" />
                {visible && <path d="M3 3L21 21" />}
              </svg>
            </button>
          </div>
          {register && (
            <small>
              Use at least 8 characters with uppercase, lowercase, a digit and a
              symbol.
            </small>
          )}
        </div>
        <p role="alert">{error}</p>
        <button className="primary fullbutton" disabled={busy}>
          {register ? "Register" : "Sign in"}
        </button>
        <button
          type="button"
          onClick={() => {
            setVisible(false);
            setRegister(!register);
            setError("");
          }}
        >
          {register ? "Already registered? Sign in" : "Create an account"}
        </button>
      </form>
    </section>
  );
}
function Explore({ query, setQuery, wishlist, toggleWish, onlySaved }) {
  const [category, filter] = useState(""),
    [local, setLocal] = useState("");
  const q = onlySaved ? local : query;
  const norm = (s) => s.toLowerCase().replace(/[’']/g, "").trim();
  const items = destinations.filter(
    (d) =>
      (!onlySaved || wishlist.includes(d.id)) &&
      (!category || category === d.category) &&
      norm([d.name, d.country, d.category].join(" ")).includes(norm(q)),
  );
  return (
    <PageIntro
      eyebrow={onlySaved ? "YOUR COLLECTION" : "EXPLORE DESTINATIONS"}
      title={onlySaved ? "Saved places" : "A world of possibilities"}
      text="Search by country, city or category."
    >
      <div className="filterbar">
        <input
          placeholder="Search destinations"
          value={q}
          onChange={(e) => (onlySaved ? setLocal : setQuery)(e.target.value)}
        />
        <select
          aria-label="Category"
          value={category}
          onChange={(e) => filter(e.target.value)}
        >
          <option value="">All categories</option>
          {destinations.map((d) => (
            <option key={d.id}>{d.category}</option>
          ))}
        </select>
      </div>
      <div className="destination-grid full">
        {items.length ? (
          items.map((d) => (
            <DestinationCard
              key={d.id}
              d={d}
              saved={wishlist.includes(d.id)}
              toggleWish={toggleWish}
            />
          ))
        ) : (
          <p>
            {onlySaved && !wishlist.length
              ? "Save a destination using the heart."
              : "No matches. Try another search."}
          </p>
        )}
      </div>
    </PageIntro>
  );
}
function Checkout({ item, type, user, close }) {
  const hotel = !!item.name,
    navigate = useNavigate();
  const [form, set] = useState({
    itemId: item.id,
    kind: hotel ? "hotel" : "tour",
    date: "",
    guests: 1,
    rooms: 1,
    nights: 1,
    roomType: "Standard",
  });
  const [quote, show] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  function bind(key) {
    return {
      value: form[key],
      required: true,
      onChange: (e) => {
        show(null);
        fail("");
        set({
          ...form,
          [key]:
            e.target.type === "number"
              ? e.target.valueAsNumber
              : e.target.value,
        });
      },
    };
  }
  async function submit(e) {
    e.preventDefault();
    wait(true);
    fail("");
    try {
      if (!quote) {
        show((await api.post("/availability", form)).data);
        return;
      }
      const { data } = await api.post("/bookings", form);
      if (data.url) window.location.assign(data.url);
      else {
        close();
        navigate("/bookings");
      }
    } catch (err) {
      fail(errorText(err));
      show(null);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="modal-backdrop">
      <form
        role="dialog"
        aria-label="Checkout"
        className="checkout"
        onSubmit={submit}
      >
        <button type="button" className="close" onClick={close} disabled={busy}>
          ×
        </button>
        <p className="eyebrow">{type}</p>
        <h2>{item.title || item.name}</h2>
        <small>
          {user.name} · {user.email}
        </small>
        <fieldset disabled={busy}>
          <label>
            {hotel ? "Check-in" : "Departure"}
            <input
              type="date"
              min={new Date(Date.now() + 21600000).toISOString().slice(0, 10)}
              {...bind("date")}
            />
          </label>
          <label>
            Guests
            <input type="number" min="1" max="12" {...bind("guests")} />
          </label>
          {hotel && (
            <>
              <label>
                Room type
                <select {...bind("roomType")}>
                  <option>Standard</option>
                  <option value="Deluxe">Deluxe (+BDT 1,500 per night)</option>
                </select>
              </label>
              <label>
                Rooms (1–2 guests each)
                <input type="number" min="1" max="6" {...bind("rooms")} />
              </label>
              <label>
                Nights
                <input type="number" min="1" max="30" {...bind("nights")} />
              </label>
            </>
          )}
        </fieldset>
        {quote && (
          <p>
            {quote.available} {hotel ? "rooms" : "seats"} available ·{" "}
            {money(quote.total)} total
          </p>
        )}
        <p role="alert">{error}</p>
        <button
          disabled={busy || quote?.ok === false}
          className="primary fullbutton"
        >
          {busy
            ? "Checking…"
            : !quote
              ? "Check availability"
              : !quote.ok
                ? "Insufficient availability"
                : quote.stripe
                  ? "Continue to Stripe · test mode"
                  : "Reserve without payment"}
        </button>
      </form>
    </div>
  );
}
const tripOrders = {
  latest: (a, b) => b.date.localeCompare(a.date),
  oldest: (a, b) => a.date.localeCompare(b.date),
  cheapest: (a, b) => a.total - b.total,
  priciest: (a, b) => b.total - a.total,
};

function BookingSummary({ bookings, loading }) {
  const paid = bookings.filter((booking) => booking.paymentStatus === "paid");
  const spent = paid.reduce((sum, booking) => sum + booking.total, 0);

  return (
    <section
      className="stats booking-summary"
      aria-label="Booking summary"
      aria-live="polite"
      aria-busy={loading}
    >
      <div>
        <span>Total Bookings</span>
        <strong>{bookings.length}</strong>
      </div>
      <div>
        <span>Paid Bookings</span>
        <strong>{paid.length}</strong>
      </div>
      <div>
        <span>Total Spent</span>
        <strong>{money(spent)}</strong>
      </div>
    </section>
  );
}

function Trips() {
  const [order, setOrder] = useState("latest");
  const [filters, setFilters] = useState({}),
    [loading, setLoading] = useState(false);
  const [rows, set] = useState(null),
    [error, fail] = useState("");
  async function load(params = filters) {
    setLoading(true);
    fail("");
    try {
      const session = new URLSearchParams(window.location.search).get(
        "session",
      );
      if (session) {
        await api.post("/bookings/verify", { session });
        history.replaceState(history.state, "", "/bookings");
      }
      set((await api.get("/bookings", { params })).data);
    } catch (e) {
      fail(errorText(e));
    } finally {
      setLoading(false);
    }
  }
  useEffect(() => {
    load();
  }, []);
  async function cancel(id) {
    try {
      await api.delete("/bookings/" + id);
      await load();
    } catch (e) {
      fail(errorText(e));
    }
  }
  return (
    <PageIntro
      eyebrow="MY TRIPS"
      title="Your journeys, together."
      text="Booking details and payment status"
    >
      {rows && <BookingSummary bookings={rows} loading={loading} />}
      <p role="alert">{error}</p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const next = Object.fromEntries(
            [...new FormData(e.currentTarget)].filter(([, v]) => v),
          );
          setFilters(next);
          load(next);
        }}
        onReset={() => {
          setOrder("latest");
          setFilters({});
          load({});
        }}
      >
        <fieldset
          disabled={loading}
          style={{
            display: "flex",
            gap: 12,
            alignItems: "center",
            flexWrap: "wrap",
            padding: 16,
            border: "1px solid var(--line)",
          }}
        >
          <label>
            Travel date <input type="date" name="date" />
          </label>
          <label>
            Status{" "}
            <select name="status">
              <option value="">All</option>
              {["paid", "pending", "unpaid", "expired", "cancelled"].map(
                (s) => (
                  <option key={s}>{s}</option>
                ),
              )}
            </select>
          </label>
          <label>
            Sort by{" "}
            <select value={order} onChange={(e) => setOrder(e.target.value)}>
              <option value="latest">Travel date: Latest first</option>
              <option value="oldest">Travel date: Oldest first</option>
              <option value="cheapest">Price: Low to high</option>
              <option value="priciest">Price: High to low</option>
            </select>
          </label>
          <button className="primary">Filter</button>
          <button type="reset">Clear</button>
        </fieldset>
      </form>
      {!rows ? (
        !error && "Loading…"
      ) : !rows.length ? (
        <Empty
          text={
            Object.keys(filters).length
              ? "No matching trips."
              : "No bookings yet."
          }
        />
      ) : (
        [...rows].sort(tripOrders[order]).map((b) => (
          <article className="booking" key={b._id}>
            <div>
              <span>
                {b.date} · {b.guests} guests{" "}
                {b.rooms > 0 &&
                  " · " +
                    b.rooms +
                    " " +
                    b.roomType +
                    " · " +
                    b.nights +
                    " nights"}
              </span>
              <h3>{b.title}</h3>
              <p>{b.reference}</p>
              <b>
                {money(b.total)} · {b.paymentStatus}
              </b>
            </div>
            {["unpaid", "pending"].includes(b.paymentStatus) && (
              <button onClick={() => cancel(b.reference)}>
                Cancel reservation
              </button>
            )}
          </article>
        ))
      )}
    </PageIntro>
  );
}
function Admin() {
  const [inbox, setInbox] = useState("All");
  const [busy, markBusy] = useState(false);
  async function changeStatus(m) {
    markBusy(true);
    fail("");
    try {
      const result = await api.patch("/messages/" + m._id, {
        status: m.status === "resolved" ? "new" : "resolved",
      });
      set((previous) => ({
        ...previous,
        messages: previous.messages.map((row) =>
          row._id === m._id ? result.data : row,
        ),
      }));
    } catch (e) {
      fail(errorText(e));
    } finally {
      markBusy(false);
    }
  }
  const [data, set] = useState(null),
    [error, fail] = useState("");
  const messages = data?.messages ?? [];
  const resolved = messages.filter((m) => m.status === "resolved");
  const groups = {
    All: messages,
    New: messages.filter((m) => m.status !== "resolved"),
    Resolved: resolved,
  };
  useEffect(() => {
    Promise.all([api.get("/admin"), api.get("/messages")])
      .then(([a, m]) => set({ ...a.data, messages: m.data }))
      .catch((e) => fail(errorText(e)));
  }, []);
  return (
    <PageIntro
      eyebrow="ADMIN DASHBOARD"
      title="Travio overview"
      text={
        error ||
        (!data ? "Loading…" : "Latest reservations and support requests")
      }
    >
      {data && (
        <>
          <div className="stats">
            {Object.entries({
              Accounts: data.users,
              Tours: packages.length,
              Hotels: hotels.length,
              Bookings: data.count,
              "Paid total (test)": money(data.analytics.revenue),
              "Paid bookings": data.analytics.paid,
              "Pending checkout": data.analytics.pending,
            }).map(([key, n]) => (
              <div key={key}>
                <span>{key}</span>
                <strong>{n}</strong>
              </div>
            ))}
          </div>
          <div className="admin-table">
            <h3>Recent bookings</h3>
            {data.bookings.map((b) => (
              <p key={b._id}>
                {b.title} · {b.date} · {b.reference} · {b.paymentStatus}
              </p>
            ))}
          </div>
          <div className="admin-table">
            <h3>Support inbox</h3>
            <div className="inbox-filters" role="group" aria-label="Message status">
              {Object.entries(groups).map(([status, items]) => (
                <button key={status} type="button" aria-pressed={inbox === status}
                  onClick={() => setInbox(status)}>
                  {status} ({items.length})
                </button>
              ))}
            </div>
            {!groups[inbox].length && (
              <p role="status">
                {inbox === "All" ? "No messages yet." : "No " + inbox.toLowerCase() + " messages."}
              </p>
            )}
            {groups[inbox].map((m) => (
              <p key={m._id}>
                {m.name} ({m.email}) · {m.message} ·{" "}
                {m.delivered ? "Email submitted" : "Stored only"} ·{" "}
                {m.status || "new"}
                <button disabled={busy} onClick={() => changeStatus(m)}>
                  {m.status === "resolved" ? "Reopen" : "Mark resolved"}
                </button>
              </p>
            ))}
          </div>
        </>
      )}
    </PageIntro>
  );
}
function Home({ query, wishlist, toggleWish, setBooking }) {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <p className="eyebrow">YOUR NEXT STORY STARTS HERE</p>
          <h1>
            Find the places
            <br />
            <em>that move you.</em>
          </h1>
          <p className="lead">
            Curated escapes, seamless bookings, and memories that stay with you
            long after you return.
          </p>
          <Link className="primary" to="/destinations">
            Explore destinations <span>→</span>
          </Link>
        </div>
        <div className="hero-card">
          <div className="hero-image" />
          <div className="float-card">
            <span>✦ Handpicked for you</span>
            <strong>Sajek Valley</strong>
            <small>Bangladesh · Mountain escape</small>
            <div>
              <b>4.8 ★</b>
              <Link to="/packages">View trip →</Link>
            </div>
          </div>
        </div>
        <div className="hero-wave" />
      </section>
      <section className="section">
        <div className="section-title">
          <div>
            <p className="eyebrow">DISCOVER THE WORLD</p>
            <h2>
              Places worth going <em>out of your way for.</em>
            </h2>
          </div>
          <Link to="/destinations">View all destinations →</Link>
        </div>
        <div className="destination-grid">
          {destinations
            .slice(0, 3)
            .filter(
              (d) =>
                !query ||
                `${d.name} ${d.country}`
                  .toLowerCase()
                  .includes(query.toLowerCase()),
            )
            .map((d) => (
              <DestinationCard
                d={d}
                saved={wishlist.includes(d.id)}
                toggleWish={toggleWish}
                key={d.id}
              />
            ))}
        </div>
      </section>
      <section className="accent-section">
        <div>
          <p className="eyebrow">TRAVEL MADE SIMPLE</p>
          <h2>
            One place.
            <br />
            <em>Every journey.</em>
          </h2>
        </div>
        <div className="benefits">
          <article>
            <span>◌</span>
            <h3>Curated stays</h3>
            <p>Thoughtful hotels and homestays for every kind of traveler.</p>
          </article>
          <article>
            <span>◈</span>
            <h3>Book with ease</h3>
            <p>Simple, secure booking from inspiration to itinerary.</p>
          </article>
          <article>
            <span>⌁</span>
            <h3>Here for you</h3>
            <p>Friendly support whenever the road gets complicated.</p>
          </article>
        </div>
      </section>
      <section className="section">
        <div className="section-title">
          <div>
            <p className="eyebrow">FIND YOUR ESCAPE</p>
            <h2>
              Trending <em>journeys.</em>
            </h2>
          </div>
          <Link to="/packages">See all tours →</Link>
        </div>
        <div className="package-grid">
          {packages.map((p) => (
            <PackageCard p={p} setBooking={setBooking} key={p.id} />
          ))}
        </div>
      </section>
      <ContactSupport />
    </>
  );
}
function PlaceDetails({ d }) {
  const [reviews, set] = useState([]),
    [error, fail] = useState("");
  const path = "/reviews/" + d.id;
  async function load() {
    try {
      set((await api.get(path)).data);
      fail("");
    } catch (e) {
      fail(errorText(e));
    }
  }
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    try {
      await api.put(path, {
        rating: Number(form.elements.rating.value),
        comment: form.elements.comment.value,
      });
      form.reset();
      await load();
    } catch (e) {
      fail(errorText(e));
    }
  }
  const q = encodeURIComponent(d.name + " " + d.country);
  return (
    <details
      className="place"
      onToggle={(e) => {
        if (e.currentTarget.open) load();
      }}
    >
      <summary>Map, weather & reviews</summary>
      <a
        href={"https://www.google.com/maps/search/?api=1&query=" + q}
        target="_blank"
        rel="noreferrer"
      >
        View map ↗
      </a>{" "}
      ·{" "}
      <a
        href={"https://www.google.com/search?q=weather+" + q}
        target="_blank"
        rel="noreferrer"
      >
        Weather ↗
      </a>
      <h4>Traveller reviews</h4>
      {reviews.map((r) => (
        <p key={r._id}>
          <b>
            {r.author} · {r.rating} ★
          </b>
          <br />
          {r.comment}
        </p>
      ))}
      {localStorage.getItem("travio.token") ? (
        <form onSubmit={submit}>
          <select name="rating" aria-label="Review rating">
            {[5, 4, 3, 2, 1].map((n) => (
              <option value={n} key={n}>
                {n} stars
              </option>
            ))}
          </select>
          <textarea
            name="comment"
            required
            maxLength={500}
            placeholder="Share your experience"
          />
          <button className="primary">Save my review</button>
        </form>
      ) : (
        <Link to="/login">Sign in to review</Link>
      )}
      <p role="alert">{error}</p>
    </details>
  );
}

function DestinationCard({ d, saved, toggleWish }) {
  return (
    <article className="destination-card">
      <img src={d.image} alt={d.name} />
      <button
        className={"save " + (saved ? "saved" : "")}
        aria-label={"Save " + d.name}
        aria-pressed={saved}
        onClick={() => toggleWish(d.id)}
      >
        {saved ? "♥" : "♡"}
      </button>
      <div>
        <span>
          {d.country} · {d.category}
        </span>
        <h3>{d.name}</h3>
        <p>{d.blurb}</p>
        <b>{d.rating} ★</b>
        <PlaceDetails d={d} />
      </div>
    </article>
  );
}
function Packages({ setBooking }) {
  return (
    <PageIntro
      eyebrow="TOUR PACKAGES"
      title="Go somewhere wonderful."
      text="Every package includes a considered itinerary, clear pricing, and a little room for surprise."
    >
      <div className="package-grid full">
        {packages.map((p) => (
          <PackageCard p={p} setBooking={setBooking} key={p.id} />
        ))}
      </div>
    </PageIntro>
  );
}
function PackageCard({ p, setBooking }) {
  return (
    <article className="package-card">
      <div className="package-image">
        <img src={p.image} alt="" />
        <span>{p.tag}</span>
      </div>
      <div className="package-body">
        <small>{p.place}</small>
        <h3>{p.title}</h3>
        <p>
          {p.duration} <b>· {p.rating} ★</b>
        </p>
        <div className="card-bottom">
          <strong>
            {money(p.price)} <small>/ person</small>
          </strong>
          <button onClick={() => setBooking({ item: p, type: "Tour package" })}>
            Book now →
          </button>
        </div>
      </div>
    </article>
  );
}
function Hotels({ setBooking }) {
  return (
    <PageIntro
      eyebrow="STAY A WHILE"
      title="Hotels that feel right."
      text="Reserve places to rest, recharge, and wake up somewhere new."
    >
      <div className="hotel-grid">
        {hotels.map((h) => (
          <article className="hotel-card" key={h.id}>
            <img src={h.image} alt="" />
            <div>
              <span>{h.place}</span>
              <h3>{h.name}</h3>
              <p>{h.rating} ★ · Select dates for availability</p>
              <div>
                <strong>
                  {money(h.price)} <small>/ night</small>
                </strong>
                <button
                  onClick={() =>
                    setBooking({ item: h, type: "Hotel reservation" })
                  }
                >
                  Reserve →
                </button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </PageIntro>
  );
}
function PageIntro({ eyebrow, title, text, children }) {
  return (
    <section className="page">
      <p className="eyebrow">{eyebrow}</p>
      <h1>{title}</h1>
      <p className="page-lead">{text}</p>
      {children}
    </section>
  );
}
function Empty({ text }) {
  return (
    <div className="empty">
      <span>✦</span>
      <p>{text}</p>
      <Link className="primary" to="/destinations">
        Explore destinations
      </Link>
    </div>
  );
}
function Footer() {
  return (
    <footer>
      <Link className="brand" to="/">
        <span>✦</span> travio
      </Link>
      <p>Travel with intention. See more, feel more, come back changed.</p>
      <div>
        <Link to="/packages">Tours</Link>
        <Link to="/hotels">Hotels</Link>
        <Link to="/admin">Admin</Link>
      </div>
      <small>© 2026 Travio. Made for curious travellers.</small>
    </footer>
  );
}
createRoot(document.getElementById("root")).render(
  <BrowserRouter>
    <App />
  </BrowserRouter>,
);
function ContactSupport() {
  const [status, set] = useState("");
  async function send(e) {
    e.preventDefault();
    const form = e.currentTarget;
    set("Saving…");
    try {
      const { data } = await api.post(
        "/messages",
        Object.fromEntries(new FormData(form)),
      );
      set(
        data.delivered
          ? "Saved and submitted by email."
          : "Saved in the support inbox. Email was not sent.",
      );
      form.reset();
    } catch (e) {
      set(errorText(e));
    }
  }
  return (
    <section className="contact-section">
      <div>
        <p className="eyebrow">CONTACT SUPPORT</p>
        <h2>
          Questions before
          <br />
          <em>you go?</em>
        </h2>
      </div>
      <form className="contact-form" onSubmit={send}>
        <input name="name" required placeholder="Your name" />
        <input required name="email" type="email" placeholder="Email address" />
        <textarea
          required
          name="message"
          placeholder="How can we help?"
          maxLength={3000}
          rows="4"
        />
        <button disabled={status === "Saving…"} className="primary">
          Send message →
        </button>
        <span role="status">{status}</span>
      </form>
    </section>
  );
}
