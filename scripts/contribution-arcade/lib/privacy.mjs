// Any repository the API reveals as non-public is dropped and remembered only
// in memory so the output can be scanned for it. Names are never written/logged.
export function isBot(login, type) {
  return type === "Bot" || /\[bot\]$/i.test(login || "");
}
export function assertNoLeak(serialized, privateNames) {
  for (const name of privateNames) {
    if (serialized.toLowerCase().includes(name.toLowerCase())) {
      throw new Error("Privacy check failed: output contains a non-public repository name.");
    }
  }
}
