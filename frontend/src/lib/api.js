const API_BASE = import.meta.env.VITE_API_BASE || "http://127.0.0.1:8000/api/v1";

export function getToken() { return localStorage.getItem("sangath_token"); }
export function setToken(token) { localStorage.setItem("sangath_token", token); }
export function clearToken() { localStorage.removeItem("sangath_token"); }

export async function api(path, options = {}) {
  const { demoRole, ...requestOptions } = options;
  const headers = { "Content-Type": "application/json", ...(requestOptions.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (import.meta.env.VITE_DEMO_MODE === "true") {
    headers["X-Sangath-Demo-Role"] = demoRole || localStorage.getItem("sangath_workspace_role") || "leader";
  }
  const response = await fetch(`${API_BASE}${path}`, { ...requestOptions, headers });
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
