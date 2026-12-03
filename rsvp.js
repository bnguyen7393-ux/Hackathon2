"use strict";

const events = {
  "startup-stories": {
    title: "Startup Stories",
    location: "Lamden Hall",
    start: "20261204T013000Z",
    end: "20261204T023000Z",
  },
  "business-alumni-mixer": {
    title: "Business Alumni Mixer",
    location: "Parma Payne Goodall Alumni Center",
    start: "20261211T020000Z",
    end: "20261211T030000Z",
  },
  "career-connections-workshop": {
    title: "Career Connections Workshop",
    location: "Lamden Hall",
    start: "20261216T000000Z",
    end: "20261216T010000Z",
  },
};

const eventChoice = document.querySelector("#event-choice");
const rsvpForm = document.querySelector("#rsvp-form");
const rsvpMessage = document.querySelector("#rsvp-message");
const calendarDownload = document.querySelector("#calendar-download");
const submitButton = rsvpForm?.querySelector('[type="submit"]');
let confirmedEventId = null;

if (eventChoice && rsvpForm && rsvpMessage && calendarDownload && submitButton) {
  document.querySelectorAll(".event-rsvp[data-event-id]").forEach((link) => {
    link.addEventListener("click", () => {
      eventChoice.value = link.dataset.eventId;
      resetConfirmation();
    });
  });

  eventChoice.addEventListener("change", resetConfirmation);

  calendarDownload.addEventListener("click", () => {
    if (confirmedEventId && events[confirmedEventId]) {
      downloadCalendarInvite(events[confirmedEventId]);
    }
  });

  rsvpForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    resetConfirmation();
    submitButton.disabled = true;
    rsvpMessage.textContent = "Saving your RSVP…";

    try {
      const response = await fetch("/api/rsvps", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(Object.fromEntries(new FormData(rsvpForm))),
      });
      const contentType = response.headers.get("content-type") || "";
      if (!contentType.includes("application/json")) {
        throw new Error(
          "The RSVP server did not respond. Run `node server.js` in the project folder, then open http://localhost:3000/event.html.",
        );
      }

      let result;
      try {
        result = await response.json();
      } catch {
        throw new Error(
          "The RSVP server returned an invalid response. Run `node server.js` in the project folder, then open http://localhost:3000/event.html.",
        );
      }

      if (!result || typeof result !== "object") {
        throw new Error(
          "The RSVP server returned an invalid response. Run `node server.js` in the project folder, then open http://localhost:3000/event.html.",
        );
      }

      if (!response.ok || !result.registered) {
        throw new Error(result.error || "Your RSVP could not be saved. Please try again.");
      }

      confirmedEventId = result.eventId;
      calendarDownload.hidden = false;
      rsvpMessage.classList.toggle("form-note--attention", !result.confirmationEmailSent);
      rsvpMessage.textContent = result.confirmationEmailSent
        ? "Your RSVP is saved. A confirmation email with a calendar invite is on its way."
        : "Your RSVP is saved, but the confirmation email could not be sent. You can still download the calendar invite.";
    } catch (error) {
      rsvpMessage.textContent = error instanceof TypeError
        ? "The RSVP server could not be reached. Run `node server.js` in the project folder, then open http://localhost:3000/event.html."
        : error instanceof Error
          ? error.message
          : "Your RSVP could not be saved. Please try again.";
      rsvpMessage.classList.add("form-note--attention");
    } finally {
      submitButton.disabled = false;
    }
  });
}

function resetConfirmation() {
  confirmedEventId = null;
  calendarDownload.hidden = true;
  rsvpMessage.classList.remove("form-note--attention");
  rsvpMessage.textContent =
    "Submit your details to save your RSVP and receive a confirmation email with a calendar invite.";
}

function downloadCalendarInvite(event) {
  const escapeIcsText = (value) => value
    .replace(/\\/g, "\\\\")
    .replace(/\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const content = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Fowler Connect//RSVP//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${crypto.randomUUID()}@fowlerconnect`,
    `DTSTAMP:${stamp}`,
    `DTSTART:${event.start}`,
    `DTEND:${event.end}`,
    `SUMMARY:${escapeIcsText(event.title)}`,
    `LOCATION:${escapeIcsText(event.location)}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
  const file = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");

  link.href = url;
  link.download = `${event.title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.ics`;
  link.click();
  URL.revokeObjectURL(url);
}