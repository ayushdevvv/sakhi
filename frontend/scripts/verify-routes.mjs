import assert from "node:assert/strict";
import { parseAppRoute, workspacePath } from "../src/lib/routes.js";

assert.deepEqual(parseAppRoute("/"), { kind: "landing" });
assert.deepEqual(parseAppRoute("/signin"), { kind: "signin" });
assert.deepEqual(parseAppRoute("/workspace/leader/orders"), { kind: "workspace", role: "leader", section: "orders" });
assert.deepEqual(parseAppRoute("/workspace/leader/rescue"), { kind: "workspace", role: "leader", section: "rescue" });
assert.deepEqual(parseAppRoute("/workspace/leader/community"), { kind: "workspace", role: "leader", section: "community" });
assert.deepEqual(parseAppRoute("/workspace/member/community"), { kind: "workspace", role: "member", section: "overview" });
for (const section of ["overview", "orders", "members", "allocation", "rescue", "inventory", "templates", "suppliers", "quality", "earnings", "community", "reports", "intelligence"]) {
  const parsed = parseAppRoute(workspacePath("leader", section));
  assert.equal(parsed.kind, "workspace", `route should resolve: ${section}`);
  assert.equal(parsed.role, "leader", `role should resolve: ${section}`);
  assert.equal(parsed.section, section, `section should resolve: ${section}`);
}
assert.deepEqual(parseAppRoute("/workspace/member"), { kind: "workspace", role: "member", section: "overview" });
assert.deepEqual(parseAppRoute("/workspace/buyer"), { kind: "workspace", role: "buyer", section: "overview" });
assert.deepEqual(parseAppRoute("/workspace/federation"), { kind: "workspace", role: "federation", section: "overview" });
assert.deepEqual(parseAppRoute("/unknown/path"), { kind: "not-found" });
assert.equal(workspacePath("leader", "orders"), "/workspace/leader/orders");
assert.equal(workspacePath("member"), "/workspace/member");
assert.equal(workspacePath("federation_admin"), "/workspace/federation");
console.log("SakhiSarthi route checks passed.");
