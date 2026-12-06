import { assessDeterministically } from "../lib/scam/engine";
import { validateAndSanitizeImage } from "../lib/server/images";
import sharp from "sharp";
import fs from "node:fs";
import path from "node:path";
import os from "node:os";
import { gzipSync } from "node:zlib";
const stats=(values:number[])=>{const s=[...values].sort((a,b)=>a-b);return {n:s.length,medianMs:(s[Math.floor((s.length-1)/2)]!+s[Math.floor(s.length/2)]!)/2,p95Ms:s[Math.ceil(s.length*.95)-1]!};};
async function main(){
 const cases={short:"Your account is blocked. Send your OTP immediately.",large:"Routine informational notice. ".repeat(300).slice(0,8000),conversation:"Agent: Hello.\nUser: What is this?\nAgent: Pay a registration fee today.\nUser: Can I call HR?\nAgent: Do not contact the company."};
 const engine:Record<string,unknown>={};
 for(const [name,content]of Object.entries(cases)){for(let i=0;i<5;i++)assessDeterministically({mode:"text",content});const times=[];for(let i=0;i<200;i++){const t=performance.now();assessDeterministically({mode:"text",content});times.push(performance.now()-t);}engine[name]={...stats(times),characters:content.length};}
 const pixels=await sharp({create:{width:1280,height:720,channels:3,background:"white"}}).png().toBuffer();const times=[];let bytes=0;
 for(let i=0;i<20;i++){const t=performance.now();const image=await validateAndSanitizeImage(pixels,"image/png");times.push(performance.now()-t);bytes=image.bytes.length;}
 const assets:{file:string;bytes:number;gzipBytes:number}[]=[];
 function walk(dir:string){for(const e of fs.readdirSync(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())walk(f);else if(f.endsWith(".js")){const b=fs.readFileSync(f);assets.push({file:path.relative('.next/static',f),bytes:b.length,gzipBytes:gzipSync(b).length});}}}
 walk('.next/static');
 const result={environment:{node:process.version,os:os.platform(),release:os.release(),arch:os.arch(),cpu:os.cpus()[0]?.model,logicalCpus:os.cpus().length,memoryGiB:os.totalmem()/1024**3},engine,image:{...stats(times),width:1280,height:720,inputBytes:pixels.length,outputBytes:bytes},client:{jsAssets:assets.length,totalBytes:assets.reduce((n,a)=>n+a.bytes,0),totalGzipBytes:assets.reduce((n,a)=>n+a.gzipBytes,0)}};
 fs.mkdirSync('artifacts/phase102',{recursive:true});fs.writeFileSync('artifacts/phase102/performance.json',JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}
main();
