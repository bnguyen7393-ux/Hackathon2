"use strict";

const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const fs = require("node:fs/promises");
const path = require("node:path");
const { test } = require("node:test");

const projectDirectory = path.join(__dirname, "..");

test("RSVP uses native Netlify form detection and a success page", async () => {
  const html = await fs.readFile(path.join(projectDirectory, "event.html"), "utf8");
  const script = await fs.readFile(path.join(projectDirectory, "rsvp.js"), "utf8");

  assert.match(html, /<form[^>]*name="rsvp"[^>]*method="POST"/);
  assert.match(html, /data-netlify="true"/);
  assert.match(html, /netlify-honeypot="bot-field"/);
  assert.match(html, /name="form-name" value="rsvp"/);
  assert.match(html, /action="\/success\.html"/);
  assert.doesNotMatch(script, /fetch\s*\(|preventDefault\s*\(/);
  assert.match(script, /downloadCalendarInvite/);
});

test("Netlify build publishes the RSVP page and success page without local data", async () => {
  execFileSync(process.execPath, ["build.js"], { cwd: projectDirectory });

  const publishDirectory = path.join(projectDirectory, "dist");
  const files = await fs.readdir(publishDirectory);
  const publishedForm = await fs.readFile(path.join(publishDirectory, "event.html"), "utf8");

  assert.ok(files.includes("success.html"));
  assert.match(publishedForm, /data-netlify="true"/);
  assert.ok(!files.includes("server.js"));
  assert.ok(!files.includes("data"));
  assert.ok(!files.includes("netlify"));
});
