#!/usr/bin/env node
/**
 * Archive the current emergency dataset as a dated snapshot under public/data/.
 *
 * Usage:
 *   node scripts/snapshot-data.mjs
 *   node scripts/snapshot-data.mjs --date=YYYY-MM-DD
 *
 * The snapshot date is resolved in this order:
 *   1. --date=YYYY-MM-DD
 *   2. calendar date of metadata.last_updated in America/Santiago
 *   3. today's date in America/Santiago
 */

import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const TIME_ZONE = "America/Santiago";
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SNAPSHOT_FILE_RE = /^\d{4}-\d{2}-\d{2}\.json$/;

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(repoRoot, "src/data/emergency_data.json");
const dataDir = path.join(repoRoot, "public/data");
const indexPath = path.join(dataDir, "index.json");

function fail(message) {
  console.error(`snapshot-data: ${message}`);
  process.exit(1);
}

function isValidCalendarDate(value) {
  if (!DATE_RE.test(value)) return false;
  const [year, month, day] = value.split("-").map(Number);
  const utc = new Date(Date.UTC(year, month - 1, day));
  return (
    utc.getUTCFullYear() === year &&
    utc.getUTCMonth() === month - 1 &&
    utc.getUTCDate() === day
  );
}

function formatDateInSantiago(instant) {
  const date = instant instanceof Date ? instant : new Date(instant);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function parseDateOverride(argv) {
  for (const arg of argv) {
    if (arg === "--date") {
      fail("missing value for --date. Expected --date=YYYY-MM-DD.");
    }
    if (!arg.startsWith("--date=")) continue;
    const value = arg.slice("--date=".length);
    if (!isValidCalendarDate(value)) {
      fail(`invalid --date value "${value}". Expected YYYY-MM-DD.`);
    }
    return value;
  }
  return null;
}

function resolveSnapshotDate(lastUpdated, override) {
  if (override) return override;

  if (typeof lastUpdated === "string") {
    const trimmed = lastUpdated.trim();
    if (isValidCalendarDate(trimmed)) return trimmed;
    if (trimmed) {
      const fromLastUpdated = formatDateInSantiago(trimmed);
      if (fromLastUpdated) return fromLastUpdated;
    }
  }

  const today = formatDateInSantiago(new Date());
  if (!today) fail("could not determine today's date in America/Santiago.");
  return today;
}

async function readJson(filePath, label) {
  let raw;
  try {
    raw = await readFile(filePath, "utf8");
  } catch (error) {
    fail(`could not read ${label}: ${error.message}`);
  }

  try {
    return JSON.parse(raw);
  } catch (error) {
    fail(`${label} is not valid JSON: ${error.message}`);
  }
}

async function writePrettyJson(filePath, value) {
  await writeFile(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

async function listSnapshotDates() {
  const entries = await readdir(dataDir);
  return entries
    .filter((name) => SNAPSHOT_FILE_RE.test(name))
    .map((name) => name.slice(0, -".json".length))
    .filter((date) => isValidCalendarDate(date))
    .sort();
}

async function buildIndex() {
  const dates = await listSnapshotDates();
  const snapshots = [];

  for (const date of dates) {
    const snapshotPath = path.join(dataDir, `${date}.json`);
    const snapshot = await readJson(snapshotPath, `public/data/${date}.json`);
    snapshots.push({
      date,
      month: date.slice(0, 7),
      last_updated:
        typeof snapshot?.metadata?.last_updated === "string"
          ? snapshot.metadata.last_updated
          : null,
      path: `/data/${date}.json`,
    });
  }

  const months = [...new Set(snapshots.map((item) => item.month))];

  return {
    latest: dates.at(-1) ?? null,
    dates,
    months,
    snapshots,
  };
}

async function main() {
  const override = parseDateOverride(process.argv.slice(2));
  const emergencyData = await readJson(sourcePath, "src/data/emergency_data.json");

  if (emergencyData === null || typeof emergencyData !== "object" || Array.isArray(emergencyData)) {
    fail("src/data/emergency_data.json must be a JSON object.");
  }

  const snapshotDate = resolveSnapshotDate(emergencyData?.metadata?.last_updated, override);
  const snapshot = {
    snapshot_date: snapshotDate,
    ...emergencyData,
  };

  await mkdir(dataDir, { recursive: true });

  const snapshotPath = path.join(dataDir, `${snapshotDate}.json`);
  await writePrettyJson(snapshotPath, snapshot);

  const index = await buildIndex();
  await writePrettyJson(indexPath, index);

  console.log(`Wrote public/data/${snapshotDate}.json`);
  console.log(`Wrote public/data/index.json (${index.dates.length} snapshot${index.dates.length === 1 ? "" : "s"})`);
}

await main();
