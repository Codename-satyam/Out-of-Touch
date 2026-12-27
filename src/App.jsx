import { useEffect, useRef, useState } from 'react'
import { layout, render } from './engine/portraitEngine'
import { animate } from './engine/animate'

const SAMPLE='kindness,beautiful,laughter,memories,sunshine,dreamer,strength,gentle,curious,adventure,warmth,courage,forever,inspiration,happiness,wonder'
const toWords=t=>t.split(/[,\n]/).map(w=>w.trim()).filter(Boolean).map(text=>({id:crypto.randomUUID(),text,weight:3}))
const DEFAULTS={mode:'glow',fg:'#ffffff',bg:'#050507',color:true,glow:true,removeBg:true,font:'Inter',density:.9,minSize:5,maxSize:28,spacing:0,sharpen:.8,fade:.5,contrast:1.15,brightness:0,faceDetail:.85,zoom:1,cropX:.5,cropY:.5,seed:7}
const MODES={glow:['#ffffff','#050507',true,true],paper:['#111111','#f6f4ee',true,false],classic:['#111111','#ffffff'],inverted:['#ffffff','#111111'],editorial:['#2e2d2b','#f3f2ee'],custom:null}
const look=m=>{const c=MODES[m];return{mode:m,color:!!c?.[2],glow:!!c?.[3],...(c&&{fg:c[0],bg:c[1]})}}
const SLIDERS=[['density','Density',0,1,.05],['minSize','Smallest text',4,14,1],['maxSize','Largest text',12,90,1],['sharpen','Fine detail',0,2,.1],['fade','Background fade',0,1,.05],['spacing','Word spacing',0,8,1],['contrast','Contrast',.6,2,.05],['brightness','Brightness',-.3,.3,.02],['faceDetail','Face detail',0,1,.05],['zoom','Crop zoom',1,3,.05],['cropX','Crop left/right',0,1,.01],['cropY','Crop up/down',0,1,.01]]

function demo(){
  const c=document.createElement('canvas');c.width=720;c.height=900
  const x=c.getContext('2d')
  const oval=(cx,cy,rx,ry,f)=>{x.fillStyle=f;x.beginPath();x.ellipse(cx,cy,rx,ry,0,0,7);x.fill()}
  x.fillStyle='#e9e9e9';x.fillRect(0,0,720,900)
  oval(360,900,310,200,'#333');oval(360,390,245,300,'#222');x.fillStyle='#999';x.fillRect(295,560,130,170)
  const g=x.createRadialGradient(310,350,40,360,420,260);g.addColorStop(0,'#ddd');g.addColorStop(1,'#888')
  oval(360,420,180,235,g);oval(350,215,210,90,'#222')
  for(const e of[285,435]){oval(e,355,52,10,'#333');oval(e,395,34,16,'#eee');oval(e,395,15,15,'#111')}
  oval(372,480,22,45,'#999');oval(360,515,38,12,'#666');oval(360,570,72,19,'#444')
  return c
}

export default function App(){
  const[img,setImg]=useState(null),[preview,setPreview]=useState(''),[words,setWords]=useState([]),[draft,setDraft]=useState('')
  const[s,setS]=useState(DEFAULTS),[art,setArt]=useState(null),[progress,setProgress]=useState(1),[error,setError]=useState('')
  const[view,setView]=useState(0),[out,setOut]=useState({scale:2,transparent:false,padding:0})
  const[panel,setPanel]=useState(true),player=useRef()
  const canvas=useRef(),stage=useRef(),file=useRef()
  const set=(k,v)=>setS(p=>({...p,[k]:v}))

  async function load(f){
    if(!f)return
    if(!/image\/(jpeg|png|webp)/.test(f.type))return setError('Choose a JPG, PNG or WebP image.')
    try{const b=await createImageBitmap(f,{imageOrientation:'from-image'});setImg(b);setPreview(URL.createObjectURL(f));setError('')}
    catch{setError('That image could not be read. Try another file.')}
  }
  const add=()=>{setWords(w=>[...w,...toWords(draft)]);setDraft('')}
  const edit=(id,p)=>setWords(w=>w.map(i=>i.id===id?{...i,...p}:i))
  const useDemo=()=>{const c=demo();setImg(c);setPreview(c.toDataURL());if(!words.length)setWords(toWords(SAMPLE))}

  useEffect(()=>{
    const list=words.filter(w=>w.text.trim())
    if(!img||!list.length){setArt(null);setProgress(1);return}
    const ac=new AbortController()
    const t=setTimeout(async()=>{
      try{setProgress(0);const a=await layout(img,list,s,ac.signal,setProgress);if(a){setArt({...a,style:s});setError('')}}
      catch(e){console.error(e);setError('Generation failed. Try a different photo.');setProgress(1)}
    },350)
    return()=>{clearTimeout(t);ac.abort()}
  },[img,words,s])
  useEffect(()=>{if(!art)return;const p=animate(canvas.current,art,art.style);player.current=p;return()=>p.stop()},[art])
  useEffect(()=>{
    const key=e=>{if(e.ctrlKey||e.metaKey||e.target.matches('input,textarea,select'))return
      const k=e.key.toLowerCase()
      if(k==='t')setS(p=>({...p,...look(p.mode==='glow'?'paper':'glow')}))
      if(k==='r')player.current?.replay()
      if(k==='h')setPanel(v=>!v)
      if(k==='s'&&art)canvas.current.toBlob(b=>{const l=document.createElement('a');l.href=URL.createObjectURL(b);l.download='words-frame.png';l.click()})}
    addEventListener('keydown',key);return()=>removeEventListener('keydown',key)
  },[art])

  const download=()=>{
    const c=document.createElement('canvas');render(c,art,art.style,out)
    c.toBlob(b=>{if(!b)return setError('Export is too large for this browser. Try a smaller scale.')
      const a=document.createElement('a');a.href=URL.createObjectURL(b);a.download='words-of-you.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)})
  }
  const pan=e=>{if(e.buttons===1){stage.current.scrollLeft-=e.movementX;stage.current.scrollTop-=e.movementY}}

  return <>
    <header><h1>Words of You</h1><p>Add a photo, add your words, and see a living portrait written in them.</p></header>
    <main className={panel?'':'wide'}>
      <aside>
        <h2>Photo</h2>
        <button className="drop" onClick={()=>file.current.click()} onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();load(e.dataTransfer.files[0])}}>
          {preview?<img src={preview} alt="Your upload"/>:'Drop a photo here or browse'}</button>
        <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={e=>{load(e.target.files[0]);e.target.value=''}}/>
        <button onClick={useDemo}>Try the demo</button>{img&&<button onClick={()=>{setImg(null);setPreview('')}}>Remove photo</button>}
        <h2>Words</h2>
        <textarea rows="3" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="Separate with commas or new lines" aria-label="New words"/>
        <button onClick={add} disabled={!draft.trim()}>Add words</button><button onClick={()=>setWords(toWords(SAMPLE))}>Use sample words</button>
        <ul>{words.map(w=><li key={w.id}>
          <input aria-label="Word" defaultValue={w.text} onBlur={e=>{const v=e.target.value.trim();v?edit(w.id,{text:v}):e.target.value=w.text}} onKeyDown={e=>e.key==='Enter'&&e.target.blur()}/>
          <input type="range" min="1" max="5" value={w.weight} title="Importance: how often and how large" aria-label={'Importance of '+w.text} onChange={e=>edit(w.id,{weight:+e.target.value})}/>
          <button aria-label={'Remove '+w.text} onClick={()=>setWords(l=>l.filter(i=>i.id!==w.id))}>×</button></li>)}</ul>
        <h2>Style</h2>
        <label>Mode<select value={s.mode} onChange={e=>{const m=e.target.value;setS(p=>({...p,...look(m)}))}}>{Object.keys(MODES).map(m=><option key={m}>{m}</option>)}</select></label>
        {s.mode==='custom'&&<><label>Text colour<input type="color" value={s.fg} onChange={e=>set('fg',e.target.value)}/></label><label>Background<input type="color" value={s.bg} onChange={e=>set('bg',e.target.value)}/></label></>}
        <label>Font<select value={s.font} onChange={e=>set('font',e.target.value)}>{['Inter','Fraunces','Georgia','Courier New'].map(f=><option key={f}>{f}</option>)}</select></label>
        {SLIDERS.map(([k,n,a,b,st])=><label key={k}>{n}<input type="range" min={a} max={b} step={st} value={s[k]} onChange={e=>set(k,+e.target.value)}/></label>)}
        <label>Remove plain background<input type="checkbox" checked={s.removeBg} onChange={e=>set('removeBg',e.target.checked)}/></label>
        <label>Seed<input type="number" value={s.seed} onChange={e=>set('seed',+e.target.value||0)}/></label>
        <button onClick={()=>set('seed',Math.random()*1e6|0)}>Regenerate</button><button onClick={()=>setS(DEFAULTS)}>Reset settings</button>
        <h2>Export</h2>
        <label>Size<select value={out.scale} onChange={e=>setOut({...out,scale:+e.target.value})}><option value="1">1x</option><option value="2">2x</option><option value="4">4x</option></select></label>
        <label>Padding<input type="range" min="0" max="120" value={out.padding} onChange={e=>setOut({...out,padding:+e.target.value})}/></label>
        <label>Transparent<input type="checkbox" checked={out.transparent} onChange={e=>setOut({...out,transparent:e.target.checked})}/></label>
        <button className="primary" disabled={!art||progress<1} onClick={download}>Export PNG</button>
      </aside>
      <section style={{background:s.bg,color:s.fg}}>
        <div className="bar"><button onClick={()=>setPanel(!panel)}>{panel?'Hide controls':'Show controls'}</button><button onClick={()=>player.current?.replay()}>Replay</button><button onClick={()=>setView(0)}>Fit to screen</button>
          <input type="range" min=".25" max="4" step=".05" value={view||1} aria-label="Zoom" onChange={e=>setView(+e.target.value)}/>
          {progress<1&&<progress value={progress}/>}{error&&<span role="alert">{error}</span>}</div>
        <div className="stage" ref={stage} onPointerMove={pan}>
          {!art&&<p>{!img?'Upload a photo or try the demo.':!words.length?'Add a few words to begin.':'Writing your portrait…'}</p>}
          <canvas ref={canvas} hidden={!art} style={view&&art?{width:art.W*view}:{maxWidth:'100%',maxHeight:'100%'}}/>
        </div>
      </section>
    </main>
  </>
}
