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
const calendarDownload = document.querySelector("#calendar-download");
let selectedEventId = eventChoice?.value || "";

if (eventChoice && calendarDownload) {
  document.querySelectorAll(".event-rsvp[data-event-id]").forEach((link) => {
    link.addEventListener("click", () => {
      eventChoice.value = link.dataset.eventId;
      updateCalendarButton();
    });
  });

  eventChoice.addEventListener("change", updateCalendarButton);

  calendarDownload.addEventListener("click", () => {
    if (selectedEventId && events[selectedEventId]) {
      downloadCalendarInvite(events[selectedEventId]);
    }
  });

  updateCalendarButton();
}

function updateCalendarButton() {
  selectedEventId = eventChoice.value;
  calendarDownload.hidden = !events[selectedEventId];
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