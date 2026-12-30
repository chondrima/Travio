const fs = require("node:fs");
const { spawnSync } = require("node:child_process");
const { MongoClient } = require("mongoose").mongo;
const file = require("node:path").join(
  require("node:os").homedir(),
  ".travio-services.env",
);
function dialog(text, ask = false) {
  const script =
    'display dialog "' +
    text +
    '" with title "Travio • Atlas" ' +
    (ask
      ? 'default answer "" with hidden answer'
      : 'buttons {"OK"} default button "OK"');
  const r = spawnSync(
    "/usr/bin/osascript",
    ["-e", ask ? "text returned of (" + script + ")" : script],
    { encoding: "utf8" },
  );
  if (r.status !== 0) {
    console.log("Dialog cancelled or unavailable. Setup stopped.");
    process.exit(1);
  }
  return r.stdout.replace(/\n$/, "");
}
function connection(input, password) {
  const m = input
    .trim()
    .match(
      /^mongodb\+srv:\/\/([\w.-]+):[^@\s]*@([a-z0-9-]+\.[a-z0-9]+\.mongodb\.net)\/(?:travio)?(?:\?[^\s]*)?$/i,
    );
  if (!m || !password) throw Error("input");
  return (
    "mongodb+srv://" +
    m[1] +
    ":" +
    encodeURIComponent(password) +
    "@" +
    m[2] +
    "/travio?authSource=admin&retryWrites=true&w=majority&appName=Travio"
  );
}
function settings(old, uri) {
  const line = 'MONGODB_URI="' + uri + '"';
  return /^MONGODB_URI=.*$/m.test(old)
    ? old.replace(/^MONGODB_URI=.*$/m, () => line)
    : old + "\n" + line + "\n";
}
async function main() {
  const input = dialog(
    "Paste the Atlas connection string with the password hidden.",
    true,
  );
  const uri = connection(
    input,
    dialog("Enter the database user password.", true),
  );
  const client = new MongoClient(uri, { serverSelectionTimeoutMS: 12000 });
  try {
    await client.connect();
    await client.db().command({ ping: 1 });
    await client.db().listCollections({}, { nameOnly: true }).toArray();
  } finally {
    await client.close();
  }
  const old = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
  const temp = file + "." + process.pid;
  fs.writeFileSync(temp, settings(old, uri), { flag: "wx", mode: 0o600 });
  fs.renameSync(temp, file);
  console.log("Atlas connected and saved.");
  dialog(
    "Atlas connected and saved. Restart Travio to use the cloud database.",
  );
}
if (require.main === module)
  main().catch((e) => {
    const message =
      e.code === 18 || /authentication failed|bad auth/i.test(e.message)
        ? "Database login failed. Check the database user password in Atlas Database Access."
        : e.code === 8000
          ? "Atlas returned error 8000. Check cluster status and Network Access."
          : e.code === 13
            ? "Database user needs access to travio."
            : e.message === "input"
              ? "Check the Atlas connection string and password."
              : e.name === "MongoServerSelectionError"
                ? "Network error. Check Atlas IP access and cluster status."
                : "Connection or save failed.";
    console.log(message, e.name, typeof e.code === "number" ? e.code : "");
    process.exitCode = 1;
    dialog(message + " Settings unchanged.");
  });
module.exports = { connection, settings };
