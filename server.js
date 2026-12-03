"use strict";

const { randomUUID } = require("node:crypto");
const fs = require("node:fs/promises");
const http = require("node:http");
const path = require("node:path");

const EVENTS = {
  "startup-stories": {
    title: "Startup Stories",
    date: "December 3, 2026",
    time: "5:30 PM",
    location: "Lamden Hall",
    start: "20261204T013000Z",
    end: "20261204T023000Z",
  },
  "business-alumni-mixer": {
    title: "Business Alumni Mixer",
    date: "December 10, 2026",
    time: "6:00 PM",
    location: "Parma Payne Goodall Alumni Center",
    start: "20261211T020000Z",
    end: "20261211T030000Z",
  },
  "career-connections-workshop": {
    title: "Career Connections Workshop",
    date: "December 15, 2026",
    time: "4:00 PM",
    location: "Lamden Hall",
    start: "20261216T000000Z",
    end: "20261216T010000Z",
  },
};

const PUBLIC_FILES = {
  "/": ["index.html", "text/html; charset=utf-8"],
  "/index.html": ["index.html", "text/html; charset=utf-8"],
  "/home.html": ["index.html", "text/html; charset=utf-8"],
  "/event.html": ["event.html", "text/html; charset=utf-8"],
  "/main.css": ["main.css", "text/css; charset=utf-8"],
  "/event.css": ["event.css", "text/css; charset=utf-8"],
  "/rsvp.js": ["rsvp.js", "text/javascript; charset=utf-8"],
};

function jsonResponse(response, status, body) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
  });
  response.end(JSON.stringify(body));
}

async function readJsonBody(request) {
  const chunks = [];
  let length = 0;

  for await (const chunk of request) {
    length += chunk.length;
    if (length > 8192) {
      const error = new Error("Request body is too large.");
      error.statusCode = 413;
      throw error;
    }
    chunks.push(chunk);
  }

  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch {
    const error = new Error("Request body must be valid JSON.");
    error.statusCode = 400;
    throw error;
  }
}

function escapeHtml(value) {
  return value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;",
  })[character]);
}

function escapeIcsText(value) {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function createCalendarInvite(event) {
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fowler Connect//RSVP//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${randomUUID()}@fowlerconnect`,
    `DTSTAMP:${new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "")}`,
    `DTSTART:${event.start}`,
    `DTEND:${event.end}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `LOCATION:${escapeIcsText(event.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
    "",
  ].join("\r\n");
}

async function sendConfirmation(rsvp, event, config) {
  if (!config.resendApiKey || !config.emailFrom) {
    return false;
  }

  const calendar = createCalendarInvite(event);
  const safeName = escapeHtml(rsvp.name);
  const safeTitle = escapeHtml(event.title);
  const safeLocation = escapeHtml(event.location);
  const response = await config.fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.resendApiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: config.emailFrom,
      to: [rsvp.email],
      subject: `RSVP confirmed: ${event.title}`,
      html: `<p>Hi ${safeName},</p><p>Your RSVP for <strong>${safeTitle}</strong> is confirmed.</p><p>${event.date} at ${event.time} (America/Los_Angeles)<br>${safeLocation}</p><p>Your calendar invite is attached.</p>`,
      attachments: [{
        filename: `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`,
        content: Buffer.from(calendar).toString("base64"),
      }],
    }),
    signal: AbortSignal.timeout(10000),
  });

  if (!response.ok) {
    console.error(`Confirmation email provider returned HTTP ${response.status}.`);
    return false;
  }
  return true;
}

function createAppServer(options = {}) {
  const config = {
    dataFile: options.dataFile || path.join(__dirname, "data", "rsvps.jsonl"),
    resendApiKey: options.resendApiKey === undefined
      ? process.env.RESEND_API_KEY
      : options.resendApiKey,
    emailFrom: options.emailFrom === undefined
      ? process.env.EMAIL_FROM
      : options.emailFrom,
    fetch: options.fetch || globalThis.fetch,
  };
  let writeQueue = Promise.resolve();

  function persistRsvp(rsvp) {
    const write = writeQueue.then(async () => {
      await fs.mkdir(path.dirname(config.dataFile), { recursive: true });
      await fs.appendFile(config.dataFile, `${JSON.stringify(rsvp)}\n`, {
        encoding: "utf8",
        mode: 0o600,
      });
    });
    writeQueue = write.catch((error) => {
      console.error("RSVP persistence failed.", error.message);
    });
    return write;
  }

  return http.createServer(async (request, response) => {
    const requestUrl = new URL(request.url, "http://localhost");

    if (request.method === "POST" && requestUrl.pathname === "/api/rsvps") {
      let payload;
      try {
        payload = await readJsonBody(request);
      } catch (error) {
        return jsonResponse(response, error.statusCode || 400, { error: error.message });
      }

      if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
        return jsonResponse(response, 400, { error: "Request body must be an RSVP object." });
      }

      const event = Object.hasOwn(EVENTS, payload.event) ? EVENTS[payload.event] : null;
      const name = typeof payload.name === "string" ? payload.name.trim() : "";
      const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
      if (!event || !name || name.length > 120 || email.length > 254 ||
          !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        return jsonResponse(response, 400, {
          error: "Select a valid event and provide a name and valid email address.",
        });
      }

      const rsvp = {
        id: randomUUID(),
        eventId: payload.event,
        event: event.title,
        name,
        email,
        createdAt: new Date().toISOString(),
      };

      try {
        await persistRsvp(rsvp);
      } catch (error) {
        console.error("RSVP could not be saved.", error.message);
        return jsonResponse(response, 500, {
          error: "Your RSVP could not be saved. Please try again later.",
        });
      }

      let confirmationEmailSent = false;
      try {
        confirmationEmailSent = await sendConfirmation(rsvp, event, config);
      } catch (error) {
        console.error("Confirmation email could not be sent.", error.message);
      }

      return jsonResponse(response, 201, {
        registered: true,
        eventId: payload.event,
        confirmationEmailSent,
      });
    }

    if (request.method !== "GET") {
      response.writeHead(405, { Allow: "GET, POST" });
      return response.end("Method not allowed.");
    }

    const file = PUBLIC_FILES[requestUrl.pathname];
    if (!file) {
      response.writeHead(404);
      return response.end("Not found.");
    }

    try {
      const content = await fs.readFile(path.join(__dirname, file[0]));
      response.writeHead(200, {
        "Content-Type": file[1],
        "X-Content-Type-Options": "nosniff",
      });
      return response.end(content);
    } catch (error) {
      console.error("Static file could not be served.", error.message);
      response.writeHead(500);
      return response.end("Unable to load this page.");
    }
  });
}

if (require.main === module) {
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("PORT must be a valid TCP port number.");
  }
  const server = createAppServer();
  server.listen(port, process.env.HOST || "127.0.0.1", () => {
    console.log(`Fowler Connect is listening on port ${port}.`);
  });
}

module.exports = { createAppServer };
