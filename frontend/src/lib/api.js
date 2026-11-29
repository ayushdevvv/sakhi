const configuredApiBase = (import.meta.env.VITE_API_BASE || "").trim();
const API_BASE = (configuredApiBase || (import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "")).replace(/\/+$/, "");

export function getToken() { return localStorage.getItem("sangath_token"); }
export function setToken(token) { localStorage.setItem("sangath_token", token); }
export function clearToken() { localStorage.removeItem("sangath_token"); }

export async function api(path, options = {}) {
  if (!API_BASE) {
    throw new Error("Sangath's API is not connected. Add VITE_API_BASE in Vercel Settings → Environment Variables, then redeploy.");
  }
  const { demoRole, ...requestOptions } = options;
  const headers = { "Content-Type": "application/json", ...(requestOptions.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (import.meta.env.VITE_WORKSPACE_ENTRY_MODE !== "account") {
    headers["X-Sangath-Demo-Role"] = demoRole || localStorage.getItem("sangath_workspace_role") || "leader";
  }
  let response;
  try {
    response = await fetch(`${API_BASE}${path}`, { ...requestOptions, headers });
  } catch {
    throw new Error("Sangath could not reach its workspace service. Check the API URL and backend availability.");
  }
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    if (response.status === 401) clearToken();
    throw new Error(body?.detail || `Request failed (${response.status})`);
  }
  return body;
}

export const money = (paise = 0) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(paise || 0) / 100);
export const rupees = (value = 0) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value || 0));
