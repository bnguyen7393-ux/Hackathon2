"use strict";

const fs = require("node:fs/promises");
const path = require("node:path");

const publicFiles = [
  "index.html",
  "event.html",
  "success.html",
  "main.css",
  "event.css",
  "rsvp.js",
];
const outputDirectory = path.join(__dirname, "dist");

async function build() {
  await fs.rm(outputDirectory, { recursive: true, force: true });
  await fs.mkdir(outputDirectory, { recursive: true });
  await Promise.all(publicFiles.map((file) =>
    fs.copyFile(path.join(__dirname, file), path.join(outputDirectory, file))
  ));
  console.log(`Copied ${publicFiles.length} public files to dist.`);
}

build().catch((error) => {
  console.error("Netlify publish directory could not be built.", error);
  process.exitCode = 1;
});
