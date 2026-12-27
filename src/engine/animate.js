import { render } from './portraitEngine'
// Draws the laid-out words as a living portrait. Each word is pre-rendered once as a sprite.
export function animate(canvas,art,s){
  const K=Math.min(devicePixelRatio||1,1.5),{W,H}=art,glowing=s.glow
  canvas.width=W*K;canvas.height=H*K
  const x=canvas.getContext('2d')
  const soft=document.createElement('canvas');soft.width=W/6;soft.height=H/6
  const sx=soft.getContext('2d')
  const still=matchMedia('(prefers-reduced-motion: reduce)').matches
  // words never overlap, so each one is simply a rectangle of this master image
  const master=document.createElement('canvas');render(master,art,s,{scale:K,transparent:true})
  const sprites=art.placed.map(p=>{
    const cx=p.x+p.w/2,cy=p.top+p.h/2
    return{p,cx,cy,delay:Math.hypot(cx/W-.5,cy/H-.42)*3+p.v*.5,face:((cx/W-.5)/.3)**2+((cy/H-.45)/.3)**2<1}
  })
  let id,start=performance.now(),mouse=null,waves=[]
  const at=e=>{const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height}}
  const move=e=>{mouse=at(e)},leave=()=>{mouse=null},down=e=>waves.push({...at(e),t:performance.now()})
  canvas.addEventListener('pointermove',move);canvas.addEventListener('pointerleave',leave);canvas.addEventListener('pointerdown',down)
  function frame(now){
    const t=still?99:(now-start)/1000
    x.globalCompositeOperation='source-over';x.globalAlpha=1;x.fillStyle=s.bg;x.fillRect(0,0,canvas.width,canvas.height)
    waves=waves.filter(w=>now-w.t<1500)
    for(const o of sprites){
      const k=Math.min(1,Math.max(0,(t-o.delay)/.7));if(!k)continue
      let dx=0,dy=(1-k)*14,a=o.p.alpha*k
      if(!still){
        if(o.cy>H*.72){const b=Math.sin(t*1.5)*(o.cy/H-.72)*14;dy-=b;dx+=(o.cx/W-.5)*b*.6}
        else if(!o.face&&o.p.v>.55)dx+=Math.sin(t*2+o.cy*.03+o.p.v*6)*2.5*(1-o.cy/H)
        if(mouse){const mx=o.cx-mouse.x,my=o.cy-mouse.y,d=Math.hypot(mx,my)
          if(d<110){const f=1-d/110;dx+=mx/(d||1)*f*9;dy+=my/(d||1)*f*9;a=Math.min(1,a+f*.4)}}
        for(const w of waves){const mx=o.cx-w.x,my=o.cy-w.y,d=Math.hypot(mx,my),age=(now-w.t)/1500,gap=Math.abs(d-age*700)
          if(gap<40){const f=(1-gap/40)*(1-age)*14;dx+=mx/(d||1)*f;dy+=my/(d||1)*f}}
      }
      x.globalAlpha=Math.min(1,k*(a/(o.p.alpha*k||1)))
      const{x:px,top,w,h}=o.p
      x.drawImage(master,px*K,top*K,w*K,h*K,(px+dx)*K,(top+dy)*K,w*K,h*K)
    }
    if(glowing){
      sx.clearRect(0,0,soft.width,soft.height);sx.drawImage(canvas,0,0,soft.width,soft.height)
      x.globalCompositeOperation='lighter';x.globalAlpha=.18;x.drawImage(soft,0,0,canvas.width,canvas.height)
    }
    if(!still)id=requestAnimationFrame(frame)
  }
  id=requestAnimationFrame(frame)
  return{replay(){start=performance.now();if(still)id=requestAnimationFrame(frame)},
    stop(){cancelAnimationFrame(id);canvas.removeEventListener('pointermove',move);canvas.removeEventListener('pointerleave',leave);canvas.removeEventListener('pointerdown',down)}}
}
