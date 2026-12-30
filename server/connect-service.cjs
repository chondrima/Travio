const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const file = require("node:path").join(
  require("node:os").homedir(),
  ".travio-services.env",
);
function dialog(text, input = false) {
  const script =
    'display dialog "' +
    text +
    '" with title "Travio setup" ' +
    (input
      ? 'default answer "" with hidden answer'
      : 'buttons {"OK"} default button "OK"');
  const result = spawnSync(
    "/usr/bin/osascript",
    ["-e", input ? "text returned of (" + script + ")" : script],
    { encoding: "utf8" },
  );
  if (result.status !== 0) process.exit(1);
  return result.stdout.replace(/\n$/, "").trim();
}
function save(fields) {
  let text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  for (const [key, value] of Object.entries(fields)) {
    const pattern = new RegExp("^" + key + "=.*$", "m");
    const line = key + '="' + value + '"';
    text = pattern.test(text)
      ? text.replace(pattern, () => line)
      : text + "\n" + line + "\n";
  }
  const temp = file + "." + process.pid;
  fs.writeFileSync(temp, text, { mode: 0o600, flag: "wx" });
  fs.renameSync(temp, file);
}
async function main() {
  let fields;
  if (process.argv[2] === "gmail") {
    const user = dialog(
      "Enter your Gmail address for sending and receiving Travio support messages.",
      true,
    );
    if (!/^[a-zA-Z0-9._+-]+@gmail\.com$/i.test(user))
      return dialog("Enter a valid Gmail address. Nothing saved.");
    const pass = dialog(
      "Paste the 16-character Google App Password for Travio, not your Google account password.",
      true,
    ).replace(/\s/g, "");
    if (!/^[a-zA-Z0-9]{16}$/.test(pass))
      return dialog(
        "Expected a 16-character Google App Password. Nothing saved.",
      );
    const host = "smtp.gmail.com";
    const transport = require("nodemailer").createTransport({
      host,
      port: 465,
      secure: true,
      auth: { user, pass },
      connectionTimeout: 12000,
      socketTimeout: 20000,
    });
    await transport.verify();
    fields = {
      SMTP_HOST: host,
      SMTP_PORT: 465,
      SMTP_USER: user,
      SMTP_PASS: pass,
      SMTP_FROM: user,
      SUPPORT_TO: user,
    };
  } else if (process.argv[2] === "stripe") {
    const key = dialog(
      "Paste your Stripe sandbox secret key starting with rk_test_ or sk_test_. Live keys are rejected.",
      true,
    );
    if (!/^[rs]k_test_[a-zA-Z0-9]+$/.test(key))
      return dialog("Use the Stripe sandbox secret key. Nothing saved.");
    const Stripe = require("stripe");
    const api = new Stripe(key, { timeout: 12000, maxNetworkRetries: 0 });
    const sessions = await api.checkout.sessions.list({ limit: 1 });
    if (sessions.data.some((s) => s.livemode !== false)) throw Error();
    fields = { STRIPE_SECRET_KEY: key };
  } else throw Error();
  save(fields);
  console.log("Verified and saved:", process.argv[2]);
  dialog("Verified and saved. Restart Travio to apply.");
}
main().catch(() => {
  console.error("Setup failed.");
  dialog(
    "Could not verify or save. Check your connection and credentials. No changes applied.",
  );
  process.exitCode = 1;
});
