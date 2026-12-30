# Travio · CSE 300

## Local development

Open Travio in VS Code on this Mac and press Shift + Command + B. Alternatively run `bash start-travio.sh` in the project root. Keep the terminal running and open http://localhost:5173. Stop with Ctrl+C. Live Server cannot compile JSX or run Express. Avoid serving the repository as static files.

For a fresh checkout install Node 22+ and run `npm ci`, `npm run install:all`, then `npm run dev`. Use npm lockfiles. Windows users can run start-travio.cmd after setup. The first run downloads MongoDB. The launcher starts a loopback MongoDB with persistent WiredTiger data in ~/.travio, a generated JWT secret, Express on 5055 and Vite on 5173. Without Stripe, local reservations are explicitly unpaid and can be cancelled under My trips.

Register before saving places or reserving. For local admin access, register your account, stop Travio, run `bash start-travio.sh promote your@email.com` using your registered address, restart and sign in again. The admin page shows recent bookings and the support inbox. No public role selection.

## Hosted setup

Deploy server/ with npm ci and npm start. Configure MONGODB_URI (Atlas), a random JWT_SECRET of 32+ characters, HOST=0.0.0.0 and CLIENT_URL (exact frontend origin without trailing slash). Configure Atlas access for the API host. On Vercel use client/ with npm run build, output dist and VITE_API_URL set to the HTTPS API origin. Redeploy after changing build variables. To promote an existing account run node index.js promote your@email.com in the server environment.

Configure SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM and SUPPORT_TO in server environment variables. Messages remain in MongoDB if delivery fails. Configure STRIPE_SECRET_KEY (restricted rk_test_ or sk_test_ sandbox keys) and STRIPE_WEBHOOK_SECRET. Subscribe /api/stripe/webhook to checkout.session.completed and checkout.session.expired. The local launcher checks pending sessions directly with Stripe. Local optional settings can go in server/.env. Keep all secrets out of Git and VITE_ variables. Production checkout requires the test gateway by default. Pending bookings reserve capacity until expiration webhook or cancellation. Only a verified Stripe session can mark a booking paid.

Availability uses sample inventory, 20 seats per tour departure and 6 rooms per hotel per category per night, 2 guests per room. Deluxe costs an extra BDT 1,500 per room per night. All dates use Bangladesh time. Map and weather links open external searches. Traveller reviews are separate from the catalog ratings.

## Verification

With ports 5055 and 5173 free, Chrome and Playwright installed, run bash test.sh on macOS. This uses a temporary database. Build with npm run build --prefix client.

## Team collaboration

Chondrima Rahman and Anika Anzum Mim contributed to this upgrade. The original homepage form and support API are preserved in the history of PRs #1 and #2.

| Upgrade | Frontend review · Chondrima | Backend review · Anika |
| --- | --- | --- |
| Accounts and bookings | Axios, sign-in and My Trips | JWT, Mongoose and booking ownership |
| Support | Contact form feedback | POST /api/contact, POST /api/messages, admin inbox and SMTP |
| Admin | Protected dashboard and navigation | Role checks and database statistics |
| Persistence | Wishlist and session restoration | Atlas configuration and saved user data |
| Checkout | Date, guest and room inputs, payment return | Availability, price calculation and Stripe verification |

These are suggested review areas. Both contributors can test the complete flow. For follow-up work, branch from the current upgrade branch, stage only the relevant files, and open a pull request targeting the upgrade branch. Use your own GitHub identity. Add a co-author trailer for shared changes.

On macOS, the optional Connect commands store verified credentials in a private file outside the checkout. Each teammate should use their own authorized settings. The Atlas helper accepts a standard SRV connection string with the password hidden. Never commit credentials or share them in a PR.
