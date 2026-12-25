/* Local neural voice catalogue and narration planner. */
const HF = 'https://huggingface.co/rhasspy/piper-voices/resolve/';
const old = '2525f22960f62209936f0ae3cce3ffe7b2c18f1f/';
const hindi = '5b44ec7bab7c5822cfec48fbd5aa99db71a823d6/';
const maleBase = 'https://huggingface.co/diwass/nepali-english-codemixed-vits/resolve/b99ff45f4ce4ff1e119efcd5e923a572dd509c6a/';
const models = {
 neMale:{url:maleBase+'model.onnx',dictionary:maleBase+'word_to_devanagari_dict.json',size:114,label:'Diwas Nepali male',engine:'grapheme-vits'},
 ne: { url: HF+old+'ne/ne_NP/google/medium/ne_NP-google-medium.onnx', size: 77, label:'Nepali multi-speaker' },
 enMale:{url:HF+old+'en/en_US/ryan/medium/en_US-ryan-medium.onnx',size:63,label:'Ryan'},
 enFemale:{url:HF+old+'en/en_US/lessac/medium/en_US-lessac-medium.onnx',size:63,label:'Lessac'},
 hiMale:{url:HF+hindi+'hi/hi_IN/pratham/medium/hi_IN-pratham-medium.onnx',size:64,label:'Pratham'},
 hiFemale:{url:HF+hindi+'hi/hi_IN/priyamvada/medium/hi_IN-priyamvada-medium.onnx',size:64,label:'Priyamvada'}
};
const nepaliNames=['Aasha','Anjali','Bimala','Dipika','Gita','Ishani','Kamala','Laxmi','Maya','Nisha','Prabha','Puja','Rachana','Renu','Sabina','Sita','Sunita','Tara'];
export const VOICES = [
 {id:'ne-male',name:'Diwas',lang:'ne',language:'नेपाली · Nepali',gender:'Male',speaker:0,model:models.neMale,description:'Genuine male VITS · research and education only; write English words in Devanagari for best results',sample:'नमस्कार। आज हामी पाइथनको यात्रा र कृत्रिम बुद्धिमत्ताको संसारबारे कुरा गर्नेछौँ।'},
 ...nepaliNames.map((name,i)=>({id:'ne-'+i,name,lang:'ne',language:'नेपाली · Nepali',gender:'Female',speaker:i,model:models.ne,description:'Nepali neural voice · display alias '+String(i+1).padStart(2,'0')})),
 {id:'en-m',name:'Ryan',lang:'en',language:'English · US',gender:'Male',speaker:0,model:models.enMale,description:'Clear, American English'},
 {id:'en-f',name:'Lessac',lang:'en',language:'English · US',gender:'Female',speaker:0,model:models.enFemale,description:'Natural, American English'},
 {id:'hi-m',name:'Pratham',lang:'hi',language:'हिन्दी · Hindi',gender:'Male',speaker:0,model:models.hiMale,description:'Hindi neural voice'},
 {id:'hi-f',name:'Priyamvada',lang:'hi',language:'हिन्दी · Hindi',gender:'Female',speaker:0,model:models.hiFemale,description:'Hindi neural voice'},
];
export const voiceById = id => VOICES.find(v=>v.id===id);
export const SAMPLE_LINES = {
 ne:'नमस्कार। आज हामी पाइथनको यात्रा र कृत्रिम बुद्धिमत्ताको संसारबारे कुरा गर्नेछौँ।',
 en:'Welcome to AudioStory Studio. Turn your ideas into a story worth listening to.',
 hi:'नमस्कार। आज हम प्रोग्रामिंग और कृत्रिम बुद्धिमत्ता की दुनिया में एक यात्रा करेंगे।'
};
export function splitText(text,max=350){
 const ret=[];let remaining=text.trim();
 while(remaining.length>max){
  const window=remaining.slice(0,max);
  const end=[...window.matchAll(/[।.!?\n](?=\s|$)/gu)].at(-1)?.index;
  let cut=end!==undefined&&end>max*.24?end+1:window.lastIndexOf(' ');
  if(cut<max*.18)cut=max;
  // Avoid cutting a UTF-16 surrogate pair.
  if(/[\uD800-\uDBFF]/.test(remaining[cut-1]))cut--;
  ret.push(remaining.slice(0,cut).trim());
  remaining=remaining.slice(cut).trim();
 }
 if(remaining)ret.push(remaining);
 return ret;
}
export function plan(text,mode="dialogue",auto=true){
 const heading=/^\s*(?:#{1,6}\s+(.+)|((?:Chapter|Part|अध्याय|भाग)\s+.+))\s*$/iu;
 const tag=/^\s*(?:\[([AB])\]|([AB]):)\s*/iu;
 const hasHead=text.split(/\r?\n/).some(l=>heading.test(l));
 let ch=1,title='Chapter 1',speaker='A',chars=0,buffer=[],paragraph=0;
 const out=[];
 function flush(){
   const raw=buffer.join('\n').trim();buffer=[];
   if(!raw)return;
   const sp=mode==='single'?'A':mode==='alternate'?(paragraph%2?'B':'A'):mode==='chapter'?(ch%2?'A':'B'):speaker;
   for(const part of splitText(raw)){
     if(auto&&!hasHead&&chars&&chars+part.length>4500){ch++;title='Chapter '+ch;chars=0;}
     const selected=mode==='chapter'?(ch%2?'A':'B'):sp;
     out.push({chapter:ch,title,speaker:selected,text:part});chars+=part.length;
   }
   paragraph++;
 }
 for(let line of text.split(/\r?\n/u)){
   const h=line.match(heading);
   if(auto&&h){flush();if(out.length)ch++;title=(h[1]||h[2]).trim();speaker='A';chars=0;buffer.push(title+(/[\u0900-\u097f]/u.test(title)?'।':'.'));continue}
   const t=line.match(tag);
   if(t){flush();speaker=(t[1]||t[2]).toUpperCase();line=line.slice(t[0].length)}
   if(!line.trim())flush();else buffer.push(line)
 }
 flush();return out;
}
export function chapterList(segments){
 const list=[];
 for(const s of segments){let c=list.at(-1);if(!c||c.number!==s.chapter){c={number:s.chapter,title:s.title,clips:0,chars:0};list.push(c);}c.clips++;c.chars+=s.text.length;}
 return list;
}
export function safeName(text){return text.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').slice(0,80)||'AudioStory';}
