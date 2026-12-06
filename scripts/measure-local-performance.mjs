import {build} from 'esbuild';
import {spawnSync} from 'node:child_process';
await build({entryPoints:['scripts/measure-local-performance.ts'],outfile:'.benchmark/phase102/performance.cjs',bundle:true,platform:'node',packages:'external',plugins:[{name:'node-test-boundary',setup(p){p.onResolve({filter:/^server-only$/},()=>({path:'boundary',namespace:'fixture'}));p.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:''}));}}]});
const p=spawnSync(process.execPath,['.benchmark/phase102/performance.cjs'],{stdio:'inherit'});process.exitCode=p.status??1;
