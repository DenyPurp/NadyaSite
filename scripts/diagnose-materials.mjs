#!/usr/bin/env node
/**
 * Local diagnostics for /materials 404 reports (Windows + macOS/Linux).
 *
 * Distinguishes:
 * - missing checkout / wrong commit
 * - AUTH_URL host vs browser host (localhost ↔ 127.0.0.1)
 * - real Next not-found UI vs Auth.js login redirect
 * - RSC payload that embeds the default notFound slot (normal, not a 404)
 * - stale .next / missing materials build artifacts
 *
 * Usage (dev server optional):
 *   node scripts/diagnose-materials.mjs
 *   node scripts/diagnose-materials.mjs --base http://127.0.0.1:3000
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(__dirname, "..");

const args = process.argv.slice(2);
const baseIdx = args.indexOf("--base");
const baseArg = baseIdx >= 0 ? args[baseIdx + 1] : null;

function loadEnvFile() {
  const envPath = path.join(root, ".env");
  const out = {};
  if (!existsSync(envPath)) return out;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq < 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    out[key] = val;
  }
  return out;
}

function git(cmd) {
  const r = spawnSync("git", cmd, { cwd: root, encoding: "utf8" });
  if (r.status !== 0) return null;
  return (r.stdout || "").trim();
}

function ok(msg) {
  console.log(`  OK   ${msg}`);
}
function warn(msg) {
  console.log(`  WARN ${msg}`);
}
function fail(msg) {
  console.log(`  FAIL ${msg}`);
}
function info(msg) {
  console.log(`  --   ${msg}`);
}

function section(title) {
  console.log(`\n== ${title}`);
}

const env = { ...loadEnvFile(), ...process.env };
const authUrl = env.AUTH_URL || env.NEXTAUTH_URL || "";
let authOrigin = null;
try {
  authOrigin = authUrl ? new URL(authUrl) : null;
} catch {
  authOrigin = null;
}

const pagePath = path.join(root, "src", "app", "materials", "page.tsx");
const aliasPath = path.join(root, "src", "app", "student", "materials", "page.tsx");
const proxyPath = path.join(root, "src", "proxy.ts");
const nextDir = path.join(root, ".next");
const materialsHtml = path.join(nextDir, "server", "app", "materials.html");
const materialsPageJs = path.join(
  nextDir,
  "server",
  "app",
  "materials",
  "page.js",
);
const aliasHtml = path.join(
  nextDir,
  "server",
  "app",
  "student",
  "materials.html",
);

let failures = 0;

section("Checkout");
const head = git(["rev-parse", "--short", "HEAD"]);
const branch = git(["rev-parse", "--abbrev-ref", "HEAD"]);
const mainTip = git(["rev-parse", "--short", "origin/main"]) || git(["rev-parse", "--short", "main"]);
info(`branch=${branch || "?"} HEAD=${head || "?"} origin/main=${mainTip || "?"}`);
if (head) ok(`git HEAD ${head}`);
else {
  fail("not a git checkout");
  failures++;
}

section("Source files");
if (existsSync(pagePath)) {
  const st = statSync(pagePath);
  const src = readFileSync(pagePath, "utf8");
  ok(`src/app/materials/page.tsx exists (${st.size} bytes)`);
  if (/export\s+default/.test(src)) {
    ok("default export present on /materials");
  } else {
    fail("no default export in materials page");
    failures++;
  }
} else {
  fail("src/app/materials/page.tsx MISSING — git pull / wrong folder");
  failures++;
}

if (existsSync(aliasPath)) {
  ok(`src/app/student/materials/page.tsx exists (alias)`);
} else {
  fail("alias src/app/student/materials/page.tsx MISSING");
  failures++;
}

const viewPath = path.join(root, "src", "components", "materials-page-view.tsx");
if (existsSync(viewPath)) {
  const viewSrc = readFileSync(viewPath, "utf8");
  if (/await\s+connection\s*\(/.test(viewSrc)) {
    ok("materials-page-view uses connection()");
  } else {
    warn("materials-page-view missing connection()");
  }
} else {
  fail("src/components/materials-page-view.tsx MISSING");
  failures++;
}

if (existsSync(proxyPath)) {
  const proxySrc = readFileSync(proxyPath, "utf8");
  ok("src/proxy.ts exists");
  if (/canonicalizeRequest|LOCAL_HOSTS|foldKnownPathcase/.test(proxySrc)) {
    ok("proxy canonicalizes AUTH_URL host + path case");
  } else {
    warn("proxy lacks host/path canonicalization (pull latest)");
  }
} else {
  fail("src/proxy.ts missing");
  failures++;
}

section("AUTH_URL / hosts");
if (!authUrl) {
  warn("AUTH_URL unset — Auth.js will trust Host header (ok with trustHost)");
} else if (!authOrigin) {
  fail(`AUTH_URL is not a valid URL: ${authUrl}`);
  failures++;
} else {
  ok(`AUTH_URL=${authOrigin.origin}`);
  if (authOrigin.protocol === "https:") {
    warn("AUTH_URL uses https:// — local next dev is usually http://");
  }
  if (
    authOrigin.hostname === "localhost" ||
    authOrigin.hostname === "127.0.0.1"
  ) {
    info(
      `Open the app ONLY at ${authOrigin.origin} — do not mix localhost and 127.0.0.1`,
    );
  }
}

section(".next / Turbopack cache");
if (!existsSync(nextDir)) {
  warn(".next missing — run npm run dev (or build) after wipe");
} else {
  ok(".next present");
  if (existsSync(materialsHtml) || existsSync(materialsPageJs)) {
    ok("build/dev artifacts mention /materials");
  } else {
    warn(
      "no materials.html / materials/page.js under .next — stale cache or never compiled this route",
    );
    info("Fix: stop next, delete .next, npm run dev (see scripts/recover-materials.bat)");
  }
  if (existsSync(aliasHtml)) {
    ok("build/dev artifacts mention /student/materials alias");
  } else {
    warn("no student/materials.html under .next yet (ok until first compile)");
  }
}

async function probe(base) {
  const targets = [
    "/materials",
    "/student/materials",
    "/Materials",
    "/login",
  ];
  for (const pathname of targets) {
    const url = new URL(pathname, base);
    let res;
    try {
      res = await fetch(url, { redirect: "manual" });
    } catch (err) {
      const code = err?.cause?.code || err.message;
      if (code === "ECONNREFUSED") {
        warn(`${url} — server not running (${code}); start npm run dev and rerun`);
      } else {
        fail(`${url} — fetch failed (${code})`);
        failures++;
      }
      continue;
    }
    const status = res.status;
    const location = res.headers.get("location") || "";
    const ct = res.headers.get("content-type") || "";
    let body = "";
    try {
      body = await res.text();
    } catch {
      body = "";
    }

    const visible404 =
      /class="next-error-h1"/.test(body) ||
      /<h2[^>]*>This page could not be found\./.test(body);
    const materialsUi =
      /data-nadya-route="materials"/.test(body) ||
      /class="[^"]*materials-page/.test(body) ||
      />Материалы</.test(body);
    const loginUi = /login-lead|Войдите/.test(body);
    // RSC payloads embed the layout notFound slot on every page — ignore alone.
    const rscNotFoundSlot =
      !visible404 &&
      body.includes("404: This page could not be found.") &&
      body.includes('"notFound"');

    const bits = [`HTTP ${status}`];
    if (location) bits.push(`Location=${location}`);
    if (visible404) bits.push("VISIBLE_NEXT_404");
    if (materialsUi) bits.push("MATERIALS_UI");
    if (loginUi) bits.push("LOGIN_UI");
    if (rscNotFoundSlot) bits.push("rsc-notFound-slot(normal)");
    if (ct.includes("text/html")) bits.push("html");

    const line = `${url} → ${bits.join(" | ")}`;
    const selfRedirect =
      (status === 307 || status === 302 || status === 303) &&
      (() => {
        try {
          const dest = new URL(location, url).pathname.replace(/\/$/, "") || "/";
          const src = pathname.replace(/\/$/, "") || "/";
          return dest === src;
        } catch {
          return false;
        }
      })();

    if (pathname === "/materials" || pathname === "/student/materials") {
      if (selfRedirect) {
        fail(
          `${line} — REDIRECT_LOOP (same path). Remove case redirects in next.config; use proxy fold.`,
        );
        failures++;
      } else if (visible404) {
        fail(line);
        failures++;
      } else if (status === 307 || status === 302 || status === 303) {
        if (/\/login/.test(location)) {
          ok(`${line} (auth gate — expected when logged out)`);
        } else {
          warn(line);
        }
      } else if (materialsUi || status === 200) {
        ok(line);
      } else {
        warn(line);
      }
    } else if (pathname === "/Materials") {
      if (selfRedirect) {
        fail(`${line} — REDIRECT_LOOP on case variant`);
        failures++;
      } else if (
        status >= 300 &&
        status < 400 &&
        /\/materials/i.test(location)
      ) {
        ok(`${line} (case fold redirect via proxy)`);
      } else if (visible404) {
        warn(
          `${line} — typed /Materials 404s; use /materials (proxy should fold)`,
        );
      } else {
        info(line);
      }
    } else {
      info(line);
    }
  }
}

section("HTTP probes");
const bases = [];
if (baseArg) {
  bases.push(baseArg);
} else if (authOrigin) {
  bases.push(authOrigin.origin);
  if (authOrigin.hostname === "localhost") {
    bases.push(
      `${authOrigin.protocol}//127.0.0.1${authOrigin.port ? `:${authOrigin.port}` : ""}`,
    );
  } else if (authOrigin.hostname === "127.0.0.1") {
    bases.push(
      `${authOrigin.protocol}//localhost${authOrigin.port ? `:${authOrigin.port}` : ""}`,
    );
  }
} else {
  bases.push("http://localhost:3000", "http://127.0.0.1:3000");
}

for (const base of bases) {
  info(`probing ${base}`);
  await probe(base.endsWith("/") ? base : `${base}/`);
}

section("Summary");
if (failures === 0) {
  console.log(
    "No hard failures. If the browser still shows 404: stop Node, wipe .next, open ONLY the AUTH_URL host, hard-refresh.",
  );
  console.log("Windows: scripts\\recover-materials.bat");
} else {
  console.log(`${failures} failure(s). Fix FAIL lines, then rerun this script.`);
  console.log("Windows recovery: scripts\\recover-materials.bat");
  process.exitCode = 1;
}
