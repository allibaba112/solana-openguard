import test from "node:test";
import assert from "node:assert/strict";
import { isAddress, authorityEvidence, authorityLabel, formatSupply,
  buildEvidence, inspectMint, ENDPOINTS, TOKEN_PROGRAMS } from "../inspector-evidence.mjs";

const MINT = "So11111111111111111111111111111111111111112";
const AUTH = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const NOW = "2026-12-25T00:00:00.000Z";
const fixture = (program = "spl-token") => ({
  context: { slot: 123456, apiVersion: "2.0.0" },
  value: { executable: false, owner: TOKEN_PROGRAMS[program], data: { program,
    parsed: { type: "mint", info: { isInitialized: true, supply: "18446744073709551615",
      decimals: 6, mintAuthority: AUTH, freezeAuthority: null } } } }
});
const info = r => r.value.data.parsed.info;
const report = (result = fixture(), network = "mainnet", mint = MINT) =>
  buildEvidence({ mint, network, result, observedAt: NOW });
const mutate = fn => { const r = fixture(); fn(r); return r; };
const rpc = (result = fixture()) => ({ jsonrpc: "2.0", id: 1, result });
const ok = value => ({ ok: true, json: async () => value });

test("valid mint, authority and all-zero 32-byte addresses", () => {
  for (const key of [MINT, AUTH, "1".repeat(32), ...Object.values(TOKEN_PROGRAMS)])
    assert.equal(isAddress(key), true, key);
});
for (const [name, value] of [
  ["32 digits decoding to fewer bytes", "2".repeat(32)],
  ["44 digits decoding to more bytes", "z".repeat(44)],
  ["extra leading zero byte", "1".repeat(33)],
  ["excluded alphabet", "0".repeat(44)],
  ["trailing newline", MINT + "\n"], ["non-string", 123]
]) test("reject address: " + name, () => assert.equal(isAddress(value), false));

test("exact maximum u64 supply and decimal formatting", () => {
  assert.equal(formatSupply("18446744073709551615", 6), "18446744073709.551615");
  assert.equal(formatSupply("0", 0), "0");
  assert.equal(formatSupply("1", 3), "0.001");
  assert.equal(formatSupply("1", 255).length, 257);
});
for (const [name, amount, decimals] of [
  ["overflow", "18446744073709551616", 6], ["negative", "-1", 6], ["number", 123, 6],
  ["fraction", "1.2", 6], ["newline", "12\n", 6], ["excess precision", "1", 256],
  ["negative precision", "1", -1], ["fractional precision", "1", 1.5],
  ["string precision", "1", "6"], ["leading zero", "012", 0]
]) test("reject supply: " + name, () => assert.throws(() => formatSupply(amount, decimals)));

test("explicit null vs missing vs present authority", () => {
  assert.deepEqual(authorityEvidence({a: null}, "a"), {status:"absent",address:null,reason:"explicit_null"});
  assert.deepEqual(authorityEvidence({}, "a"), {status:"unknown",address:null,reason:"missing_field"});
  assert.deepEqual(authorityEvidence({a: AUTH}, "a"), {status:"active",address:AUTH,reason:null});
  assert.match(authorityLabel(authorityEvidence({a:null},"a")), /None \(explicit null/);
  assert.match(authorityLabel(authorityEvidence({},"a")), /Unknown/);
});
test("malformed or undefined authority never becomes absent", () => {
  for (const v of [undefined,"",0,false,[],{},"2".repeat(32),AUTH+"\n"])
    assert.deepEqual(authorityEvidence({a:v},"a"),{status:"unknown",address:null,reason:"invalid_address"});
});
test("inherited authority field is missing", () => assert.equal(authorityEvidence(Object.create({a:null}),"a").status,"unknown"));

test("valid legacy observation and exportable schema", () => {
  const r = report();
  assert.equal(r.schemaVersion, 1);
  assert.deepEqual(r.observation, {mint:MINT,network:"mainnet",rpcEndpoint:ENDPOINTS.mainnet,requestedCommitment:"confirmed",slot:123456,observedAt:NOW});
  assert.deepEqual(r.tokenProgram, {parser:"spl-token",owner:TOKEN_PROGRAMS["spl-token"]});
  assert.equal(r.supply.raw,"18446744073709551615");
  assert.equal(r.authorityEvidenceStatus,"complete");
  assert.equal(r.authorities.mint.status,"active");
  assert.equal(r.authorities.freeze.status,"absent");
  assert.deepEqual(JSON.parse(JSON.stringify(r)),r);
});
test("token-2022 uses canonical owner and retains explicit extension limitation", () => {
  const r = report(fixture("spl-token-2022"),"devnet");
  assert.equal(r.observation.rpcEndpoint,ENDPOINTS.devnet);
  assert.equal(r.tokenProgram.owner,TOKEN_PROGRAMS["spl-token-2022"]);
  assert(r.limitations.some(v=>v.includes("extensions")&&v.includes("not assessed")));
});
test("missing mint authority marks evidence incomplete despite valid freeze null", () => {
  const r = report(mutate(v=>delete info(v).mintAuthority));
  assert.equal(r.authorities.mint.status,"unknown");
  assert.equal(r.authorities.freeze.status,"absent");
  assert.equal(r.authorityEvidenceStatus,"incomplete");
});
test("malformed freeze field produces incomplete evidence not absent", () => {
  const r = report(mutate(v=>info(v).freezeAuthority="not-an-address"));
  assert.equal(r.authorities.freeze.status,"unknown");
  assert.equal(r.authorityEvidenceStatus,"incomplete");
});

for (const [name, value, regex] of [
  ["missing account", mutate(r=>r.value=null), /not found/],
  ["missing value", mutate(r=>delete r.value),/Incomplete RPC/],
  ["missing context", mutate(r=>delete r.context),/Incomplete RPC/],
  ["missing slot", mutate(r=>delete r.context.slot),/context slot/],
  ["unsafe slot", mutate(r=>r.context.slot=Number.MAX_SAFE_INTEGER+1),/context slot/],
  ["negative slot", mutate(r=>r.context.slot=-1),/context slot/],
  ["malformed slot", mutate(r=>r.context.slot="3"),/context slot/],
  ["executable", mutate(r=>r.value.executable=true),/executable/],
  ["missing executable", mutate(r=>delete r.value.executable),/executable/],
  ["missing owner", mutate(r=>delete r.value.owner),/program ownership/],
  ["owner mismatch", mutate(r=>r.value.owner=AUTH),/program ownership/],
  ["parser owner mismatch", mutate(r=>r.value.data.program="spl-token-2022"),/program ownership/],
  ["unsupported parser", mutate(r=>r.value.data.program="unknown"),/program ownership/],
  ["unparsed fallback", mutate(r=>r.value.data=["","base64"]),/program ownership/],
  ["non-mint account", mutate(r=>r.value.data.parsed.type="account"),/program ownership/],
  ["missing info", mutate(r=>delete r.value.data.parsed.info),/program ownership/],
  ["mint uninitialized", mutate(r=>info(r).isInitialized=false),/initialization/],
  ["missing initialization", mutate(r=>delete info(r).isInitialized),/initialization/],
  ["missing supply", mutate(r=>delete info(r).supply),/supply/],
  ["missing precision", mutate(r=>delete info(r).decimals),/decimals/]
]) test("reject defective evidence: "+name,()=>assert.throws(()=>report(value),regex));

test("reject unknown or inherited network",()=>assert.throws(()=>report(fixture(),"toString"),/Unsupported network/));
test("invalid mint rejected before fetching",async()=>{
  let called=false;
  await assert.rejects(inspectMint("2".repeat(32),"mainnet",async()=>{called=true;}),/32-byte/);
  assert.equal(called,false);
});
test("unsupported network rejected before fetching",async()=>{
  let called=false;
  await assert.rejects(inspectMint(MINT,"__proto__",async()=>{called=true;}),/Unsupported network/);
  assert.equal(called,false);
});
test("request uses selected RPC endpoint, confirmed and read-only method", async()=>{
  const r=await inspectMint(MINT,"devnet",async(url,init)=>{
    assert.equal(url,ENDPOINTS.devnet);
    assert.equal(init.method,"POST");
    assert(init.signal instanceof AbortSignal);
    assert.deepEqual(JSON.parse(init.body),{jsonrpc:"2.0",id:1,method:"getAccountInfo",params:[MINT,{encoding:"jsonParsed",commitment:"confirmed"}]});
    return ok(rpc());
  });
  assert.equal(r.observation.network,"devnet");
  assert(Number.isFinite(Date.parse(r.observation.observedAt)));
});
for (const [name, fn, pattern] of [
  ["rate limit", async()=>({ok:false,status:429}),/HTTP 429/],
  ["server failure", async()=>({ok:false,status:503}),/HTTP 503/],
  ["network unavailable",async()=>{throw new Error("network unavailable")},/unavailable/],
  ["invalid JSON",async()=>({ok:true,json:async()=>{throw new SyntaxError("invalid JSON")}}),/invalid JSON/],
  ["malformed envelope",async()=>ok([]),/envelope/],
  ["mismatched id",async()=>ok({...rpc(),id:2}),/envelope/],
  ["wrong version",async()=>ok({...rpc(),jsonrpc:"1.0"}),/envelope/],
  ["RPC error",async()=>ok({jsonrpc:"2.0",id:1,error:{code:-32000,message:"error"}}),/RPC request failed/],
  ["missing result",async()=>ok({jsonrpc:"2.0",id:1}),/result missing/],
  ["null result",async()=>ok(rpc(null)),/Incomplete RPC/]
]) test("no report on "+name,async()=>assert.rejects(inspectMint(MINT,"mainnet",fn),pattern));
