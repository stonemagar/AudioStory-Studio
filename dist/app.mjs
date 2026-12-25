import {VOICES,voiceById,SAMPLE_LINES,plan,chapterList,safeName} from './engine.mjs?v=2.1';
import {SR,wav,mp3,join} from './audio.mjs';
import * as db from './db.mjs';
import {zipSync,strToU8} from './assets/fflate.mjs';
const $=id=>document.getElementById(id);
const fields=['title','script','mode','voiceA','voiceB','speed','pitch','volume','pause','musicLevel'];
let running=false, activeWorker=null, pending=null, sequence=0, cancelled=false, musicFile=null, currentRecord=null, playerURL=null, sampleAudio=null, sampleURL=null;
let library=[], voiceFilter='all', genderFilter='all';
const SAMPLE = `# अध्याय १: पाइथनको यात्रा
[A] नमस्कार! आज हामी पाइथनको संसारमा यात्रा गर्दैछौँ। आरवलाई कृत्रिम बुद्धिमत्ता सिक्न मन थियो।
[B] तर उसले सोच्यो, संसारमा यति धेरै प्रोग्रामिङ भाषा हुँदाहुँदै किन पाइथन रोज्ने?
[A] उसका शिक्षकले भने, पाइथनको सरल सिन्ट्याक्सले नयाँ विद्यार्थीलाई समस्या समाधानमा ध्यान दिन सहयोग गर्छ।

# अध्याय २: शक्ति र चुनौती
[B] पाइथनका लाइब्रेरीहरूबाट तथ्याङ्क विश्लेषण, वेबसाइट र मेसिन लर्निङका काम गर्न सकिन्छ।
[A] तर यसको गति र मेमोरीको खपत केही काममा चुनौती हुन सक्छ। सही कामका लागि सही भाषा छनोट गर्नु नै एउटा राम्रो इन्जिनियरको सीप हो।
[B] धन्यवाद।`;
function safe(t){let x=document.createElement('span');x.textContent=String(t??'');return x.innerHTML}
function msg(t){$('toast').textContent=t;$('toast').hidden=false;clearTimeout(msg.timer);msg.timer=setTimeout(()=>$('toast').hidden=true,6500)}
function format(sec){if(!Number.isFinite(sec))return '0:00';let s=Math.round(sec);return Math.floor(s/60)+':'+String(s%60).padStart(2,'0')}
const delay=()=>new Promise(r=>setTimeout(r,0));
function saveDraft(){try{localStorage.setItem('audiostory-v2-draft',JSON.stringify({...Object.fromEntries(fields.map(id=>[id,$(id).value])),chapters:$('chapters').checked,normalize:$('normalize').checked}))}catch{}}
function restoreDraft(){try{const d=JSON.parse(localStorage.getItem('audiostory-v2-draft')||'{}');fields.forEach(k=>{if(d[k]!==undefined)$(k).value=d[k]});for(const k of ['chapters','normalize'])if(d[k]!==undefined)$(k).checked=d[k]}catch{}}
function fillVoices(select){for(const lang of ['ne','en','hi'])for(const gender of ['Male','Female']){const voices=VOICES.filter(v=>v.lang===lang&&v.gender===gender);if(!voices.length)continue;const group=document.createElement('optgroup');group.label=voices[0].language+' · '+gender;for(const v of voices)group.append(new Option(v.name+' · '+v.gender,v.id));select.append(group)}}
function voiceDetail(id){const v=voiceById(id);return v?v.language+' · '+v.gender+(v.id==='ne-male'?' · education/research':''):'Choose a voice'}
function refresh(){
 const s=$('script').value;const n=s.trim()?s.trim().split(/\s+/u).length:0;
 $('words').textContent=n.toLocaleString()+' words';$('chars').textContent=s.length.toLocaleString()+' / 60,000 characters';$('time').textContent=n?'~'+Math.max(1,Math.round(n/(140*Number($('speed').value))))+' min':'~0 min';
 $('generate').disabled=running||!s.trim();
 $('voiceBbox').hidden=$('mode').value==='single';
 $('voiceADetail').textContent=voiceDetail($('voiceA').value);
 $('voiceBDetail').textContent=voiceDetail($('voiceB').value);
 $('speedVal').textContent=Number($('speed').value).toFixed(2)+'×';$('pitchVal').textContent=(+$('pitch').value>0?'+':'')+$('pitch').value+' st';$('volumeVal').textContent=$('volume').value+'%';$('pauseVal').textContent=$('pause').value+' ms';$('musicVal').textContent=$('musicLevel').value+'%';
 $('tip').innerHTML=$('mode').value==='dialogue'?'Start speaker turns with <code>[A]</code> or <code>[B]</code>. Use <code># Chapter 1</code> to add chapters.':'Use headings like <code># Chapter 1</code> to organise your narration.';
}
function tab(name){
 for(const page of ['studio','voices','library'])$(page+'Page').hidden=page!==name;
 document.querySelectorAll('[data-tab]').forEach(b=>b.classList.toggle('active',b.dataset.tab===name));
 $('crumb').textContent={studio:'Create audio',voices:'Voice library',library:'My recordings'}[name];
 if(name==='library')refreshLibrary();
 if(name==='voices')renderVoices();
 window.scrollTo({top:0,behavior:'smooth'});
}
function showDialog(html){$('dialogBody').innerHTML=html;$('dialog').showModal()}
function getPlan(){
 const segments=plan($('script').value,$('mode').value,$('chapters').checked);
 if(!segments.length)throw Error('Enter a script with some spoken text.');
 return segments;
}
function loadSample(text=SAMPLE){if($('script').value.trim()&&!confirm('Replace the current script?'))return;$('title').value='पाइथनको कथा';$('script').value=text;$('mode').value='dialogue';$('voiceA').value='ne-male';$('voiceB').value='ne-0';$('chapters').checked=true;$('plan').hidden=true;refresh();saveDraft();tab('studio')}
function progress(title,text,pct){$('progress').hidden=false;$('progressTitle').textContent=title;$('progressText').textContent=text;$('progressPct').textContent=Math.round(pct)+'%';$('progressFill').style.width=Math.max(0,Math.min(100,pct))+'%'}
function worker(){
 if(activeWorker)return activeWorker;
 const w=new Worker(new URL('./voice-worker.mjs?v=2.1',import.meta.url),{type:'module'});
 w.onmessage=({data})=>{
  if(!pending||pending.id!==data.id)return;
  if(data.type==='progress')pending.progress(data);
  else{const p=pending;pending=null;clearTimeout(p.timer);data.type==='error'?p.reject(Error(data.message)):p.resolve(new Float32Array(data.audio))}
 };
 w.onerror=e=>{if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error(e.message||'Neural worker failed to initialize.'))}w.terminate();if(activeWorker===w)activeWorker=null};
 activeWorker=w;return w;
}
function speak(text,voiceId,speed,pitch,onProgress){
 if(pending)return Promise.reject(Error('Another voice request is in progress.'));
 return new Promise((resolve,reject)=>{
   const id=++sequence;const w=worker();
   const timer=setTimeout(()=>{if(pending?.id!==id)return;stopWorker();reject(Error('The voice request took too long. Try a shorter script or a better connection.'))},180000);
   pending={id,resolve,reject,progress:onProgress,timer};w.postMessage({id,text,voiceId,speed,pitch});
 })
}
function stopWorker(){if(activeWorker){activeWorker.terminate();activeWorker=null}if(pending){const p=pending;pending=null;clearTimeout(p.timer);p.reject(Error('Generation stopped.'))}}
function cancel(){cancelled=true;stopWorker();if(sampleAudio){sampleAudio.pause();sampleAudio=null}msg('Generation cancelled.')}
function lock(yes){running=yes;document.querySelectorAll('#studioPage input,#studioPage select,#studioPage textarea,#sampleBtn,#clear,#planBtn,#previewA,#previewB').forEach(e=>e.disabled=yes);$('cancel').disabled=!yes;refresh();if(yes)renderVoices()}
async function preview(id){
 if(running){msg('Wait until audio generation finishes.');return}
 if(sampleAudio){sampleAudio.pause();sampleAudio=null}if(sampleURL){URL.revokeObjectURL(sampleURL);sampleURL=null}
 const v=voiceById(id);if(!v)return;
 cancelled=false;lock(true);tab('studio');$('progress').scrollIntoView({behavior:'smooth',block:'nearest'});progress('Preparing voice preview',v.name+' · '+v.language,0);
 try{
  const audio=await speak(v.sample||SAMPLE_LINES[v.lang],id,Number($('speed').value),Number($('pitch').value),p=>{const n=p.total?p.current/p.total*100:10;progress('Preparing voice preview',p.message+(p.current?' '+Math.round(p.current/1048576)+' MB':''),n)});
  if(cancelled)return;
  sampleURL=URL.createObjectURL(wav(audio));sampleAudio=new Audio(sampleURL);await sampleAudio.play().catch(()=>{});
  progress('Voice preview ready',v.name,100);
  $('progress').hidden=true;
  currentRecord={id:null,title:'Voice preview · '+v.name,created:Date.now(),duration:audio.length/SR,preview:true,wav:wav(audio),mp3:mp3(audio),chapters:[],wave:waveform(audio)};
  showResult(currentRecord);
 }catch(e){if(!cancelled)showError(e.message)}
 finally{lock(false)}
}
function showError(text){progress('Audio generation interrupted',text,0);$('progressTitle').style.color='var(--danger)';$('cancel').disabled=true;msg(text)}
function waveform(pcm){let arr=[];const stride=Math.max(1,Math.floor(pcm.length/96));for(let i=0;i<96;i++){let max=0;for(let j=i*stride;j<Math.min((i+1)*stride,pcm.length);j+=4)max=Math.max(max,Math.abs(pcm[j]));arr.push(Math.max(5,Math.round(max*100)))}return arr}
async function musicPCM(){
 if(!musicFile)return null;
 const actx=new AudioContext();try{const b=await actx.decodeAudioData(await musicFile.arrayBuffer());const length=Math.round(b.duration*SR);const ctx=new OfflineAudioContext(1,length,SR),s=ctx.createBufferSource();s.buffer=b;s.connect(ctx.destination);s.start();return (await ctx.startRendering()).getChannelData(0)}finally{await actx.close()}
}
async function generate(){
 if(running)return;
 let segments;try{segments=getPlan()}catch(e){msg(e.message);return}
 if(segments.length>400){msg('This script has too many short clips. Combine paragraphs or split the project.');return}
 const title=$('title').value.trim()||'Untitled story',s=$('script').value;
 const opts={a:$('voiceA').value,b:$('voiceB').value,speed:+$('speed').value,pitch:+$('pitch').value,volume:+$('volume').value/100,pause:+$('pause').value,normalize:$('normalize').checked,musicLevel:+$('musicLevel').value/100};
 cancelled=false;lock(true);if(sampleAudio)sampleAudio.pause();$('progressTitle').style.color='';progress('Preparing audio',segments.length+' clips · '+chapterList(segments).length+' chapters',0);$('progress').scrollIntoView({behavior:'smooth',block:'nearest'});
 try{
  const music=await musicPCM(); const all=[],groups=[];
  for(let i=0;i<segments.length;i++){
   if(cancelled)throw Error('Cancelled');
   const seg=segments[i],id=seg.speaker==='A'?opts.a:opts.b,v=voiceById(id);
   progress('Generating audio','Clip '+(i+1)+' of '+segments.length+' · '+v.name, i/segments.length*86);
   const pcm=await speak(seg.text,id,opts.speed,opts.pitch,p=>{
    let mb=p.current?' · '+(p.current/1048576).toFixed(1)+' MB':'';
    progress(p.stage==='download'?'Downloading neural voice':'Generating audio',p.message+mb+' · Clip '+(i+1)+' of '+segments.length,(i+(p.total?Math.min(.8,p.current/p.total*.8):.15))/segments.length*86);
   });
   if(cancelled)throw Error('Cancelled');
   if(!groups.length||groups.at(-1).number!==seg.chapter)groups.push({number:seg.chapter,title:seg.title,parts:[]});
   groups.at(-1).parts.push(pcm);all.push(pcm);
  }
  progress('Mastering your recording','Normalizing and mixing audio…',88);await delay();
  const pcm=join(all,opts.pause,opts.volume,opts.normalize,music,opts.musicLevel);
  const chapters=[];let offset=0;
  for(let i=0;i<groups.length;i++){
   if(cancelled)throw Error('Cancelled');
   const g=groups[i],chapter=join(g.parts,opts.pause,opts.volume,opts.normalize,music,opts.musicLevel);
   chapters.push({number:g.number,title:g.title,start:offset,duration:chapter.length/SR,mp3:mp3(chapter)});
   offset+=chapter.length/SR+opts.pause/1000;
   progress('Mastering your recording','Encoding chapter '+(i+1)+' of '+groups.length,88+(i+1)/groups.length*7);
   await delay();
  }
  const encoded=mp3(pcm),wave=wav(pcm);
  const record={id:crypto.randomUUID(),title,script:s,created:Date.now(),duration:pcm.length/SR,mp3:encoded,wav:wave,chapters,wave:waveform(pcm)};
  if(cancelled)throw Error('Cancelled');
  try{await db.put(record);msg('Audio generated and saved on this device.')}catch{msg('Audio ready. Local storage is full; download your files now.')}
  currentRecord=record;showResult(record);progress('Audio ready','Download or listen below.',100);$('progress').hidden=true;refreshLibrary();$('result').scrollIntoView({behavior:'smooth',block:'nearest'});
 }catch(e){if(cancelled){$('progress').hidden=true}else showError(e.message)}
 finally{lock(false)}
}
function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000)}
async function exportZip(record){
 try{const files={};for(const c of record.chapters)files['chapter-'+String(c.number).padStart(2,'0')+'.mp3']=new Uint8Array(await c.mp3.arrayBuffer());files['script.txt']=strToU8(record.script||'');files['chapters.txt']=strToU8(record.chapters.map(c=>format(c.start)+' '+c.title).join('\n'));download(new Blob([zipSync(files,{level:0})],{type:'application/zip'}),safeName(record.title)+'-chapters.zip')}catch(e){msg(e.message)}
}
function showResult(r){
 if(playerURL)URL.revokeObjectURL(playerURL);playerURL=URL.createObjectURL(r.mp3);
 $('result').hidden=false;$('result').innerHTML=`<div class="result-top"><div><h2>${safe(r.title)}</h2><p>${r.preview?'Voice sample':'Completed recording · '+r.chapters.length+' chapters'}</p></div><span class="duration">${format(r.duration)}</span></div><div class="wave" aria-label="Audio waveform">${r.wave.map(n=>'<i style="height:'+Math.min(100,n)+'%"></i>').join('')}</div><audio id="recordPlayer" controls preload="metadata"></audio><div class="downloads"><button id="downloadMP3" class="primary small">Download MP3</button><button id="downloadWAV" class="outline">Download WAV</button>${r.chapters.length?'<button id="downloadZIP" class="outline">Chapters ZIP</button>':''}</div>${r.chapters.length?'<div class="chapter-list"><h2>Chapters</h2>'+r.chapters.map((c,i)=>`<div class="chapter-entry"><div>${safe(c.title)}<small>${format(c.start)} · ${format(c.duration)} long</small></div><button class="outline chapterPlay" data-i="${i}">Play</button><button class="outline chapterSave" data-i="${i}">MP3</button></div>`).join('')+'</div>':''}`;
 $('recordPlayer').src=playerURL;
 $('downloadMP3').onclick=()=>download(r.mp3,safeName(r.title)+'.mp3');
 $('downloadWAV').onclick=()=>download(r.wav,safeName(r.title)+'.wav');
 if($('downloadZIP'))$('downloadZIP').onclick=()=>exportZip(r);
 document.querySelectorAll('.chapterPlay').forEach(b=>b.onclick=()=>{$('recordPlayer').currentTime=r.chapters[+b.dataset.i].start;$('recordPlayer').play().catch(()=>{})});
 document.querySelectorAll('.chapterSave').forEach(b=>b.onclick=()=>download(r.chapters[+b.dataset.i].mp3,'chapter-'+r.chapters[+b.dataset.i].number+'.mp3'));
}
async function refreshLibrary(){
 try{library=await db.list()}catch{library=[];msg('This browser has restricted local storage.')}
 $('navCount').textContent=library.length||'';
 const box=$('recordings');box.replaceChildren();
 if(!library.length){box.innerHTML='<div class="panel empty"><h2>Your library is empty</h2><p>Your generated recordings will appear here.</p><button class="outline" id="first">Create your first recording</button></div>';$('first').onclick=()=>tab('studio');return}
 for(const r of library){const el=document.createElement('div');el.className='record panel';el.innerHTML=`<div class="avatar av-a"><span></span><span></span><span></span><span></span></div><div class="record-info"><h2>${safe(r.title)}</h2><p>${format(r.duration)} · ${r.chapters.length} chapters · ${new Date(r.created).toLocaleDateString()}</p></div><div class="record-actions"><button class="outline open">Open</button><button class="outline save">MP3</button><button class="outline delete">Delete</button></div>`;el.querySelector('.open').onclick=()=>{currentRecord=r;tab('studio');showResult(r);$('result').scrollIntoView({behavior:'smooth'})};el.querySelector('.save').onclick=()=>download(r.mp3,safeName(r.title)+'.mp3');el.querySelector('.delete').onclick=async()=>{if(confirm('Delete this recording from your device?')){try{await db.remove(r.id);if(currentRecord?.id===r.id){currentRecord=null;$('result').hidden=true;if(playerURL){URL.revokeObjectURL(playerURL);playerURL=null}}refreshLibrary()}catch(e){msg(e.message)}}};box.append(el)}
}
function renderVoices(){
 $('voiceGrid').innerHTML='';
 for(const v of VOICES.filter(x=>(voiceFilter==='all'||x.lang===voiceFilter)&&(genderFilter==='all'||x.gender===genderFilter))){
  let el=document.createElement('article');el.className='panel voice-card';el.innerHTML=`<div class="voice-heading"><div class="avatar ${v.speaker%2?'av-b':'av-a'}"><span></span><span></span><span></span><span></span></div><div><strong>${safe(v.name)}</strong><span>${safe(v.language)} · ${safe(v.gender)}</span></div><button class="roundplay listen" aria-label="Preview ${safe(v.name)}" ${running?'disabled':''}>▶</button></div><p class="voice-description">${safe(v.description)} · ${v.model.size} MB model</p><div class="voice-actions"><button class="outline setA">Use as A</button><button class="outline setB">Use as B</button></div>`;
  el.querySelector('.listen').onclick=()=>preview(v.id);
  for(const [cls,id] of [['.setA','voiceA'],['.setB','voiceB']])el.querySelector(cls).onclick=()=>{if(running){msg('Wait until generation is finished.');return}$(id).value=v.id;if(id==='voiceB'&&$('mode').value==='single')$('mode').value='dialogue';refresh();saveDraft();tab('studio');msg(v.name+' selected for speaker '+id.at(-1)+'.')};
  $('voiceGrid').append(el)
 }
}
$('sampleBtn').onclick=()=>showDialog('<h2>Start with a sample</h2><p>Choose the short dialogue or a complete Nepali lesson about Python’s advantages and disadvantages.</p><button id="shortSample" class="primary">Short Nepali dialogue</button><button id="fullSample" class="outline">Full Python lesson</button>');
$('dialog').addEventListener('click',async e=>{
 if(e.target.id==='shortSample'){$('dialog').close();loadSample()}
 if(e.target.id==='fullSample'){try{const r=await fetch('./assets/python-lesson.txt');if(!r.ok)throw Error('Sample unavailable');const text=await r.text();$('dialog').close();loadSample(text)}catch(e){msg(e.message)}}
 if(e.target.id==='clearModels'){if(!confirm('Remove the downloaded voice models?'))return;stopWorker();try{await caches.delete('audiostory-neural-models-v1');$('dialog').close();msg('Voice models cleared. They will be downloaded again when needed.')}catch(e){msg(e.message)}}
});
$('clear').onclick=()=>{if(!confirm('Clear the script?'))return;$('script').value='';refresh();saveDraft();$('plan').hidden=true};
$('importText').onchange=async e=>{try{const f=e.target.files[0];if(!f)return;if(f.size>260000)throw Error('Text file too large.');const text=await f.text();if(text.length>60000)throw Error('Maximum 60,000 characters.');if($('script').value.trim()&&!confirm('Replace the script?'))return;$('script').value=text;$('title').value=f.name.replace(/\.(txt|md)$/i,'').slice(0,100);refresh();saveDraft();$('plan').hidden=true}catch(e){msg(e.message)}finally{e.target.value=''}};
$('music').onchange=e=>{const f=e.target.files[0];if(!f)return;if(f.size>10000000){msg('Maximum background file size is 10 MB.');e.target.value='';return}musicFile=f;$('musicName').textContent=f.name;$('musicSettings').hidden=false;$('removeMusic').hidden=false};
$('removeMusic').onclick=()=>{musicFile=null;$('music').value='';$('musicName').innerHTML='Add your own audio <small>MP3, WAV, M4A · 10 MB max</small>';$('musicSettings').hidden=true;$('removeMusic').hidden=true};
$('planBtn').onclick=()=>{try{const segments=getPlan(),chapters=chapterList(segments);$('plan').innerHTML='<strong>'+chapters.length+' chapters · '+segments.length+' clips</strong>'+chapters.map(c=>'<div class="plan-detail"><span>'+safe(c.title)+'</span><span>'+c.clips+' clips</span></div>').join('');$('plan').hidden=false}catch(e){msg(e.message)}};
$('previewA').onclick=()=>preview($('voiceA').value);$('previewB').onclick=()=>preview($('voiceB').value);$('generate').onclick=generate;$('cancel').onclick=cancel;
document.querySelectorAll('[data-tab]').forEach(b=>b.onclick=()=>tab(b.dataset.tab));$('newAudio').onclick=()=>tab('studio');
document.querySelectorAll('#voiceFilters button').forEach(b=>b.onclick=()=>{voiceFilter=b.dataset.lang;document.querySelectorAll('#voiceFilters button').forEach(x=>x.classList.toggle('active',x===b));renderVoices()});
$('genderFilter').onchange=e=>{genderFilter=e.target.value;renderVoices()};
$('manageModels').onclick=()=>{if(running){msg('Wait until generation finishes.');return}showDialog('<h2>Voice model downloads</h2><p>Neural models are downloaded from Hugging Face and cached in this browser, where supported. The original 18 female Nepali speakers share one model; Diwas uses a separate 114 MB male model. Removing models frees browser storage but requires a new download next time.</p><button class="outline delete" id="clearModels">Clear cached models</button>')};
$('help').onclick=()=>showDialog('<h2>How to create audio</h2><p>Paste a script or import a text file. Select a voice and narration mode. For two speakers, begin each turn with [A] or [B]. Add headings with # to create chapters.</p><p>Neural voices run in your browser. The initial model and runtime downloads can take time. Use a recent Chrome or Edge browser and keep the tab open. Long audio needs memory and processing time. If a model download fails, check your connection and retry.</p><p>Save the finished MP3, WAV or chapter ZIP. Your files are stored only on this device, and may be removed if you clear site data.</p>');
$('credits').onclick=()=>showDialog('<h2>Privacy &amp; model credits</h2><p>AudioStory uses local neural speech synthesis with Piper, ONNX Runtime Web and the Piper phonemizer. Voice model files are downloaded from Hugging Face; your script is not sent to the model provider. Browser storage contains drafts, voice models and recordings. No account or paid API is required.</p><p>Voice models: <a href="https://huggingface.co/rhasspy/piper-voices" target="_blank" rel="noopener">Piper voices</a>. Nepali female speakers: Google OpenSLR 43, CC BY-SA 4.0. Female display names are aliases, not actual speaker identities. Male Nepali: <a href="https://huggingface.co/diwass/nepali-english-codemixed-vits" target="_blank" rel="noopener">Nepali-English Code-Mixed VITS</a> by Diwas Shrestha, Aagav Ojha and Aabartan Man Karmacharya, Tribhuvan University (CC BY-SA 4.0). Voice contributor Diwas Shrestha consented to research and education; use only for those purposes. Do not represent generated speech as a real recording. This model reads Devanagari; unknown English words must be written in Devanagari. Hindi Pratham and Priyamvada: AI4Bharat Indic corpus, CC BY-NC-SA 4.0. Hindi voices are provided for non-commercial use. See the respective model cards for English voice terms. Do not use generated speech for impersonation or deception. Upload only background audio you have permission to use.</p><p>Runtime: <a href="https://github.com/diffusion-studio/piper-wasm" target="_blank" rel="noopener">Piper WebAssembly source/build</a>, <a href="https://github.com/microsoft/onnxruntime" target="_blank" rel="noopener">ONNX Runtime source</a>, <a href="https://github.com/shijinyu/lamejs" target="_blank" rel="noopener">LAME MP3 encoder</a> and <a href="https://github.com/101arrowz/fflate" target="_blank" rel="noopener">fflate</a>.</p>');
$('closeDialog').onclick=()=>$('dialog').close();
$('theme').onclick=()=>{document.body.classList.toggle('light');localStorage.setItem('audiostory-theme',document.body.classList.contains('light')?'light':'dark');$('theme').textContent=document.body.classList.contains('light')?'☾':'☀'};
fillVoices($('voiceA'));fillVoices($('voiceB'));$('voiceA').value='ne-male';$('voiceB').value='ne-0';$('mode').value='single';restoreDraft();
if(!voiceById($('voiceA').value))$('voiceA').value='ne-0';if(!voiceById($('voiceB').value))$('voiceB').value='ne-4';
for(const id of fields)$(id).addEventListener('input',()=>{refresh();saveDraft();$('plan').hidden=true});
for(const id of ['chapters','normalize'])$(id).onchange=()=>{refresh();saveDraft();$('plan').hidden=true};
if(localStorage.getItem('audiostory-theme')==='light'){document.body.classList.add('light');$('theme').textContent='☾'}
refresh();refreshLibrary();
