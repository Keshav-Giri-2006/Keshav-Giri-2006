// Pure assessment of an ARCADE_TOKEN probe. The token itself never reaches this module.
// A token passes only if it authenticates as the expected account AND cannot write.
const READ_ONLY_CLASSIC_SCOPES = new Set(["read:user", "user:email", "read:org"]);

export function assess({ status, login, expectedLogin, scopesHeader, probeStatus }) {
  const problems = [];
  const notes = [];
  if (status !== 200) problems.push(`authentication failed (HTTP ${status})`);
  else if (String(login).toLowerCase() !== String(expectedLogin).toLowerCase()) problems.push("token authenticates as a different account");

  if (scopesHeader === null || scopesHeader === undefined) {
    notes.push("fine-grained style token (no OAuth scopes reported)");
  } else {
    const scopes = scopesHeader.split(",").map((s) => s.trim()).filter(Boolean);
    notes.push(`classic token scopes: ${scopes.length ? scopes.join(", ") : "(none)"}`);
    const extra = scopes.filter((s) => !READ_ONLY_CLASSIC_SCOPES.has(s));
    if (extra.length) problems.push(`classic token carries non-read-only scopes: ${extra.join(", ")}`);
  }

  // Write probe: creating a ref with an all-zero SHA can never succeed. 403/404 = no write access;
  // 422 means the request was authorised and only the payload was rejected, i.e. the token CAN write.
  if (probeStatus === 422 || probeStatus === 201 || probeStatus === 200) problems.push(`write probe was authorised (HTTP ${probeStatus}); token is not read-only`);
  else if (probeStatus === 403 || probeStatus === 404 || probeStatus === 401) notes.push(`write probe refused (HTTP ${probeStatus}): read-only`);
  else problems.push(`write probe inconclusive (HTTP ${probeStatus})`);

  return { ok: problems.length === 0, problems, notes };
}
