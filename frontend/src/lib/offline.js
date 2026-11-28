import Dexie from "dexie";
import { api } from "./api.js";

const db = new Dexie("sangath_offline_v1");
db.version(1).stores({ mutations: "++id, &mutation_id, status, created_at" });

export async function queueMutation(mutation) {
  const row = {
    ...mutation,
    mutation_id: mutation.mutation_id || crypto.randomUUID(),
    status: "pending",
    created_at: new Date().toISOString(),
  };
  await db.mutations.put(row);
  return row;
}

export async function pendingMutations() {
  return db.mutations.where("status").equals("pending").toArray();
}

export async function queuedCount() {
  return db.mutations.where("status").equals("pending").count();
}

export async function rejectedMutations() {
  return db.mutations.where("status").anyOf(["rejected", "conflict"]).toArray();
}

export async function rejectedCount() {
  return db.mutations.where("status").anyOf(["rejected", "conflict"]).count();
}

export async function flushOfflineQueue() {
  if (!navigator.onLine) return { sent: 0, pending: await queuedCount() };
  const pending = await pendingMutations();
  if (!pending.length) return { sent: 0, pending: 0 };
  const response = await api("/sync/push", {
    method: "POST",
    body: JSON.stringify(pending.map(({ mutation_id, mutation_type, entity_id, payload, base_version }) => ({
      mutation_id, mutation_type, entity_id, payload, base_version,
    }))),
  });
  for (const result of response.results || []) {
    const row = await db.mutations.where("mutation_id").equals(result.mutation_id).first();
    if (!row) continue;
    if (result.status === "accepted") {
      await db.mutations.delete(row.id);
    } else {
      await db.mutations.update(row.id, {
        status: result.status === "conflict" ? "conflict" : "rejected",
        rejection_reason: result.reason || "needs_review",
        reviewed_at: null,
      });
    }
  }
  return { sent: (response.results || []).filter(x => x.status === "accepted").length,
    rejected: await rejectedCount(), pending: await queuedCount(), results: response.results };
}

export async function removeQueuedMutation(mutationId) {
  return db.mutations.where("mutation_id").equals(mutationId).delete();
}
