// Transactional auth mail and device notifications are not controlled here.
// A deployment may select exactly one comeback-email transport. Missing or
// invalid configuration fails closed, and a verified account alone is not consent.
export function comebackTransportEnabled(selected, transport) {
  return (transport === "gmail" || transport === "resend") && selected === transport;
}

export function acceptsComebackEmail(user) {
  return !!(typeof user?.email === "string" && user.email &&
    user.email_confirmed_at && user.app_metadata?.comeback_email_opt_in === true &&
    user.app_metadata?.comeback_email_opt_out !== true);
}
