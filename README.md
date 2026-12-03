# Fowler Connect RSVP

## Run locally

The local RSVP server requires Node.js 18 or newer. From this folder, run `node server.js` and open `http://localhost:3000/event.html`. Local RSVP records are appended to `data/rsvps.jsonl`; that private file is excluded from Git and from the Netlify publish directory.

## Deploy to Netlify

Netlify runs the RSVP endpoint as a function and stores registrations in Netlify Blobs. The build copies only public HTML, CSS, and JavaScript files into `dist/`, so the local RSVP data, server code, and tests are not published. Deploy from this project folder through a Git-connected Netlify site or the Netlify CLI; a static drag-and-drop deploy does not publish functions.

Set `RESEND_API_KEY` and `EMAIL_FROM` in the Netlify site's environment variables. Create a Resend API key and verify the sender address first. Without both settings, RSVPs are saved, but the page reports that the confirmation email could not be sent; a calendar invite remains downloadable.

To deploy manually from PowerShell, run `npx.cmd netlify-cli@latest login`, then `npx.cmd netlify-cli@latest link` and select the existing `shiny-fairy-034b45` site. Finally run `npx.cmd netlify-cli@latest deploy --build --prod`. The build output excludes local `data/` records.

Events use Pacific time and the confirmed December 2026 dates. Calendar invites are attached to confirmation emails and can also be downloaded from the page after registering.

Run the API tests with `node --test`.
