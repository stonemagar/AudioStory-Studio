import * as ort from './assets/ort.wasm.min.mjs';
import {createPiperPhonemize} from './assets/phonemize.mjs';
import {voiceById} from './engine.mjs?v=2.1';
import {maleIds} from './ne-male.mjs?v=2.1';

ort.env.wasm.numThreads=1;
ort.env.wasm.wasmPaths=new URL('./assets/',self.location.href).href;
const files=new Map(), sessions=new Map();
const cacheName='audiostory-neural-models-v1';
const assets=new URL('./assets/',self.location.href);
function signal(id,stage,message,current=0,total=0){self.postMessage({id,type:'progress',stage,message,current,total})}
async function fetchFile(url,id,kind){
 if(files.has(url))return files.get(url);
 const promise=(async()=>{
   let cache;try{cache=await caches.open(cacheName);}catch{}
   const cached=cache&&await cache.match(url);
   if(cached){signal(id,'loading','Loading cached '+kind);return cached.arrayBuffer()}
   signal(id,'download','Downloading '+kind+'…');
   const res=await fetch(url,{mode:'cors',credentials:'omit',referrerPolicy:'no-referrer'});
   if(!res.ok)throw Error('Model download failed (HTTP '+res.status+'). Check your connection.');
   const total=Number(res.headers.get('Content-Length'))||0;
   let buffer;
   if(res.body){
     const reader=res.body.getReader(),chunks=[];let n=0,last=0;
     while(true){const {done,value}=await reader.read();if(done)break;chunks.push(value);n+=value.length;
       if(Date.now()-last>250){signal(id,'download','Downloading '+kind+'…',n,total);last=Date.now();}}
     const bytes=new Uint8Array(n);let p=0;for(const c of chunks){bytes.set(c,p);p+=c.length}buffer=bytes.buffer;
   }else buffer=await res.arrayBuffer();
   if(cache){try{await cache.put(url,new Response(buffer.slice(0)));}catch{}}
   return buffer;
 })();
 files.set(url,promise);try{return await promise}catch(e){files.delete(url);throw e}
}
async function configFor(voice,id){
 const url=voice.model.url;
 if(sessions.has(url))return sessions.get(url);
 const task=(async()=>{
   const cfg=voice.model.engine==='grapheme-vits'?{audio:{sample_rate:22050},inference:{noise_scale:.667,length_scale:1,noise_w:.8}}:JSON.parse(new TextDecoder().decode(await fetchFile(url+'.json',id,'voice configuration')));
   const buf=await fetchFile(url,id,voice.model.label+' voice model');
   signal(id,'loading','Preparing neural voice…');
   const session=await ort.InferenceSession.create(buf,{executionProviders:['wasm'],graphOptimizationLevel:'all'});
   // Retain only two voice sessions at a time.
   return {cfg,session};
 })();
 sessions.set(url,task);
 try {const result=await task;if(sessions.size>2){const k=sessions.keys().next().value;if(k!==url){const stale=await sessions.get(k);await stale.session.release();sessions.delete(k);files.delete(k)}}return result}
 catch(e){sessions.delete(url);throw e}
}
let phonemeData;
async function phonemize(text,lang){
 // Reuse preloaded bytes; new module instance for each text to avoid stale CLI state.
 if(!phonemeData)phonemeData=fetch(new URL('piper_phonemize.data',assets)).then(r=>{if(!r.ok)throw Error('Phonemizer data unavailable');return r.arrayBuffer()});
 const data=await phonemeData;
 const lines=[];let stderr='';
 const module=await createPiperPhonemize({
   noInitialRun:true,
   getPreloadedPackage:()=>data.slice(0),
   print:s=>{try{const o=JSON.parse(s);if(o.phoneme_ids)lines.push(o.phoneme_ids)}catch{}},
   printErr:s=>{stderr+=s+'\n'},
   locateFile:u=>new URL(u.endsWith('.wasm')?'piper_phonemize.wasm':u.endsWith('.data')?'piper_phonemize.data':u,assets).href
 });
 module.callMain(['-l',lang,'--input',JSON.stringify([{text:text.trim()}]),'--espeak_data','/espeak-ng-data']);
 if(!lines.length)throw Error('Text could not be converted to phonemes. '+stderr.slice(0,180));
 return lines;
}
function resample(input,sourceRate,outRate,factor){
 const count=Math.max(1,Math.round(input.length*outRate/sourceRate/factor));
 const out=new Float32Array(count);const ratio=sourceRate*factor/outRate;
 for(let i=0;i<count;i++){const x=i*ratio,a=Math.min(input.length-1,Math.floor(x)),b=Math.min(input.length-1,a+1),f=x-a;out[i]=input[a]*(1-f)+input[b]*f}
 return out;
}
async function generate({id,text,voiceId,speed,pitch}){
 const voice=voiceById(voiceId);if(!voice)throw Error('Unknown voice.');
 const {cfg,session}=await configFor(voice,id);
 signal(id,'synthesizing','Synthesizing speech…');
 let lines;
 if(voice.model.engine==='grapheme-vits'){
   const dict=/[A-Za-z]/.test(text)?JSON.parse(new TextDecoder().decode(await fetchFile(voice.model.dictionary,id,'Nepali-English pronunciation dictionary'))):{};
   lines=[maleIds(text,dict)];
 }else lines=await phonemize(text,cfg.espeak.voice);
 const factor=Math.pow(2,(pitch||0)/12);
 const pieces=[];
 for(const ids of lines){
   const input=BigInt64Array.from(ids,x=>BigInt(x));
   const feeds={
     input:new ort.Tensor('int64',input,[1,input.length]),
     input_lengths:new ort.Tensor('int64',BigInt64Array.of(BigInt(input.length)),[1]),
     scales:new ort.Tensor('float32',Float32Array.of(cfg.inference.noise_scale,cfg.inference.length_scale*factor/speed,cfg.inference.noise_w),[3])
   };
   if(session.inputNames.includes('sid'))feeds.sid=new ort.Tensor('int64',BigInt64Array.of(BigInt(voice.speaker)),[1]);
   const out=await session.run(feeds);
   const pcm=out.output?.data||out[session.outputNames[0]]?.data;
   if(!pcm?.length)throw Error('Neural model returned no audio.');
   pieces.push(resample(pcm,cfg.audio.sample_rate,22050,factor));
 }
 const len=pieces.reduce((s,a)=>s+a.length,0);const audio=new Float32Array(len);let offset=0;
 for(const p of pieces){audio.set(p,offset);offset+=p.length}
 self.postMessage({id,type:'result',audio:audio.buffer},[audio.buffer]);
}
self.onmessage=async({data})=>{
 try{await generate(data)}catch(e){self.postMessage({id:data.id,type:'error',message:e?.message||String(e)})}
};
