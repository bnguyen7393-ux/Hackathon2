"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");
const { after, before, test } = require("node:test");
const { createAppServer } = require("../server");

let server;
let baseUrl;
let dataFile;
let temporaryDirectory;
let emailRequest;

before(async () => {
  temporaryDirectory = await fs.mkdtemp(path.join(os.tmpdir(), "fowler-rsvp-test-"));
  dataFile = path.join(temporaryDirectory, "rsvps.jsonl");
  server = createAppServer({
    dataFile,
    resendApiKey: "test-key",
    emailFrom: "events@example.test",
    fetch: async (url, options) => {
      emailRequest = { url, options };
      return { ok: true, status: 200 };
    },
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve, reject) => {
    server.close((error) => error ? reject(error) : resolve());
  });
  await fs.rm(temporaryDirectory, { recursive: true, force: true });
});

test("saves a valid RSVP and emails an attached calendar invite", async () => {
  const response = await fetch(`${baseUrl}/api/rsvps`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event: "startup-stories",
      name: "Alex Student",
      email: "Alex@example.com",
    }),
  });
  const result = await response.json();
  const records = (await fs.readFile(dataFile, "utf8")).trim().split("\n").map(JSON.parse);
  const email = JSON.parse(emailRequest.options.body);
  const calendar = Buffer.from(email.attachments[0].content, "base64").toString("utf8");

  assert.equal(response.status, 201);
  assert.deepEqual(result, {
    registered: true,
    eventId: "startup-stories",
    confirmationEmailSent: true,
  });
  assert.equal(records.length, 1);
  assert.equal(records[0].email, "alex@example.com");
  assert.equal(emailRequest.url, "https://api.resend.com/emails");
  assert.equal(email.attachments[0].filename, "startup-stories.ics");
  assert.match(calendar, /DTSTART:20261204T013000Z/);
  assert.match(calendar, /SUMMARY:Startup Stories/);
});

test("rejects unknown events without saving an RSVP", async () => {
  const response = await fetch(`${baseUrl}/api/rsvps`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event: "not-an-event",
      name: "Alex Student",
      email: "alex@example.com",
    }),
  });
  const result = await response.json();
  const records = (await fs.readFile(dataFile, "utf8")).trim().split("\n");

  assert.equal(response.status, 400);
  assert.match(result.error, /valid event/);
  assert.equal(records.length, 1);
});

test("serves the event page and its external RSVP script", async () => {
  const response = await fetch(`${baseUrl}/event.html`);
  const page = await response.text();

  assert.equal(response.status, 200);
  assert.match(page, /<script src="rsvp\.js" defer><\/script>/);
});

test("saves RSVPs but reports when email is not configured", async () => {
  const unconfiguredServer = createAppServer({
    dataFile: path.join(temporaryDirectory, "without-email.jsonl"),
    resendApiKey: "",
    emailFrom: "",
    fetch: async () => {
      assert.fail("Email provider should not be called without configuration.");
    },
  });
  await new Promise((resolve) => unconfiguredServer.listen(0, "127.0.0.1", resolve));

  try {
    const response = await fetch(`http://127.0.0.1:${unconfiguredServer.address().port}/api/rsvps`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        event: "business-alumni-mixer",
        name: "Jordan Student",
        email: "jordan@example.com",
      }),
    });
    const result = await response.json();

    assert.equal(response.status, 201);
    assert.equal(result.registered, true);
    assert.equal(result.confirmationEmailSent, false);
  } finally {
    await new Promise((resolve, reject) => {
      unconfiguredServer.close((error) => error ? reject(error) : resolve());
    });
  }
});
