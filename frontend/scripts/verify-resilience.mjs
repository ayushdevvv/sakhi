import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const app = await read("../src/App.jsx");
const api = await read("../src/lib/api.js");
const quality = await read("../../backend/app/main.py");
const models = await read("../../backend/app/models/entities.py");
const migration = await read("../../backend/migrations/versions/0008_quality_tasks_index.py");

assert.match(app, /const \[memberSection,\s*setMemberSection\]\s*=\s*useState\("home"\)/, "Member page section state must be declared");
assert.match(app, /class ScreenErrorBoundary extends React\.Component/, "Unexpected render failures must have a recovery boundary");
assert.match(app, /api\("\/quality\/eligible-tasks"\)/, "Quality screen must use the group scoped eligible task query");
assert.match(app, /Promise\.allSettled/, "Independent page resources must be isolated from partial failures");
assert.match(api, /DEFAULT_TIMEOUT_MS\s*=\s*25000/, "API calls must have a bounded default timeout");
assert.match(quality, /@app\.get\(settings\.api_v1_prefix \+ "\/quality\/eligible-tasks"\)/, "Quality task endpoint must exist");
assert.match(models, /ix_tasks_group_completed/, "Quality eligibility must have its database index");
assert.match(migration, /create_index\(/, "Quality index must be managed by a database migration");
assert.match(quality, /tasks_by_order:\s*dict\[str, list\[ProductionTask\]\]/, "Order task collections must be batched for dashboard and order views");

console.log("SakhiSarthi resilience checks passed.");
