import { randomUUID } from "node:crypto";
import { getStore } from "@netlify/blobs";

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

function jsonResponse(status, body) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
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

async function sendConfirmation(rsvp, event, { env, fetchImpl }) {
  if (!env.RESEND_API_KEY || !env.EMAIL_FROM) {
    return false;
  }

  const calendar = createCalendarInvite(event);
  const response = await fetchImpl("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.RESEND_API_KEY}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: env.EMAIL_FROM,
      to: [rsvp.email],
      subject: `RSVP confirmed: ${event.title}`,
      html: `<p>Hi ${escapeHtml(rsvp.name)},</p><p>Your RSVP for <strong>${escapeHtml(event.title)}</strong> is confirmed.</p><p>${event.date} at ${event.time} (America/Los_Angeles)<br>${escapeHtml(event.location)}</p><p>Your calendar invite is attached.</p>`,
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

export function createRsvpHandler({
  getStoreImpl = getStore,
  fetchImpl = globalThis.fetch,
  env = process.env,
} = {}) {
  return async (request) => {
    if (request.method !== "POST") {
      return jsonResponse(405, { error: "Method not allowed." });
    }

    let payload;
    try {
      const body = await request.text();
      if (body.length > 8192) {
        return jsonResponse(413, { error: "Request body is too large." });
      }
      payload = JSON.parse(body);
    } catch {
      return jsonResponse(400, { error: "Request body must be valid JSON." });
    }

    if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
      return jsonResponse(400, { error: "Request body must be an RSVP object." });
    }

    const event = Object.hasOwn(EVENTS, payload.event) ? EVENTS[payload.event] : null;
    const name = typeof payload.name === "string" ? payload.name.trim() : "";
    const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
    if (!event || !name || name.length > 120 || email.length > 254 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return jsonResponse(400, {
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
      const store = getStoreImpl("rsvps");
      await store.setJSON(rsvp.id, rsvp);
    } catch (error) {
      console.error("RSVP could not be saved to Netlify Blobs.", error.message);
      return jsonResponse(500, {
        error: "Your RSVP could not be saved. Please try again later.",
      });
    }

    let confirmationEmailSent = false;
    try {
      confirmationEmailSent = await sendConfirmation(rsvp, event, { env, fetchImpl });
    } catch (error) {
      console.error("Confirmation email could not be sent.", error.message);
    }

    return jsonResponse(201, {
      registered: true,
      eventId: payload.event,
      confirmationEmailSent,
    });
  };
}

export default createRsvpHandler();

export const config = {
  path: "/api/rsvps",
  method: ["POST"],
};
