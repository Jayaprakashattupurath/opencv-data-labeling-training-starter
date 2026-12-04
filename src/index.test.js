const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const tempDataDir = fs.mkdtempSync(path.join(os.tmpdir(), "cv-label-api-test-"));
process.env.DATA_DIR = tempDataDir;

const app = require("./index");

let server;
let baseUrl;

test.before(async () => {
  server = app.listen(0);
  await new Promise((resolve) => server.once("listening", resolve));
  const { port } = server.address();
  baseUrl = `http://127.0.0.1:${port}`;
});

test.after(async () => {
  if (server) {
    await new Promise((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  }
  fs.rmSync(tempDataDir, { recursive: true, force: true });
});

test("GET /api/health returns service status", async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);

  const body = await res.json();
  assert.equal(body.ok, true);
  assert.equal(body.service, "cv-label-api");
});

test("POST /api/label validates required fields", async () => {
  const res = await fetch(`${baseUrl}/api/label`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ label: "helmet" })
  });

  assert.equal(res.status, 400);
  const body = await res.json();
  assert.equal(body.error, "imageId and label are required.");
});

test("POST /api/label saves a JSONL record", async () => {
  const payload = {
    imageId: "img_test_001",
    label: "helmet",
    split: "train",
    quality: "ok",
    notes: "clear sample"
  };

  const res = await fetch(`${baseUrl}/api/label`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  assert.equal(res.status, 200);
  const body = await res.json();

  assert.equal(body.saved, true);
  assert.equal(body.record.imageId, payload.imageId);
  assert.equal(body.record.label, payload.label);
  assert.ok(body.record.ts);

  const labelsFile = path.join(tempDataDir, "labels.jsonl");
  assert.equal(fs.existsSync(labelsFile), true);

  const lines = fs.readFileSync(labelsFile, "utf8").trim().split("\n");
  assert.equal(lines.length, 1);

  const saved = JSON.parse(lines[0]);
  assert.equal(saved.imageId, payload.imageId);
  assert.equal(saved.label, payload.label);
  assert.equal(saved.notes, payload.notes);
});

test("GET /api/guidance returns best-practice guidance", async () => {
  const res = await fetch(`${baseUrl}/api/guidance`);
  assert.equal(res.status, 200);

  const body = await res.json();
  assert.ok(Array.isArray(body.bestPractices));
  assert.ok(body.bestPractices.length > 0);
});