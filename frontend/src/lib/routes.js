export const WORKSPACE_ROLES = Object.freeze(["leader", "member", "buyer", "federation"]);

const VALID_SECTIONS = new Set([
  "overview", "orders", "members", "allocation", "rescue", "inventory",
  "templates", "suppliers", "quality", "earnings", "community", "reports", "intelligence",
  "order-intelligence", "costing",
]);

export function parseAppRoute(pathname = "/") {
  if (pathname === "/" || pathname === "") return { kind: "landing" };
  if (pathname === "/signin") return { kind: "signin" };

  const match = pathname.match(/^\/workspace\/(leader|member|buyer|federation)(?:\/([a-z-]+))?\/?$/);
  if (match) {
    const role = match[1];
    const requestedSection = match[2] || "overview";
    return {
      kind: "workspace",
      role,
      section: role === "leader" && VALID_SECTIONS.has(requestedSection) ? requestedSection : "overview",
    };
  }

  return { kind: "not-found" };
}

export function workspacePath(role, section = "overview") {
  const rolePath = role === "federation_admin" ? "federation" : role;
  const safeRole = WORKSPACE_ROLES.includes(rolePath) ? rolePath : "leader";
  if (safeRole === "member") return "/workspace/member";
  if (safeRole === "buyer" || safeRole === "federation" || section === "overview") {
    return `/workspace/${safeRole}`;
  }
  const safeSection = VALID_SECTIONS.has(section) ? section : "overview";
  return safeSection === "overview" ? `/workspace/${safeRole}` : `/workspace/${safeRole}/${safeSection}`;
}

export function roleForUser(user) {
  if (user?.role === "federation_admin") return "federation";
  return WORKSPACE_ROLES.includes(user?.role) ? user.role : "leader";
}
