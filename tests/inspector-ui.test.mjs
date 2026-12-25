// Dependency-free DOM contract tests execute the actual index.html inline module
// against a small DOM test double; these are not native browser/layout tests.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { inspectMint, authorityLabel, TOKEN_PROGRAMS } from "../inspector-evidence.mjs";

const MINT="So11111111111111111111111111111111111111112";
const AUTH="EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const script=html.match(/<script type="module">([\s\S]*?)<\/script>/)[1];
const importLine='import { inspectMint, authorityLabel } from "./inspector-evidence.mjs";';
assert(script.includes(importLine));
const moduleBody=script.replace(importLine,"");
class Element {
  children=[]; listeners={}; value=""; disabled=false; _text="";
  constructor(tag){this.tag=tag;}
  set textContent(value){this._text=String(value);this.children=[];}
  get textContent(){return [this._text,...this.children.map(c=>c.textContent)].join(" ");}
  append(...children){this.children.push(...children);children.forEach(c=>c.parent=this);}
  appendChild(child){this.append(child);return child;}
  replaceChildren(...children){this._text="";this.children=[];this.append(...children);}
  addEventListener(type,fn){this.listeners[type]=fn;}
  focus(){}
  remove(){this.parent.children=this.parent.children.filter(c=>c!==this);}
  click(){return this.listeners.click?.();}
}
function fixture(program="spl-token"){
  return {jsonrpc:"2.0",id:1,result:{context:{slot:123456},
    value:{executable:false,owner:TOKEN_PROGRAMS[program],data:{program,
      parsed:{type:"mint",info:{isInitialized:true,supply:"12345678",decimals:6,mintAuthority:AUTH,freezeAuthority:null}}}}}};
}
function harness(){
  const nodes=Object.fromEntries(["token-form","results","analyze","mint","network","example"].map(id=>[id,new Element(id)]));
  nodes.network.value="mainnet";
  let response=fixture(),error=null,requests=[], blobs=[], downloads=[], revoke=[];
  const document={getElementById:id=>nodes[id],body:new Element("body"),createElement(tag){
    const el=new Element(tag);if(tag==="a")el.click=()=>downloads.push({href:el.href,name:el.download});return el;
  }};
  const fetch=async(url,init)=>{requests.push({url,body:JSON.parse(init.body)});if(error)throw error;
    return {ok:true,json:async()=>response};};
  const urlApi={createObjectURL(blob){blobs.push(blob);return "blob:test";},revokeObjectURL(url){revoke.push(url);}};
  new Function("document","inspectMint","authorityLabel","Blob","URL","setTimeout",moduleBody)(
    document,(mint,network)=>inspectMint(mint,network,fetch),authorityLabel,Blob,urlApi,fn=>fn());
  return {nodes,requests,blobs,downloads,revoke,setResponse:r=>response=r,setError:e=>error=e,
    submit:()=>nodes["token-form"].listeners.submit({preventDefault(){}}),
    download:()=>nodes.results.children.find(c=>c.tag==="button"),
    text:()=>nodes.results.textContent};
}
test("example loads a valid mint and UI displays explicit null with provenance",async()=>{
  const h=harness();h.nodes.example.click();
  assert.equal(h.nodes.mint.value,MINT);assert.equal(h.nodes.network.value,"mainnet");
  await h.submit();
  assert.match(h.text(),/Active: EPjFW/);assert.match(h.text(),/None \(explicit null/);
  assert.match(h.text(),/Complete for mint and freeze fields only/);
  assert.match(h.text(),/12\.345678/);assert.match(h.text(),/123456/);
  assert.match(h.text(),/confirmed/);assert.match(h.text(),/https:\/\/solana\.publicnode\.com/);
  assert.equal(h.nodes.analyze.disabled,false);
});
test("download uses rendered observation and JSON contract",async()=>{
  const h=harness();h.nodes.example.click();await h.submit();
  await h.download().click();
  const report=JSON.parse(await h.blobs[0].text());
  assert.equal(report.observation.mint,MINT);assert.equal(report.observation.slot,123456);
  assert.equal(report.authorities.freeze.status,"absent");
  assert.equal(report.authorityEvidenceStatus,"complete");
  assert.match(h.downloads[0].name,/^openguard-mainnet-.+-123456\.json$/);
  assert.deepEqual(h.revoke,["blob:test"]);
});
test("Token-2022 devnet missing authority stays unknown in UI and downloaded report",async()=>{
  const h=harness();h.nodes.example.click();h.nodes.network.value="devnet";
  const r=fixture("spl-token-2022");delete r.result.value.data.parsed.info.mintAuthority;h.setResponse(r);
  await h.submit();assert.match(h.text(),/Unknown \(missing or invalid authority data\)/);
  assert.match(h.text(),/Incomplete/);assert.match(h.text(),/extensions and additional authorities are not assessed/);
  await h.download().click();const report=JSON.parse(await h.blobs[0].text());
  assert.equal(report.observation.network,"devnet");assert.equal(report.authorities.mint.status,"unknown");
  assert.equal(report.authorityEvidenceStatus,"incomplete");
});
test("invalid owner after a successful observation removes stale export",async()=>{
  const h=harness();h.nodes.example.click();await h.submit();assert(h.download());
  const r=fixture();r.result.value.owner=AUTH;h.setResponse(r);await h.submit();
  assert.match(h.text(),/matching program ownership/);assert.match(h.text(),/No evidence report generated/);
  assert.equal(h.download(),undefined);assert.equal(h.nodes.analyze.disabled,false);
});
test("unavailable RPC and invalid address fail without stale observation",async()=>{
  const h=harness();h.nodes.example.click();await h.submit();h.setError(new Error("network unavailable"));
  await h.submit();assert.match(h.text(),/network unavailable/);assert.equal(h.download(),undefined);
  const before=h.requests.length;h.nodes.mint.value="2".repeat(32);await h.submit();
  assert.match(h.text(),/valid 32-byte/);assert.equal(h.requests.length,before);
  assert.equal(h.download(),undefined);
});
test("second submission during inspection does not start duplicate request",async()=>{
  const h=harness();h.nodes.example.click();const pending=h.submit();
  assert.equal(h.nodes.analyze.disabled,true);await h.submit();await pending;
  assert.equal(h.requests.length,1);assert.equal(h.nodes.analyze.disabled,false);
});
