// Keeps one "Add task" from creating two rows.
//
// - runSingleFlight ignores a second tap while the first add is still saving.
// - attemptKeyFor gives a retry of the same task the same task_key, so a retry
//   after a lost response hits the (user_id, task_key) primary key instead of
//   inserting a second copy.
// - insertTaskRowOnce treats that duplicate-key answer as "already saved".

export async function runSingleFlight(inFlight, name, work) {
  if (inFlight.has(name)) return undefined;
  inFlight.add(name);
  try {
    return await work();
  } finally {
    inFlight.delete(name);
  }
}

// Everything that describes the task except its key and its place in the list
// (which can shift between attempts).
export function taskAttemptSignature(row) {
  const { task_key: _key, sort_order: _order, ...rest } = row || {};
  return JSON.stringify(Object.keys(rest).sort().map((name) => [name, rest[name]]));
}

export function attemptKeyFor(attempts, scope, signature, makeKey) {
  const previous = attempts.get(scope);
  if (previous && previous.signature === signature) return previous.key;
  const key = makeKey();
  attempts.set(scope, { signature, key });
  return key;
}

export function forgetAttempt(attempts, scope) {
  attempts.delete(scope);
}

export function isDuplicateKeyError(error) {
  if (!error) return false;
  return String(error.code || "") === "23505" || /duplicate key value/i.test(String(error.message || ""));
}

export async function insertTaskRowOnce(insert, row) {
  const { error } = await insert(row);
  if (!error) return { ok: true, alreadySaved: false };
  if (isDuplicateKeyError(error)) return { ok: true, alreadySaved: true };
  return { ok: false, error };
}
