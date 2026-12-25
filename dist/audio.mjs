import {Mp3Encoder} from './assets/lamejs.mjs';
export const SR=22050;
export function wav(samples){
 const buffer=new ArrayBuffer(44+samples.length*2),v=new DataView(buffer);
 const str=(off,s)=>{for(let i=0;i<s.length;i++)v.setUint8(off+i,s.charCodeAt(i))};
 str(0,'RIFF');v.setUint32(4,buffer.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);
 v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,SR,true);v.setUint32(28,SR*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples.length*2,true);
 for(let i=0;i<samples.length;i++)v.setInt16(44+i*2,to16(samples[i]),true);
 return new Blob([buffer],{type:'audio/wav'});
}
function to16(n){return Math.max(-1,Math.min(1,n))*(n<0?32768:32767)}
export function mp3(samples){
 const encoder=new Mp3Encoder(1,SR,96),parts=[];
 const int=new Int16Array(1152);
 for(let offset=0;offset<samples.length;offset+=1152){
  const len=Math.min(1152,samples.length-offset);
  for(let i=0;i<len;i++)int[i]=to16(samples[offset+i]);
  const r=encoder.encodeBuffer(int.subarray(0,len));if(r.length)parts.push(new Uint8Array(r));
 }
 const tail=encoder.flush();if(tail.length)parts.push(new Uint8Array(tail));
 if(!parts.length)throw Error('MP3 encoding returned no data.');
 return new Blob(parts,{type:'audio/mpeg'});
}
export function join(parts,pauseMs=250,volume=1,normalize=true,music=null,level=.08){
 const gap=Math.round(SR*pauseMs/1000);
 const length=parts.reduce((n,p)=>n+p.length,0)+Math.max(0,parts.length-1)*gap;
 const output=new Float32Array(length);let at=0;
 for(let p of parts){
  let peak=0;for(let i=0;i<p.length;i++)peak=Math.max(peak,Math.abs(p[i]));
  const gain=volume*(normalize&&peak>0.01?Math.min(2,.85/peak):1);
  for(let i=0;i<p.length;i++)output[at+i]=p[i]*gain;
  at+=p.length+gap;
 }
 if(music?.length){const fade=Math.min(Math.round(SR*.4),Math.floor(length/2));for(let i=0;i<length;i++){const envelope=fade?Math.min(1,i/fade,(length-1-i)/fade):1;output[i]+=music[i%music.length]*level*envelope}}
 for(let i=0;i<length;i++)output[i]=Math.max(-1,Math.min(1,output[i]));
 return output;
}
