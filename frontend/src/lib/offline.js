import Dexie from "dexie";
import { api } from "./api.js";

const db = new Dexie("sakhisarthi_offline_v1");
db.version(1).stores({ mutations: "++id, &mutation_id, status, created_at" });
db.version(2).stores({
  mutations: "++id, &mutation_id, status, created_at",
  cached_member_tasks: "&user_id, updated_at",
});
// Earlier preview queues were not tied to an authenticated account. Drop those
// legacy mutations rather than ever replaying them under a different login.
db.version(3).stores({
  mutations: "++id, &mutation_id, status, created_at, user_id",
  cached_member_tasks: "&user_id, updated_at",
}).upgrade(async tx => {
  await tx.table("mutations").clear();
});

// Only task/instruction context is cached for offline use. Financial balances,
// settlement approvals and payout references always require a live API read.
export async function cacheMemberTasks(userId, tasks) {
  if (!userId) return;
  await db.cached_member_tasks.put({ user_id: userId, tasks, updated_at: new Date().toISOString() });
}

export async function getCachedMemberTasks(userId) {
  if (!userId) return null;
  return (await db.cached_member_tasks.get(userId)) || null;
}

export async function clearCachedMemberTasks(userId) {
  if (userId) await db.cached_member_tasks.delete(userId);
}

export async function queueMutation(mutation, userId, workspaceRole = "member") {
  if (!userId) throw new Error("Sign in before saving an offline task update.");
  const row = {
    ...mutation,
    user_id: userId,
    workspace_role: workspaceRole,
    mutation_id: mutation.mutation_id || crypto.randomUUID(),
    status: "pending",
    created_at: new Date().toISOString(),
  };
  await db.mutations.put(row);
  return row;
}

export async function pendingMutations(userId) {
  if (!userId) return [];
  return db.mutations.where("user_id").equals(userId).and(row => row.status === "pending").toArray();
}

export async function queuedCount(userId) {
  if (!userId) return 0;
  return db.mutations.where("user_id").equals(userId).and(row => row.status === "pending").count();
}

export async function rejectedMutations(userId) {
  if (!userId) return [];
  return db.mutations.where("user_id").equals(userId).and(row => ["rejected", "conflict"].includes(row.status)).toArray();
}

export async function rejectedCount(userId) {
  if (!userId) return 0;
  return db.mutations.where("user_id").equals(userId).and(row => ["rejected", "conflict"].includes(row.status)).count();
}

export async function flushOfflineQueue(userId, workspaceRole = "member") {
  if (!userId || !navigator.onLine) {
    return { sent: 0, rejected: await rejectedCount(userId), pending: await queuedCount(userId) };
  }
  const pending = await pendingMutations(userId);
  if (!pending.length) {
    return { sent: 0, rejected: await rejectedCount(userId), pending: 0 };
  }
  // Replay only the signed-in account's own mutations. The bearer JWT remains
  // authoritative; workspaceRole is used only by the local direct-entry preview.
  const response = await api("/sync/push", {
    method: "POST",
    workspaceRole,
    body: JSON.stringify(pending.map(({ mutation_id, mutation_type, entity_id, payload, base_version }) => ({
      mutation_id, mutation_type, entity_id, payload, base_version,
    }))),
  });
  const allResults = response.results || [];
  for (const result of allResults) {
    const row = await db.mutations.where("mutation_id").equals(result.mutation_id).first();
    if (!row || row.user_id !== userId) continue;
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
  return {
    sent: allResults.filter(x => x.status === "accepted").length,
    rejected: await rejectedCount(userId),
    pending: await queuedCount(userId),
    results: allResults,
  };
}

export async function removeQueuedMutation(mutationId, userId) {
  if (!mutationId || !userId) return 0;
  const row = await db.mutations.where("mutation_id").equals(mutationId).first();
  if (!row || row.user_id !== userId) return 0;
  return db.mutations.delete(row.id);
}
