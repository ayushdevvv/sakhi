const configuredApiBase = (import.meta.env.VITE_API_BASE || "").trim();
const API_BASE = (configuredApiBase || (import.meta.env.DEV ? "http://127.0.0.1:8000/api/v1" : "")).replace(/\/+$/, "");

const DEFAULT_TIMEOUT_MS = 25000;

function safeServiceMessage(detail, fallback) {
  const message = typeof detail === "string" ? detail : detail?.message;
  if (typeof message !== "string" || !message.trim()) return fallback;
  return message
    .replace(/Amazon Bedrock/gi, "SakhiSarthi assistant")
    .replace(/Amazon Transcribe/gi, "voice input service")
    .replace(/Amazon Polly/gi, "spoken reply service")
    .replace(/FastAPI/gi, "SakhiSarthi service")
    .replace(/AWS/gi, "application")
    .replace(/VITE_API_BASE/gi, "workspace connection")
    .replace(/Amplify/gi, "deployment settings");
}

function makeRequestSignal(timeoutMs, externalSignal) {
  const controller = new AbortController();
  let timedOut = false;
  let externallyAborted = false;
  let timeoutId = null;
  const abortFromCaller = () => {
    externallyAborted = true;
    controller.abort();
  };

  if (externalSignal) {
    if (externalSignal.aborted) abortFromCaller();
    else externalSignal.addEventListener("abort", abortFromCaller, { once: true });
  }
  if (Number.isFinite(timeoutMs) && timeoutMs > 0) {
    timeoutId = window.setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, timeoutMs);
  }

  return {
    signal: controller.signal,
    get timedOut() { return timedOut; },
    get externallyAborted() { return externallyAborted; },
    cleanup() {
      if (timeoutId) window.clearTimeout(timeoutId);
      if (externalSignal) externalSignal.removeEventListener("abort", abortFromCaller);
    },
  };
}

function requestFailure(error, requestSignal, phase = "connect") {
  if (requestSignal.timedOut) {
    return new Error(phase === "read"
      ? "SakhiSarthi received a response but it took too long to finish. Please try again."
      : "SakhiSarthi did not respond in time. Please try again.");
  }
  if (requestSignal.externallyAborted || error?.name === "AbortError") {
    return new Error("This request was cancelled. You can try again.");
  }
  return new Error("SakhiSarthi could not be reached. Check your internet connection and try again.");
}

async function readResponse(response, requestSignal) {
  const contentType = response.headers.get("content-type") || "";
  try {
    return contentType.includes("application/json") ? await response.json() : await response.text();
  } catch (error) {
    if (requestSignal.timedOut || requestSignal.externallyAborted || error?.name === "AbortError") {
      throw requestFailure(error, requestSignal, "read");
    }
    throw new Error("SakhiSarthi returned an incomplete response. Please try again.");
  }
}

export function getToken() { return window.localStorage.getItem("sakhisarthi_token"); }
export function setToken(token) { window.localStorage.setItem("sakhisarthi_token", token); }
export function clearToken() { window.localStorage.removeItem("sakhisarthi_token"); }

export async function api(path, options = {}) {
  if (!API_BASE) {
    throw new Error("This workspace is not connected to its service yet. Please contact your SakhiSarthi administrator.");
  }
  const { timeoutMs = DEFAULT_TIMEOUT_MS, signal: externalSignal, ...requestOptions } = options;
  const isFormData = typeof FormData !== "undefined" && requestOptions.body instanceof FormData;
  const headers = { ...(isFormData ? {} : { "Content-Type": "application/json" }), ...(requestOptions.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const requestSignal = makeRequestSignal(timeoutMs, externalSignal);

  try {
    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, {
        ...requestOptions,
        headers,
        signal: requestSignal.signal,
      });
    } catch (error) {
      throw requestFailure(error, requestSignal);
    }

    const body = await readResponse(response, requestSignal);
    if (!response.ok) {
      const detail = body && typeof body === "object" ? body.detail : body;
      throw new Error(safeServiceMessage(detail, `We could not complete that request (${response.status}). Please try again.`));
    }
    return body;
  } finally {
    requestSignal.cleanup();
  }
}

export async function apiBlob(path, options = {}) {
  if (!API_BASE) throw new Error("This workspace is not connected to its service yet. Please contact your SakhiSarthi administrator.");
  const { timeoutMs = 30000, signal: externalSignal, ...requestOptions } = options;
  const headers = { ...(requestOptions.headers || {}) };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const requestSignal = makeRequestSignal(timeoutMs, externalSignal);
  try {
    let response;
    try {
      response = await fetch(`${API_BASE}${path}`, { ...requestOptions, headers, signal: requestSignal.signal });
    } catch (error) {
      throw requestFailure(error, requestSignal);
    }
    if (!response.ok) {
      const body = await readResponse(response, requestSignal);
      const detail = body && typeof body === "object" ? body.detail : body;
      throw new Error(safeServiceMessage(detail, `We could not complete that request (${response.status}). Please try again.`));
    }
    try {
      return await response.blob();
    } catch (error) {
      throw requestFailure(error, requestSignal, "read");
    }
  } finally {
    requestSignal.cleanup();
  }
}

export const money = (paise = 0) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(paise || 0) / 100);
export const rupees = (value = 0) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(Number(value || 0));
