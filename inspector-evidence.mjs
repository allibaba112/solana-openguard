// Read-only evidence validation for Solana OpenGuard.
// A single RPC observation is not a cryptographic state proof.
export const ENDPOINTS = Object.freeze({
  mainnet: "https://solana.publicnode.com",
  devnet: "https://api.devnet.solana.com"
});
export const COMMITMENT = "confirmed";
export const TOKEN_PROGRAMS = Object.freeze({
  "spl-token": "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA",
  "spl-token-2022": "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
});
const ALPHABET = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
const MAX_U64 = 18446744073709551615n;
const own = (obj, key) => Object.prototype.hasOwnProperty.call(obj, key);
const record = value => value !== null && typeof value === "object" && !Array.isArray(value);

// A valid Solana address decodes to exactly 32 bytes. Leading '1's encode
// leading zero bytes; checking only the alphabet and string length is insufficient.
export function isAddress(value) {
  if (typeof value !== "string" || value.length < 32 || value.length > 44 || /[^1-9A-HJ-NP-Za-km-z]/.test(value)) return false;
  let n = 0n;
  for (const character of value) n = n * 58n + BigInt(ALPHABET.indexOf(character));
  let bytes = 0;
  while (n > 0n) { bytes++; n >>= 8n; }
  return (value.match(/^1*/)[0].length + bytes) === 32;
}

export function formatSupply(amount, decimals) {
  if (typeof amount !== "string" || !/^(0|[1-9][0-9]{0,19})$/.test(amount) || /[^0-9]/.test(amount)
      || BigInt(amount) > MAX_U64) throw new Error("Invalid or missing token supply.");
  if (!Number.isInteger(decimals) || decimals < 0 || decimals > 255)
    throw new Error("Invalid or missing token decimals.");
  if (decimals === 0) return amount;
  const padded = amount.padStart(decimals + 1, "0");
  return padded.slice(0, -decimals) + "." + padded.slice(-decimals);
}

// Null is evidence of absence in this observation, not proof of when or
// whether an authority was revoked. An omitted/invalid field is unknown.
export function authorityEvidence(info, key) {
  if (!own(info, key)) return { status: "unknown", address: null, reason: "missing_field" };
  if (info[key] === null) return { status: "absent", address: null, reason: "explicit_null" };
  if (isAddress(info[key])) return { status: "active", address: info[key], reason: null };
  return { status: "unknown", address: null, reason: "invalid_address" };
}

export function authorityLabel(authority) {
  switch (authority.status) {
    case "active": return "Active: " + authority.address;
    case "absent": return "None (explicit null; no current authority)";
    default: return "Unknown (missing or invalid authority data)";
  }
}

export function buildEvidence({ mint, network, result, observedAt }) {
  if (!isAddress(mint)) throw new Error("Enter a valid 32-byte Solana mint address.");
  if (typeof network !== "string" || !own(ENDPOINTS, network)) throw new Error("Unsupported network.");
  if (!record(result) || !record(result.context) || !own(result, "value"))
    throw new Error("Incomplete RPC response; no evidence generated.");
  const slot = result.context.slot;
  if (!Number.isSafeInteger(slot) || slot < 0)
    throw new Error("Invalid or missing RPC context slot.");
  const account = result.value;
  if (account === null) throw new Error("Account not found on the selected network.");
  if (!record(account) || account.executable !== false)
    throw new Error("Invalid or executable account.");
  const data = account.data;
  if (!record(data) || typeof data.program !== "string" || !own(TOKEN_PROGRAMS, data.program)
      || account.owner !== TOKEN_PROGRAMS[data.program] || !record(data.parsed)
      || data.parsed.type !== "mint" || !record(data.parsed.info))
    throw new Error("This address is not a supported token mint with matching program ownership.");
  const info = data.parsed.info;
  if (info.isInitialized !== true) throw new Error("Mint initialization not established.");
  const displaySupply = formatSupply(info.supply, info.decimals);
  const mintAuthority = authorityEvidence(info, "mintAuthority");
  const freezeAuthority = authorityEvidence(info, "freezeAuthority");
  const incomplete = [mintAuthority, freezeAuthority].some(a => a.status === "unknown");
  if (typeof observedAt !== "string" || !Number.isFinite(Date.parse(observedAt)))
    throw new Error("Invalid observation timestamp.");
  const limitations = [
    "Single RPC provider observation at requested confirmed commitment; not a cryptographic state proof or a finality guarantee.",
    "Authority presence indicates capability, not its use, legitimacy, or control by a particular person.",
    "Explicit null means no current authority for that field; prior revocation history is not established.",
    "No holder concentration, liquidity, account-specific restrictions or risk score assessed."
  ];
  if (data.program === "spl-token-2022") limitations.push("Token-2022 extensions and additional authorities are not assessed.");
  return {
    schemaVersion: 1,
    observation: {
      mint, network, rpcEndpoint: ENDPOINTS[network],
      requestedCommitment: COMMITMENT, slot, observedAt
    },
    tokenProgram: { parser: data.program, owner: account.owner },
    supply: { raw: info.supply, decimals: info.decimals, display: displaySupply },
    authorities: { mint: mintAuthority, freeze: freezeAuthority },
    // Complete refers strictly to the two authority fields, not the token overall.
    authorityEvidenceStatus: incomplete ? "incomplete" : "complete",
    limitations
  };
}

export async function inspectMint(mint, network, fetchImpl = globalThis.fetch) {
  if (!isAddress(mint)) throw new Error("Enter a valid 32-byte Solana mint address.");
  if (typeof network !== "string" || !own(ENDPOINTS, network)) throw new Error("Unsupported network.");
  const response = await fetchImpl(ENDPOINTS[network], {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    signal: AbortSignal.timeout(15000),
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "getAccountInfo",
      params: [mint, { encoding: "jsonParsed", commitment: COMMITMENT }]
    })
  });
  if (!response.ok) throw new Error("RPC returned HTTP " + response.status);
  const data = await response.json();
  if (!record(data) || data.jsonrpc !== "2.0" || data.id !== 1)
    throw new Error("Invalid RPC response envelope; no evidence generated.");
  if (own(data, "error")) throw new Error("RPC request failed; no evidence generated.");
  if (!own(data, "result")) throw new Error("RPC result missing; no evidence generated.");
  return buildEvidence({ mint, network, result: data.result, observedAt: new Date().toISOString() });
}
