import assert from "node:assert/strict";
import { test } from "node:test";
import { config, createRsvpHandler } from "../netlify/functions/rsvps.mjs";

test("Netlify function stores an RSVP and emails a calendar invite", async () => {
  assert.deepEqual(config, { path: "/api/rsvps", method: ["POST"] });
  const savedRecords = [];
  let emailRequest;
  const handler = createRsvpHandler({
    getStoreImpl: (name) => {
      assert.equal(name, "rsvps");
      return {
        setJSON: async (key, value) => savedRecords.push({ key, value }),
      };
    },
    fetchImpl: async (url, options) => {
      emailRequest = { url, options };
      return { ok: true, status: 200 };
    },
    env: {
      RESEND_API_KEY: "test-key",
      EMAIL_FROM: "events@example.test",
    },
  });
  const response = await handler(new Request("https://example.test/api/rsvps", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event: "startup-stories",
      name: "Alex Student",
      email: "Alex@example.com",
    }),
  }));
  const result = await response.json();
  const email = JSON.parse(emailRequest.options.body);
  const calendar = Buffer.from(email.attachments[0].content, "base64").toString("utf8");

  assert.equal(response.status, 201);
  assert.deepEqual(result, {
    registered: true,
    eventId: "startup-stories",
    confirmationEmailSent: true,
  });
  assert.equal(savedRecords.length, 1);
  assert.equal(savedRecords[0].value.email, "alex@example.com");
  assert.equal(emailRequest.url, "https://api.resend.com/emails");
  assert.match(calendar, /DTSTART:20261204T013000Z/);
});

test("Netlify function rejects invalid events without saving", async () => {
  let saved = false;
  const handler = createRsvpHandler({
    getStoreImpl: () => ({
      setJSON: async () => {
        saved = true;
      },
    }),
    env: {},
  });
  const response = await handler(new Request("https://example.test/api/rsvps", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      event: "unknown-event",
      name: "Alex Student",
      email: "alex@example.com",
    }),
  }));
  const result = await response.json();

  assert.equal(response.status, 400);
  assert.match(result.error, /valid event/);
  assert.equal(saved, false);
});
