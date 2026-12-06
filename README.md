# Fowler Connect RSVP

## Netlify Forms

The RSVP form is a native HTML `POST` form with Netlify form detection enabled. Submissions appear in the site's Netlify dashboard under **Forms**. The build publishes only the public HTML, CSS, and JavaScript files in `dist/`.

Deploy this project to the Netlify site with form detection enabled. In the Netlify dashboard, open **Forms** to review submissions. To get an email when a new RSVP arrives, add a form submission email notification in the site's form notification settings.

The success page confirms submission to the registrant. Netlify's form notification is sent to the configured site owner/organizer; Netlify Forms does not automatically send a confirmation email to the registrant. The selected event's calendar invite can be downloaded from the form before submitting.

To build locally, use Node.js 22.12 or newer and run `node build.js`. A local static preview does not store form submissions; Netlify must process the deployed form.

Events use Pacific time and the confirmed December 2026 dates. Run the project checks with `node --test`.
