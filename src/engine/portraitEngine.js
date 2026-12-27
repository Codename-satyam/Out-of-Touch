const BASE = 1600
function rng(a){return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t^=t+Math.imul(t^t>>>7,61|t);return((t^t>>>14)>>>0)/4294967296}}
const lumOf=h=>{const n=parseInt(h.slice(1),16);return(.299*(n>>16)+.587*(n>>8&255)+.114*(n&255))/255}

// Tone map: 1 = needs the most ink. Includes auto levels and edge strength.
export function analyse(img,s){
  const sw=img.width/s.zoom, sh=img.height/s.zoom
  const sx=(img.width-sw)*s.cropX, sy=(img.height-sh)*s.cropY
  const W=BASE, H=Math.round(BASE*sh/sw)
  const c=document.createElement('canvas');c.width=W;c.height=H
  const x=c.getContext('2d',{willReadFrequently:true})
  x.fillStyle='#fff';x.fillRect(0,0,W,H)
  x.drawImage(img,sx,sy,sw,sh,0,0,W,H)
  const pix=x.getImageData(0,0,W,H),d=pix.data
  // unsharp mask so eyes, lips and hair strands survive
  x.filter='blur(3px)';x.drawImage(c,0,0);x.filter='none'
  const soft=x.getImageData(0,0,W,H).data
  for(let i=0;i<d.length;i++)if(i%4<3)d[i]=d[i]+(d[i]-soft[i])*s.sharpen
  const L=new Float32Array(W*H), hist=new Array(256).fill(0)
  for(let i=0;i<W*H;i++){L[i]=.299*d[i*4]+.587*d[i*4+1]+.114*d[i*4+2];hist[L[i]|0]++}
  const pct=p=>{let n=0;for(let v=0;v<256;v++){n+=hist[v];if(n>=W*H*p)return v}return 255}
  const lo=pct(.02), range=Math.max(30,pct(.98)-lo)
  const lightInk=lumOf(s.fg)>lumOf(s.bg), tone=new Float32Array(W*H)
  for(let i=0;i<W*H;i++){
    let v=(L[i]-lo)/range
    v=(v-.5)*s.contrast+.5+s.brightness
    v=Math.min(1,Math.max(0,v))
    tone[i]=lightInk?v:1-v
  }
  // drop a plain backdrop: flood fill from the top and sides
  const bgL=(L[0]+L[W-1])/2,seen=new Uint8Array(W*H),q=[]
  for(let i=0;i<W;i++)q.push(i);for(let y=0;y<H;y++)q.push(y*W,y*W+W-1)
  while(q.length){const i=q.pop();if(i<0||i>=W*H||seen[i])continue;seen[i]=1
    if(Math.abs(L[i]-bgL)>18||(lightInk?bgL<128:bgL>230)&&!s.glow)continue
    if(s.removeBg){tone[i]=0;q.push(i-W,i+W);if(i%W)q.push(i-1);if(i%W<W-1)q.push(i+1)}}
  // integral images for fast mean and variance
  const S=new Float64Array((W+1)*(H+1)), Q=new Float64Array((W+1)*(H+1))
  for(let y=0;y<H;y++){let a=0,b=0;for(let X=0;X<W;X++){const v=tone[y*W+X];a+=v;b+=v*v
    const k=(y+1)*(W+1)+X+1;S[k]=S[k-W-1]+a;Q[k]=Q[k-W-1]+b}}
  let ink=null
  if(s.color){
    const out=new ImageData(new Uint8ClampedArray(d),W,H),o=out.data
    for(let i=0;i<o.length;i++)if(i%4<3)o[i]=s.glow?255*Math.pow(o[i]/255,.72)*1.08:o[i]*.72
    ink=document.createElement('canvas');ink.width=W;ink.height=H;ink.getContext('2d').putImageData(out,0,0)
  }
  return{W,H,tone,S,Q,d,ink}
}
function stats(m,x,y,w,h){
  const R=m.W+1,a=y*R+x,b=a+w,c=a+h*R,d=c+w,n=w*h
  const mean=(m.S[d]-m.S[b]-m.S[c]+m.S[a])/n
  return[mean,Math.sqrt(Math.max(0,(m.Q[d]-m.Q[b]-m.Q[c]+m.Q[a])/n-mean*mean))]
}

function tint(r,g,b,s){
  const l=.299*r+.587*g+.114*b,k=s.glow?Math.min(3,Math.max(1,150/(l+1))):.7
  return`rgb(${Math.min(255,r*k)|0},${Math.min(255,g*k)|0},${Math.min(255,b*k)|0})`
}

export async function layout(img,words,s,signal,onProgress){
  await document.fonts.load(`800 20px "${s.font}"`).catch(()=>{})
  const m=analyse(img,s),{W,H}=m,rand=rng(s.seed)
  const G=2,gw=Math.ceil(W/G),gh=Math.ceil(H/G),used=new Uint8Array(gw*gh)
  const x=document.createElement('canvas').getContext('2d')
  const total=words.reduce((a,w)=>a+w.weight,0), placed=[], LEVELS=12
  x.font=`800 100px "${s.font}", sans-serif`
  const dims=new Map(words.map(w=>{const t=x.measureText(w.text);return[w.text,[t.width/100,t.actualBoundingBoxAscent/100,t.actualBoundingBoxDescent/100]]}))
  let recent=[], tick=performance.now()
  const pick=()=>{let w;for(let t=0;t<6;t++){let r=rand()*total;w=words.find(i=>(r-=i.weight)<=0)||words[0];if(!recent.includes(w.text))break}
    recent=[w.text,...recent].slice(0,Math.min(4,words.length-1));return w}
  for(let l=0;l<LEVELS;l++){
    const t=l/(LEVELS-1), size=s.maxSize*Math.pow(s.minSize/s.maxSize,t)
    const step=Math.max(2.5,size*(.75-.35*s.density)), spots=[]
    for(let y=0;y<H;y+=step)for(let X=0;X<W;X+=step*1.5){
      const px=X+rand()*step,py=y+rand()*step
      if(px<W&&py<H)spots.push([px,py,m.tone[(py|0)*W+(px|0)]+rand()*.35])}
    spots.sort((a,b)=>b[2]-a[2])
    for(const[cx,cy]of spots){
      if(performance.now()-tick>24){await new Promise(requestAnimationFrame);tick=performance.now();onProgress((l+.5)/LEVELS)}
      if(signal.aborted)return null
      if(used[(cy/G|0)*gw+(cx/G|0)])continue
      // central face area gets smaller type
      const face=((cx/W-.5)/.3)**2+((cy/H-.45)/.3)**2<1
      if(face&&size>s.maxSize*(1-s.faceDetail*.75))continue
      const word=pick(), ci=((cy|0)*W+(cx|0))*4, edge=Math.min(1,.25+Math.min(cx,W-cx,H-cy)/60), fs=size*(1+(word.weight-3)*.06)
      const[dw,da,dd]=dims.get(word.text),asc=Math.ceil(da*fs),w=Math.ceil(dw*fs),h=asc+Math.ceil(dd*fs)
      const bx=Math.round(cx-w/2),by=Math.round(cy-h/2)
      if(w<1||h<1||bx<0||by<0||bx+w>W||by+h>H)continue
      const[mean,sd]=stats(m,bx,by,w,h)
      // large words only in flat, dark areas; small words follow contours
      if(mean<.03+(1-t)*.35+(1-s.density)*.1||sd>.07+t*t*.6)continue
      const g=s.spacing,x0=Math.max(0,(bx-g)/G|0),x1=Math.min(gw-1,(bx+w+g)/G|0),y0=Math.max(0,(by-g)/G|0),y1=Math.min(gh-1,(by+h+g)/G|0)
      let hit=false
      for(let j=y0;j<=y1&&!hit;j++)for(let i=x0;i<=x1;i++)if(used[j*gw+i]){hit=true;break}
      if(hit)continue
      for(let j=by/G|0;j<=Math.min(gh-1,(by+h)/G|0);j++)used.fill(1,j*gw+(bx/G|0),j*gw+Math.min(gw,((bx+w)/G|0)+1))
      placed.push({color:s.color?tint(m.d[ci],m.d[ci+1],m.d[ci+2],s):s.fg,text:word.text,x:bx,y:by+asc,size:fs,w,h,top:by,alpha:(m.ink?.6+mean*.4:Math.min(1,.12+Math.pow(mean,1.3)*1.05))*edge*(((cx/W-.5)/.4)**2+((cy/H-.55)/.55)**2>1?1-s.fade:1),weight:mean>.5?800:500,v:rand()})
    }
  }
  onProgress(1)
  return{W,H,placed,ink:m.ink}
}

export function render(canvas,art,s,{scale=1,transparent=false,padding=0}={}){
  canvas.width=Math.round((art.W+padding*2)*scale);canvas.height=Math.round((art.H+padding*2)*scale)
  const x=canvas.getContext('2d')
  x.scale(scale,scale);x.translate(padding,padding)
  for(const p of art.placed){
    x.fillStyle=p.color
    x.globalAlpha=p.alpha*(s.mode==='editorial'?.82+p.v*.18:1)
    x.font=`${p.weight} ${p.size}px "${s.font}", sans-serif`
    x.fillText(p.text,p.x,p.y)
  }
  x.globalAlpha=1
  // colour every letter from the photo pixels beneath it
  if(art.ink){x.globalCompositeOperation='source-in';x.drawImage(art.ink,0,0)}
  if(!transparent){x.setTransform(1,0,0,1,0,0);x.globalCompositeOperation='destination-over';x.fillStyle=s.bg;x.fillRect(0,0,canvas.width,canvas.height)}
  x.globalCompositeOperation='source-over'
}
