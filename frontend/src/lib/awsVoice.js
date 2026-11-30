import { api, apiBlob } from "./api.js";

const sleep = ms => new Promise(resolve => window.setTimeout(resolve, ms));

export async function beginAudioCapture() {
  if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
    throw new Error("This browser cannot record audio. Type the update instead.");
  }
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const preferred = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus", "audio/mp4"];
  const mimeType = preferred.find(type => MediaRecorder.isTypeSupported?.(type));
  const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
  const chunks = [];
  const blobPromise = new Promise((resolve, reject) => {
    recorder.ondataavailable = event => { if (event.data?.size) chunks.push(event.data); };
    recorder.onerror = () => reject(new Error("The microphone recording failed. Please try again."));
    recorder.onstop = () => {
      stream.getTracks().forEach(track => track.stop());
      const blob = new Blob(chunks, { type: recorder.mimeType || "audio/webm" });
      if (!blob.size) reject(new Error("No audio was recorded. Please try again."));
      else resolve(blob);
    };
  });
  recorder.start();
  return { recorder, stream, blobPromise, stop: () => recorder.state !== "inactive" && recorder.stop() };
}

export async function transcribeWithAws(blob, languageCode) {
  const extension = blob.type.includes("ogg") ? "ogg" : blob.type.includes("mp4") ? "mp4" : "webm";
  const form = new FormData();
  form.append("file", blob, `sakhi-update.${extension}`);
  form.append("language_code", languageCode);
  let started;
  try {
    started = await api("/voice/transcriptions", { method: "POST", body: form, timeoutMs: 30000 });
  } catch {
    throw new Error("Voice input is temporarily unavailable. Please try again or type the update instead.");
  }
  for (let attempt = 0; attempt < 60; attempt += 1) {
    await sleep(1500);
    let status;
    try {
      status = await api(`/voice/transcriptions/${encodeURIComponent(started.job_name)}`, { timeoutMs: 15000 });
    } catch {
      throw new Error("We could not finish processing that voice note. Please try again or type the update instead.");
    }
    if (status.status === "completed") {
      if (!status.transcript) throw new Error("We could not recognise the recording clearly. Please try again or type the update instead.");
      return status.transcript;
    }
    if (status.status === "failed") throw new Error("The recording could not be processed. Please try again or type the update instead.");
  }
  throw new Error("Transcription is taking longer than expected. Please check again or type the update.");
}

export async function playAwsSpeech(text, languageCode) {
  const blob = await apiBlob("/voice/speech", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, language_code: languageCode }),
  });
  const url = URL.createObjectURL(blob);
  const audio = new Audio(url);
  let cleaned = false;
  const cleanup = () => {
    if (cleaned) return;
    cleaned = true;
    URL.revokeObjectURL(url);
  };
  audio.addEventListener("ended", cleanup, { once: true });
  audio.addEventListener("error", cleanup, { once: true });
  try {
    await audio.play();
  } catch (error) {
    cleanup();
    throw error;
  }
  return {
    audio,
    stop() {
      audio.pause();
      audio.currentTime = 0;
      cleanup();
    },
  };
}
