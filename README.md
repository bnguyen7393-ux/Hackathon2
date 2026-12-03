# Fowler Connect RSVP

The RSVP page requires Node.js 18 or newer. From this folder, run `node server.js` and open `http://localhost:3000/event.html`. RSVP records are appended to `data/rsvps.jsonl`; that private data file is excluded from Git. Deployments must use persistent disk storage for this file.

Confirmation emails use Resend. Create a Resend API key and verify the sender address, then set `RESEND_API_KEY` and `EMAIL_FROM` in the server environment before starting it. Without both settings, RSVPs are still saved, but the page clearly reports that the email could not be sent and still offers the calendar invite download.

Events use Pacific time and the confirmed December 2026 dates. Calendar invites are attached to confirmation emails and can also be downloaded from the page after registering.

Run the API tests with `node --test`.
