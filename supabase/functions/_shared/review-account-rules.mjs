// Rules for the manage-review-account edge function, kept in plain
// JavaScript so Node tests can run them with a stub client.
//
// The function exists only to create or rotate the password of the two Play
// Store review accounts (one "cozy", one "guardian"). It must never change any
// other account, whatever email the request names, so it fails closed:
//
// - The caller must be an app admin (public.is_app_admin()).
// - A review account is a user whose server-only app_metadata carries
//   play_review_account = true and review_role = <role>. Ordinary users cannot
//   set app_metadata, so the tag can only come from this function.
// - If the role already has its review account, only that account's password
//   can change, and only when the request names that account's email.
// - If the role has no review account yet, a brand-new user may be created.
//   An existing, untagged account with that email is never touched.
// - If anything cannot be checked (user list fails, more than one account
//   carries the role), nothing is changed.

export const REVIEW_ROLES = Object.freeze(["cozy", "guardian"]);
export const USER_PAGE_SIZE = 200;
export const MAX_USER_PAGES = 50;

export function reviewAccountMetadata(role) {
  return { play_review_account: true, review_role: role };
}

export function isReviewAccountFor(user, role) {
  const meta = user?.app_metadata || {};
  return meta.play_review_account === true && meta.review_role === role;
}

function normalizeEmail(value) {
  return String(value || "").trim().toLowerCase();
}

function result(status, body) {
  return { status, body };
}

// Reads every auth user, page by page. Returns null when the list cannot be
// read completely, so the caller can refuse instead of guessing.
export async function listAllUsers(listUsers, { pageSize = USER_PAGE_SIZE, maxPages = MAX_USER_PAGES } = {}) {
  const users = [];
  for (let page = 1; page <= maxPages; page += 1) {
    let response;
    try {
      response = await listUsers({ page, perPage: pageSize });
    } catch (_error) {
      return null;
    }
    const pageUsers = response?.data?.users;
    if (response?.error || !Array.isArray(pageUsers)) return null;
    users.push(...pageUsers);
    if (pageUsers.length < pageSize) return users;
  }
  return null;
}

// deps:
//   callerId        id of the signed-in caller (already verified), or ""
//   isAdmin()       resolves true only for an app admin
//   listUsers({page, perPage})            -> { data: { users }, error }
//   createUser({email, password, ...})    -> { data, error }
//   updateUserById(id, attributes)        -> { data, error }
export async function handleManageReviewAccount(body, deps) {
  if (!deps?.callerId) return result(401, { error: "Not signed in." });
  let admin = false;
  try {
    admin = (await deps.isAdmin()) === true;
  } catch (_error) {
    admin = false;
  }
  if (!admin) return result(403, { error: "Not authorized." });

  const role = String(body?.role || "").trim();
  const email = normalizeEmail(body?.email);
  const password = body?.password;
  if (!REVIEW_ROLES.includes(role)) return result(400, { error: "Choose the cozy or guardian review account." });
  if (!email.includes("@") || email.length > 254) return result(400, { error: "Enter a valid email first." });
  if (typeof password !== "string" || password.length < 8) return result(400, { error: "Password must be at least 8 characters." });
  if (password.length > 72) return result(400, { error: "Password must be at most 72 characters." });

  const users = await listAllUsers(deps.listUsers);
  if (!users) return result(503, { error: "Couldn't check the review accounts. Nothing was changed." });

  const tagged = users.filter((user) => isReviewAccountFor(user, role));
  if (tagged.length > 1) {
    return result(409, { error: `More than one account is marked as the ${role} review account. Nothing was changed.` });
  }

  if (tagged.length === 1) {
    const target = tagged[0];
    if (normalizeEmail(target.email) !== email) {
      return result(403, { error: `That email is not the ${role} review account. Nothing was changed.` });
    }
    const { error } = await deps.updateUserById(target.id, { password });
    if (error) return result(500, { error: "Couldn't update the review account." });
    return result(200, { ok: true, status: "updated", role });
  }

  // No review account for this role yet: only a brand-new user may be made.
  if (users.some((user) => normalizeEmail(user.email) === email)) {
    return result(403, { error: "That email belongs to an account that is not a review account. Nothing was changed." });
  }
  const { error } = await deps.createUser({
    email,
    password,
    email_confirm: true,
    app_metadata: reviewAccountMetadata(role),
  });
  if (error) {
    if (/already (been )?registered|already exists/i.test(String(error.message || ""))) {
      return result(403, { error: "That email belongs to an account that is not a review account. Nothing was changed." });
    }
    return result(500, { error: "Couldn't create the review account." });
  }
  return result(200, { ok: true, status: "created", role });
}
