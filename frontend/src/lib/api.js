const configuredApiBase = (import.meta.env.VITE_API_BASE || "").trim();
const API_BASE = (configuredApiBase || (import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "")).replace(/\/+$/, "");

function safeServiceMessage(detail, fallback) {
  if (typeof detail !== "string" || !detail.trim()) return fallback;
  return detail
    .replace(/Amazon Bedrock/gi, "SakhiSarthi assistant")
    .replace(/Amazon Transcribe/gi, "voice input service")
    .replace(/Amazon Polly/gi, "spoken-reply service")
    .replace(/FastAPI/gi, "SakhiSarthi service")
    .replace(/AWS/gi, "application")
    .replace(/VITE_API_BASE/gi, "workspace connection")
    .replace(/Amplify/gi, "deployment settings");
}

export function getToken() { return window.localStorage.getItem("sakhisarthi_token"); }
export function setToken(token) { window.localStorage.setItem("sakhisarthi_token", token); }
export function clearToken() { window.localStorage.removeItem("sakhisarthi_token"); }

export async function api(path, options = {}) {
  if (!API_BASE) {
    throw new Error("This workspace is not connected to its service yet. Please contact your SakhiSarthi administrator.");
  }
  const { workspaceRole, demoRole, timeoutMs = 0, ...requestOptions } = options;
  const isFormData = typeof FormData !== "undefined" && requestOptions.body instanceof FormData;
  const headers = { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...(requestOptions.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (import.meta.env.DEV && import.meta.env.VITE_WORKSPACE_ENTRY_MODE === "direct") {
    headers["X-SakhiSarthi-Workspace-Role"] = workspaceRole || demoRole || window.localStorage.getItem("sakhisarthi_workspace_role") || "leader";
  }
  let response;
  let timeoutId;
  const controller = timeoutMs ? new AbortController() : null;
  if (controller) timeoutId = window.setTimeout(() => controller.abort(), timeoutMs);
  try {
    response = await fetch(`${API_BASE}${path}`, {
      ...requestOptions,
      headers,
      ...(controller && !requestOptions.signal ? { signal: controller.signal } : {}),
    });
  } catch (error) {
    if (error?.name === "AbortError") {
      throw new Error("SakhiSarthi did not respond in time. Please try again.");
    }
    throw new Error("SakhiSarthi could not be reached. Check your internet connection and try again.");
  } finally {
    if (timeoutId) window.clearTimeout(timeoutId);
  }
  const contentType = response.headers.get("content-type") || "";
  const body = contentType.includes("application/json") ? await response.json() : await response.text();
  if (!response.ok) {
    throw new Error(safeServiceMessage(body?.detail, `We could not complete that request (${response.status}). Please try again.`));
  }
  return body;
}

export async function apiBlob(path, options = {}) {
  if (!API_BASE) throw new Error("This workspace is not connected to its service yet. Please contact your SakhiSarthi administrator.");
  const { workspaceRole, demoRole, ...requestOptions } = options;
  const headers = { ...(requestOptions.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  else if (import.meta.env.DEV && import.meta.env.VITE_WORKSPACE_ENTRY_MODE === "direct") {
    headers["X-SakhiSarthi-Workspace-Role"] = workspaceRole || demoRole || window.localStorage.getItem("sakhisarthi_workspace_role") || "leader";
  }
  let response;
  try { response = await fetch(`${API_BASE}${path}`, { ...requestOptions, headers }); }
  catch { throw new Error("SakhiSarthi could not be reached. Check your internet connection and try again."); }
  if (!response.ok) {
    const contentType = response.headers.get("content-type") || "";
    const body = contentType.includes("application/json") ? await response.json() : await response.text();
    throw new Error(safeServiceMessage(body?.detail, `We could not complete that request (${response.status}). Please try again.`));
  }
  return response.blob();
}

export const money = (paise = 0) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(paise || 0) / 100);
export const rupees = (value = 0) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value || 0));
