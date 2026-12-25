// Grapheme input for diwass/nepali-english-codemixed-vits (CC BY-SA 4.0).
// Symbol order matches the released model's text/symbols.py. The original
// training and inference code and its credits are linked in the README.
const symbols = Array.from('_ !(),.:;?ँंःअआइईउऊऋएऐओऔकखगघङचछजझञटठडढणतथदधनपफबभमयरलवशषसहािीुूृेैोौ्ॠ‌‍');
const ids = new Map(symbols.map((s,i)=>[s,i]));
const digits = ['शून्य','एक','दुई','तीन','चार','पाँच','छ','सात','आठ','नौ'];
const terms = {ai:'ए आई',tts:'टी टी एस',python:'पाइथन',programming:'प्रोग्रामिङ',studio:'स्टुडियो',javascript:'जाभास्क्रिप्ट',sql:'एस क्यू एल',api:'ए पी आई',html:'एच टी एम एल',cpu:'सी पी यू',gpu:'जी पी यू',ram:'र्‍याम',mp3:'एम पी थ्री',wav:'वेभ',onnx:'ओ एन एन एक्स',chatgpt:'च्याट जी पी टी'};
export function maleIds(text,dict={}){
 const missing=new Set();
 let clean=text.normalize('NFC').replace(/[’‘]/gu,"'").replace(/[“”]/gu,'"').replace(/[—–…]/gu,' ').replace(/[A-Za-z]+(?:'[A-Za-z]+)*/g,w=>{
  const k=w.toLowerCase();const found=Object.hasOwn(terms,k)?terms[k]:Object.hasOwn(dict,k)?dict[k]:null;
  if(found)return found;missing.add(w);return w;
 });
 if(missing.size)throw Error('Diwas: write these English words in Devanagari: '+[...missing].slice(0,8).join(', ')+'.');
 clean=clean.replace(/[0-9०-९]/gu,c=>' '+digits[c.charCodeAt(0)-(c<='9'?48:0x966)]+' ')
 .replace(/[!? ,।॥"'()[\]{}+*/=<>@#$%^&_~`|\\-]/gu,' ').replace(/\s+/gu,' ').trim();
 const invalid=[...new Set(Array.from(clean).filter(c=>!ids.has(c)))];
 if(invalid.length)throw Error('Diwas: unsupported characters: '+invalid.slice(0,8).join(' ')+'. Use Nepali Devanagari text.');
 if(!clean)throw Error('No pronounceable text in this clip.');
 return [0,...Array.from(clean).flatMap(c=>[ids.get(c),0])];
}
