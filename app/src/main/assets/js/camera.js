/* Clin Camera · live WebGL effects on the camera feed.
 * 32 effects, intensity slider, front/back, timer, grid, pinch zoom, swipe to change effect, hold "orig" to compare.
 * Photos are saved to Pictures/ClinCamera through the native bridge. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const P = window.ClinPhone, NT = window.Native;
  const IC = {
    x: '<path d="M6 6l12 12M18 6L6 18"/>', grid: '<rect x="3" y="3" width="18" height="18" rx="2"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/>',
    timer: '<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2.5 2M9.5 2.5h5"/>', flip: '<path d="M3 8a8 8 0 0 1 14-3l2 2M21 16a8 8 0 0 1-14 3l-2-2"/><path d="M19 3v4h-4M5 21v-4h4"/>',
    img: '<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="9" cy="9" r="1.6"/><path d="M21 16l-5-5-9 9"/>', cam: '<path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2z"/><circle cx="12" cy="13" r="4"/>'
  };
  const svg = k => '<svg class="ic" viewBox="0 0 24 24" stroke-linecap="round" stroke-linejoin="round">' + IC[k] + '</svg>';

  /* [shader id, name, group, default intensity, swatch gradient] */
  const FX = [
    [0, 'Normal', 'Color', 1, 'linear-gradient(135deg,#9aa4b2,#e9edf2)'],
    [1, 'Mono', 'Color', 1, 'linear-gradient(135deg,#222,#ddd)'],
    [2, 'Noir', 'Color', 1, 'linear-gradient(135deg,#000,#777)'],
    [5, 'Warm', 'Color', 1, 'linear-gradient(135deg,#ff9a3c,#ffd9a0)'],
    [6, 'Cool', 'Color', 1, 'linear-gradient(135deg,#2f6bff,#a8e4ff)'],
    [7, 'Vivid', 'Color', 1, 'linear-gradient(135deg,#ff2d75,#ffd500,#00d4aa)'],
    [22, 'Duotone', 'Color', 1, 'linear-gradient(135deg,#1a1163,#ff7eb3)'],
    [30, 'Cyber', 'Color', 1, 'linear-gradient(135deg,#ff00c8,#00e5ff)'],
    [31, 'Golden', 'Color', 1, 'linear-gradient(135deg,#ff9d00,#fff1a8)'],
    [3, 'Sepia', 'Retro', 1, 'linear-gradient(135deg,#6b4423,#e8c99b)'],
    [4, 'Vintage', 'Retro', 1, 'linear-gradient(135deg,#8c6a4a,#e6d3a3,#6f8f86)'],
    [8, 'Fade', 'Retro', 1, 'linear-gradient(135deg,#b9b2a6,#f1ece2)'],
    [28, 'Old film', 'Retro', 1, 'linear-gradient(135deg,#3b3326,#cfc3a6)'],
    [10, 'Poster', 'Art', 1, 'linear-gradient(135deg,#e63946,#f1fa8c,#1d3557)'],
    [11, 'Comic', 'Art', 1, 'linear-gradient(135deg,#111,#ffd23f,#ee4266)'],
    [12, 'Sketch', 'Art', 1, 'linear-gradient(135deg,#fafafa,#8a8a8a)'],
    [13, 'Neon', 'Art', 1, 'linear-gradient(135deg,#050510,#00ffd0,#7a5cff)'],
    [14, 'Emboss', 'Art', 1, 'linear-gradient(135deg,#777,#ccc)'],
    [16, 'Halftone', 'Art', 1, 'radial-gradient(circle,#111 28%,#f2efe6 30%)'],
    [17, 'VHS', 'Glitch', 1, 'linear-gradient(135deg,#ff3b6b,#2a2a6e,#3bffe0)'],
    [18, 'Glitch', 'Glitch', .8, 'linear-gradient(135deg,#00ffd5,#ff0055,#111)'],
    [19, 'RGB split', 'Glitch', .8, 'linear-gradient(90deg,#f00,#0f0,#00f)'],
    [23, 'Mirror', 'Warp', .6, 'linear-gradient(90deg,#4a90e2,#fff 50%,#4a90e2)'],
    [24, 'Kaleido', 'Warp', .6, 'conic-gradient(#ff5e62,#ff9966,#f9d423,#38ef7d,#2193b0,#a044ff,#ff5e62)'],
    [25, 'Fisheye', 'Warp', .6, 'radial-gradient(circle,#fff 10%,#5aa9ff 60%,#123)'],
    [26, 'Swirl', 'Warp', .6, 'conic-gradient(#222,#fff,#222)'],
    [27, 'Wave', 'Warp', .6, 'repeating-linear-gradient(0deg,#3a7bd5,#3a7bd5 6px,#00d2ff 6px,#00d2ff 12px)'],
    [9, 'Dream', 'Fun', 1, 'linear-gradient(135deg,#ffc3e8,#c8b6ff,#bbf0ff)'],
    [15, 'Pixel', 'Fun', .5, 'linear-gradient(135deg,#6a4,#fc4 50%,#e55 50%)'],
    [20, 'Thermal', 'Fun', 1, 'linear-gradient(135deg,#00004d,#c000c0,#ff2200,#ffee00,#fff)'],
    [21, 'Night', 'Fun', 1, 'radial-gradient(circle,#4dff6a,#021a06)'],
    [29, 'Invert', 'Fun', 1, 'linear-gradient(135deg,#fff,#000)']
  ];
  const GROUPS = ['All', 'Color', 'Retro', 'Art', 'Glitch', 'Warp', 'Fun'];

  /* ---------------- shaders ---------------- */
  const VS = 'attribute vec2 p;varying vec2 vUv;uniform vec2 uCover;uniform float uMirror;void main(){vec2 u=p*.5+.5;u=(u-.5)*uCover+.5;if(uMirror>.5)u.x=1.-u.x;vUv=u;gl_Position=vec4(p,0.,1.);}';
  const FS = `precision mediump float;
varying vec2 vUv;uniform sampler2D uT;uniform vec2 uPx;uniform float uFx,uTime,uAmt;
bool is(float f,float n){return abs(f-n)<.5;}
float lum(vec3 c){return dot(c,vec3(.299,.587,.114));}
vec3 T(vec2 p){return texture2D(uT,clamp(p,0.,1.)).rgb;}
float hash(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
float edge(vec2 p){vec2 d=uPx*1.6;
 float a=lum(T(p+vec2(-d.x,-d.y))),b=lum(T(p+vec2(0.,-d.y))),c=lum(T(p+vec2(d.x,-d.y)));
 float e=lum(T(p+vec2(-d.x,0.))),g=lum(T(p+vec2(d.x,0.)));
 float h=lum(T(p+vec2(-d.x,d.y))),i=lum(T(p+vec2(0.,d.y))),j=lum(T(p+vec2(d.x,d.y)));
 float gx=-a-2.*e-h+c+2.*g+j,gy=-a-2.*b-c+h+2.*i+j;return length(vec2(gx,gy));}
void main(){
 vec2 uv=vUv;float f=uFx,a=uAmt;vec2 q=uv-.5;float r=length(q);bool geo=false;
 if(is(f,23.)){uv.x=uv.x>.5?1.-uv.x:uv.x;geo=true;}
 else if(is(f,24.)){float an=atan(q.y,q.x);float seg=6.2831853/(3.+floor(a*5.));an=abs(mod(an,seg)-seg*.5);uv=.5+r*vec2(cos(an),sin(an));geo=true;}
 else if(is(f,25.)){uv=.5+q*(.45+(.5+a)*r*1.6);geo=true;}
 else if(is(f,26.)){float an=max(0.,.62-r)*(2.+a*7.);uv=.5+vec2(cos(an)*q.x-sin(an)*q.y,sin(an)*q.x+cos(an)*q.y);geo=true;}
 else if(is(f,27.)){uv.x+=sin(uv.y*22.+uTime*3.)*.022*(.3+a);uv.y+=cos(uv.x*22.+uTime*2.)*.012*(.3+a);geo=true;}
 else if(is(f,15.)){vec2 g=uPx*(5.+a*22.);uv=(floor(uv/g)+.5)*g;geo=true;}
 else if(is(f,18.)){float t=floor(uTime*9.);float row=floor(uv.y*16.);float h=hash(vec2(row,t));if(h>.8)uv.x+=(hash(vec2(row,t+7.))-.5)*.16*(.3+a);geo=true;}
 vec3 c=T(uv);vec3 o=c;float l=lum(c);
 if(is(f,1.)){o=vec3(l);}
 else if(is(f,2.)){float g=smoothstep(.12,.88,l);g=pow(g,1.15)*1.08;o=vec3(g)*(1.-r*r*1.4);}
 else if(is(f,3.)){o=vec3(dot(c,vec3(.393,.769,.189)),dot(c,vec3(.349,.686,.168)),dot(c,vec3(.272,.534,.131)));}
 else if(is(f,4.)){o=c*vec3(1.06,.95,.8)+vec3(.04,.02,-.02);o=mix(vec3(lum(o)),o,.75);o=o*.88+.07;o*=1.-r*r*1.1;}
 else if(is(f,5.)){o=c*vec3(1.13,1.,.8)+vec3(.02,0.,-.02);}
 else if(is(f,6.)){o=c*vec3(.84,1.,1.16);}
 else if(is(f,7.)){o=mix(vec3(l),c,1.8);o=(o-.5)*1.15+.5;}
 else if(is(f,8.)){o=mix(c,vec3(l),.35)*.85+.13;}
 else if(is(f,9.)){vec3 s=vec3(0.);for(int i=0;i<8;i++){float an=float(i)*.785398;s+=T(uv+vec2(cos(an),sin(an))*uPx*10.);}s/=8.;o=1.-(1.-c)*(1.-s*.85);o*=vec3(1.04,.98,1.07);}
 else if(is(f,10.)){float lv=2.+floor(a*4.);o=floor(c*lv+.5)/lv;o=mix(vec3(lum(o)),o,1.3);}
 else if(is(f,11.)){vec3 p=floor(c*4.+.5)/4.;float e=edge(uv);o=mix(p*1.08,vec3(0.),step(.28,e));}
 else if(is(f,12.)){float e=edge(uv);float g=clamp(1.-e*4.,0.,1.);o=vec3(g)*(.62+.38*smoothstep(.1,.9,l))*vec3(.99,.98,.95);}
 else if(is(f,13.)){float e=edge(uv);vec3 hue=.5+.5*sin(uTime*1.2+vec3(0.,2.1,4.2)+uv.y*3.);o=hue*e*5.+c*.1;}
 else if(is(f,14.)){vec3 e=T(uv+uPx*1.5)-T(uv-uPx*1.5);o=vec3(.5+lum(e)*3.2);}
 else if(is(f,16.)){float s=5.+a*6.;vec2 g=uv/uPx/s;float an=.6;g=vec2(cos(an)*g.x-sin(an)*g.y,sin(an)*g.x+cos(an)*g.y);vec2 cell=fract(g)-.5;
   vec2 sp=(floor(g)+.5);sp=vec2(cos(-an)*sp.x-sin(-an)*sp.y,sin(-an)*sp.x+cos(-an)*sp.y)*s*uPx;vec3 cc=T(sp);float ll=lum(cc);
   float d=step(length(cell),.62*sqrt(1.-ll));o=mix(vec3(.97,.96,.92),cc*.75,d);}
 else if(is(f,17.)){float s=sin(uv.y*3.+uTime*2.)*.003;vec3 v=vec3(T(uv+vec2(.005+s,0.)).r,T(uv+vec2(s,0.)).g,T(uv-vec2(.005-s,0.)).b);
   float scan=.86+.14*sin(uv.y/uPx.y*3.14159);float band=smoothstep(.0,.04,abs(fract(uv.y*.9-uTime*.12)-.5)-.46);
   o=v*scan+(hash(uv*uTime)-.5)*.1+vec3(.05,0.,.07)*band;o=mix(vec3(lum(o)),o,.85);}
 else if(is(f,18.)){o=vec3(T(uv+vec2(.007,0.)).r,c.g,T(uv-vec2(.007,0.)).b);float h2=hash(vec2(floor(uv.y*16.),floor(uTime*9.)));if(h2>.94)o=1.-o;}
 else if(is(f,19.)){vec2 d=vec2(.016*(.3+a),0.);o=vec3(T(uv+d).r,c.g,T(uv-d).b);}
 else if(is(f,20.)){vec3 th=mix(vec3(0.,0.,.25),vec3(.6,0.,.6),smoothstep(0.,.3,l));th=mix(th,vec3(1.,.1,0.),smoothstep(.3,.55,l));th=mix(th,vec3(1.,.9,0.),smoothstep(.55,.8,l));o=mix(th,vec3(1.),smoothstep(.8,1.,l));}
 else if(is(f,21.)){float g=pow(l,.7)*1.7;o=vec3(.08,1.,.22)*g;o+=(hash(uv*uTime+1.)-.5)*.16;o*=.9+.1*sin(uv.y/uPx.y*3.14159);o*=1.-smoothstep(.34,.7,r);}
 else if(is(f,22.)){o=mix(vec3(.07,.04,.32),vec3(1.,.56,.72),smoothstep(.05,.95,l));}
 else if(is(f,28.)){vec3 m=vec3(l)*vec3(1.06,.98,.86);float n=hash(uv*uTime*5.+3.)-.5;float sc=step(.997,hash(vec2(floor(uv.x*220.),floor(uTime*12.))));
   o=m*(1.+.05*sin(uTime*40.))+n*.18+sc*.5;o*=1.-r*r*1.5;}
 else if(is(f,29.)){o=1.-c;}
 else if(is(f,30.)){o=c*vec3(.92,.8,1.28);o+=vec3(.25,0.,.3)*(1.-l)+vec3(0.,.2,.25)*l;o=(o-.5)*1.12+.5;}
 else if(is(f,31.)){o=c*vec3(1.2,1.05,.74)+vec3(.05,.02,0.);o+=max(l-.6,0.)*vec3(.5,.3,0.);}
 vec3 res=geo?o:mix(c,o,a);
 gl_FragColor=vec4(clamp(res,0.,1.),1.);
}`;

  /* ---------------- state ---------------- */
  const S = { fx: 0, amt: 1, group: 'All', facing: 'environment', timer: 0, grid: false, zoom: 1, cmp: false, last: null, mode: 'photo' };
  try { Object.assign(S, JSON.parse(localStorage.getItem('clin.cam') || '{}'), { cmp: false, zoom: 1, last: null, mode: 'photo' }); } catch (e) {}
  const save = () => { try { localStorage.setItem('clin.cam', JSON.stringify({ fx: S.fx, amt: S.amt, group: S.group, facing: S.facing, timer: S.timer, grid: S.grid })); } catch (e) {} };
  let rec = null, recChunks = [], recT = 0, recTick = null, micStream = null, built = false, gl = null, prog = null, tex = null, loc = {}, video = null, stream = null, raf = 0, t0 = 0, open = false, starting = false, cd = 0, cdT = null, polling = null, flat = null;
  const fxById = id => FX.find(x => x[0] === id) || FX[0];
  const toast = m => { const t = $('#cam-toast'); if (!t) return; t.textContent = m; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 1500); };
  const buzz = () => { try { NT && NT.haptic && NT.haptic(); } catch (e) {} };

  /* ---------------- UI ---------------- */
  function build() {
    const L = $('#acam');
    L.innerHTML =
      '<canvas id="cam-cv"></canvas><div class="cam-grid" id="cam-grid" hidden></div>' +
      '<div class="cam-top"><button class="cam-ic" data-close="acam" aria-label="Close">' + svg('x') + '</button>' +
      '<div class="cam-title"><b id="cam-fxn">Normal</b></div>' +
      '<button class="cam-ic" data-cam="grid" id="cam-bg" aria-label="Grid">' + svg('grid') + '</button>' +
      '<button class="cam-ic" data-cam="timer" aria-label="Timer">' + svg('timer') + '<i id="cam-tm"></i></button>' +
      '<button class="cam-ic" data-cam="flip" aria-label="Flip camera">' + svg('flip') + '</button></div>' +
      '<div class="cam-rec" id="cam-rec"><i></i><b id="cam-rt">0:00</b></div><div class="cam-count" id="cam-count"></div><div class="cam-toast" id="cam-toast"></div><div class="cam-flash" id="cam-flash"></div>' +
      '<div class="cam-bot"><div class="cam-amt"><span>Intensity</span><input type="range" id="cam-amt" min="0" max="100"></div>' +
      '<div class="cam-groups" id="cam-groups"></div><div class="cam-fx" id="cam-fx"></div>' +
      '<div class="cam-mode" id="cam-mode"><button data-cam="m-photo">Photo</button><button data-cam="m-video">Video</button></div><div class="cam-shut"><button class="cam-thumb" data-cam="gallery" id="cam-thumb" aria-label="Gallery">' + svg('img') + '</button>' +
      '<button class="cam-btn" data-cam="shot" id="cam-shot" aria-label="Shutter"><i></i></button>' +
      '<button class="cam-cmp" id="cam-cmp" aria-label="Hold to compare">hold<br>orig</button></div></div>' +
      '<div class="cam-perm" id="cam-perm">' + svg('cam') + '<p id="cam-pm">Allow camera access to start.</p><button data-cam="perm">Allow camera</button></div>';
    L.addEventListener('click', e => { const b = e.target.closest('[data-cam]'); if (b) act(b.dataset.cam); });
    $('#cam-groups').addEventListener('click', e => { const b = e.target.closest('[data-g]'); if (!b) return; S.group = b.dataset.g; save(); chips(); });
    $('#cam-fx').addEventListener('click', e => { const b = e.target.closest('[data-fx]'); if (b) pick(+b.dataset.fx); });
    const am = $('#cam-amt'); am.oninput = () => { S.amt = am.value / 100; save(); };
    const cm = $('#cam-cmp'); const on = v => { S.cmp = v; cm.classList.toggle('on', v); };
    cm.addEventListener('pointerdown', e => { e.preventDefault(); on(true); }); ['pointerup', 'pointercancel', 'pointerleave'].forEach(ev => cm.addEventListener(ev, () => on(false)));
    gestures($('#cam-cv'));
    chips(); syncUI();
  }
  function chips() {
    $('#cam-groups').innerHTML = GROUPS.map(g => '<button data-g="' + g + '"' + (g === S.group ? ' class="on"' : '') + '>' + g + '</button>').join('');
    $('#cam-fx').innerHTML = FX.filter(x => S.group === 'All' || x[2] === S.group).map(x =>
      '<button data-fx="' + x[0] + '"' + (x[0] === S.fx ? ' class="on"' : '') + '><span class="sw" style="background:' + x[4] + '"></span><b>' + x[1] + '</b></button>').join('');
    const on = $('#cam-fx .on'); if (on) setTimeout(() => { try { on.scrollIntoView({ inline: 'center', block: 'nearest' }); } catch (e) {} }, 30);
  }
  function syncUI() {
    $('#cam-fxn').textContent = fxById(S.fx)[1]; $('#cam-amt').value = Math.round(S.amt * 100);
    $('#cam-tm').textContent = S.timer ? S.timer + 's' : ''; $('#cam-bg').classList.toggle('on', S.grid); $('#cam-grid').hidden = !S.grid;
    const vid = S.mode === 'video'; $('#cam-shot').classList.toggle('vid', vid);
    document.querySelectorAll('#cam-mode button').forEach(b => b.classList.toggle('on', b.dataset.cam === 'm-' + S.mode));
    document.querySelectorAll('#cam-fx button').forEach(b => b.classList.toggle('on', +b.dataset.fx === S.fx));
  }
  function pick(id) {
    S.fx = id; S.amt = fxById(id)[3]; save(); syncUI(); buzz();
    const on = $('#cam-fx .on'); if (on) try { on.scrollIntoView({ inline: 'center', block: 'nearest', behavior: 'smooth' }); } catch (e) {}
  }
  function step(d) { const list = FX.filter(x => S.group === 'All' || x[2] === S.group); let i = list.findIndex(x => x[0] === S.fx); i = (i + d + list.length) % list.length; pick(list[i][0]); }
  function gestures(cv) {
    const pts = new Map(); let d0 = 0, z0 = 1, sx = 0, st = 0, moved = false;
    cv.addEventListener('pointerdown', e => { cv.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) { sx = e.clientX; st = Date.now(); moved = false; } if (pts.size === 2) { const [a, b] = [...pts.values()]; d0 = Math.hypot(a[0] - b[0], a[1] - b[1]); z0 = S.zoom; } });
    cv.addEventListener('pointermove', e => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && d0) { const [a, b] = [...pts.values()]; S.zoom = Math.max(1, Math.min(4, z0 * Math.hypot(a[0] - b[0], a[1] - b[1]) / d0)); moved = true; toast(S.zoom.toFixed(1) + '×'); } });
    const end = e => { const one = pts.size === 1; pts.delete(e.pointerId); if (one && !moved && Date.now() - st < 600) { const dx = e.clientX - sx; if (Math.abs(dx) > 60) step(dx < 0 ? 1 : -1); } if (!pts.size) d0 = 0; };
    cv.addEventListener('pointerup', end); cv.addEventListener('pointercancel', e => { pts.delete(e.pointerId); });
  }
  function act(k) {
    if (k === 'close') { const b = document.querySelector('#acam'); try { window.dispatchEvent(new CustomEvent('clin:close', { detail: 'acam' })); } catch (e) {} if (window.ClinClose) window.ClinClose('acam'); return; }
    if (k === 'grid') { S.grid = !S.grid; save(); syncUI(); }
    else if (k === 'timer') { S.timer = S.timer === 0 ? 3 : S.timer === 3 ? 10 : 0; save(); syncUI(); toast(S.timer ? 'Timer ' + S.timer + ' s' : 'Timer off'); }
    else if (k === 'flip') { S.facing = S.facing === 'environment' ? 'user' : 'environment'; save(); S.zoom = 1; startCam(true); }
    else if (k === 'm-photo' || k === 'm-video') { if (rec) return; S.mode = k.slice(2); save(); syncUI(); }
    else if (k === 'shot') shoot();
    else if (k === 'gallery') { try { const g = NT.getRoles().gallery; if (g) NT.launch(g); else toast('No gallery app found'); } catch (e) { toast('Saved photos are in Pictures/ClinCamera'); } }
    else if (k === 'perm') { askPerm(); }
  }

  /* ---------------- camera ---------------- */
  function showPerm(msg, btn) { const p = $('#cam-perm'); p.classList.add('show'); $('#cam-pm').textContent = msg; p.querySelector('button').style.display = btn === false ? 'none' : ''; }
  function hidePerm() { $('#cam-perm').classList.remove('show'); }
  function askPerm() {
    if (!P || P.has('camera')) { startCam(true); return; }
    try { P.ask('camera'); } catch (e) {}
    showPerm('Waiting for camera permission…', false);
    clearInterval(polling); let n = 0;
    polling = setInterval(() => { n++; if (P.has('camera')) { clearInterval(polling); startCam(true); } else if (n > 120 || !open) { clearInterval(polling); showPerm('Camera permission is off. Tap to open settings and allow it.'); } }, 500);
  }
  async function startCam(force) {
    if (starting && !force) return; starting = true; stopStream();
    try {
      if (P && !P.has('camera')) { starting = false; showPerm('Allow camera access to start.'); return; }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error('no camera api');
      stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: S.facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
      if (!open) { stopStream(); starting = false; return; }
      video = video || Object.assign(document.createElement('video'), { muted: true, playsInline: true });
      video.srcObject = stream; await video.play(); hidePerm();
      if (!raf) { t0 = performance.now(); raf = requestAnimationFrame(draw); }
    } catch (e) { showPerm('Could not open the camera (' + (e && e.name || 'error') + '). Check the permission and try again.'); }
    starting = false;
  }
  function stopStream() { if (stream) { stream.getTracks().forEach(t => t.stop()); stream = null; } }
  function stopAll() { if (rec) stopRec(); open = false; clearInterval(polling); clearInterval(cdT); cd = 0; $('#cam-count') && ($('#cam-count').textContent = ''); cancelAnimationFrame(raf); raf = 0; stopStream(); }

  /* ---------------- WebGL ---------------- */
  function initGL() {
    const cv = $('#cam-cv');
    gl = cv.getContext('webgl', { preserveDrawingBuffer: true, antialias: false, alpha: false }) || cv.getContext('experimental-webgl', { preserveDrawingBuffer: true });
    if (!gl) { flat = cv.getContext('2d'); return; }
    const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o; };
    prog = gl.createProgram(); gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog); gl.useProgram(prog);
    const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const p = gl.getAttribLocation(prog, 'p'); gl.enableVertexAttribArray(p); gl.vertexAttribPointer(p, 2, gl.FLOAT, false, 0, 0);
    ['uCover', 'uMirror', 'uT', 'uPx', 'uFx', 'uTime', 'uAmt'].forEach(n => { loc[n] = gl.getUniformLocation(prog, n); });
    tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  }
  function fit() {
    const cv = $('#cam-cv'), d = Math.min(2, window.devicePixelRatio || 1), w = Math.round(cv.clientWidth * d), h = Math.round(cv.clientHeight * d);
    const k = Math.min(1, 1600 / Math.max(w, h)); const W = Math.round(w * k), H = Math.round(h * k);
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
  }
  function draw(now) {
    raf = requestAnimationFrame(draw); if (!open || !video || video.readyState < 2) return;
    const cv = $('#cam-cv'); fit();
    const vw = video.videoWidth, vh = video.videoHeight; if (!vw) return;
    if (flat) { flat.drawImage(video, 0, 0, cv.width, cv.height); return; }
    gl.viewport(0, 0, cv.width, cv.height);
    const va = vw / vh, ca = cv.width / cv.height; let sx = 1, sy = 1; if (va > ca) sx = ca / va; else sy = va / ca;
    gl.bindTexture(gl.TEXTURE_2D, tex); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, video);
    gl.uniform2f(loc.uCover, sx / S.zoom, sy / S.zoom); gl.uniform1f(loc.uMirror, S.facing === 'user' ? 1 : 0);
    gl.uniform1i(loc.uT, 0); gl.uniform2f(loc.uPx, 1 / vw, 1 / vh);
    gl.uniform1f(loc.uFx, S.cmp ? 0 : S.fx); gl.uniform1f(loc.uTime, ((now - t0) / 1000) % 1000); gl.uniform1f(loc.uAmt, S.amt);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  /* ---------------- shutter ---------------- */
  function shoot() {
    if (rec) { stopRec(); return; }
    if (cd) { clearInterval(cdT); cd = 0; $('#cam-count').textContent = ''; return; }
    if (!S.timer) { go(); return; }
    cd = S.timer; $('#cam-count').textContent = cd;
    cdT = setInterval(() => { cd--; if (cd <= 0) { clearInterval(cdT); cd = 0; $('#cam-count').textContent = ''; go(); } else { $('#cam-count').textContent = cd; buzz(); } }, 1000);
  }
  const go = () => S.mode === 'video' ? startRec() : snap();
  function snap() {
    if (!video || video.readyState < 2) { toast('Camera not ready'); return; }
    const cv = $('#cam-cv'); draw(performance.now() + 0); raf && 0;
    const fl = $('#cam-flash'); fl.classList.remove('go'); void fl.offsetWidth; fl.classList.add('go'); buzz(); try { NT && NT.vibe && NT.vibe(25); } catch (e) {}
    const url = cv.toDataURL('image/jpeg', .92), d = new Date(), p2 = n => String(n).padStart(2, '0');
    const name = 'CLIN_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + '.jpg';
    let ok = false; try { ok = NT && NT.saveImage ? NT.saveImage(url.slice(url.indexOf(',') + 1), name) : false; } catch (e) {}
    const th = document.createElement('canvas'); th.width = 120; th.height = 120; const tc = th.getContext('2d'), m = Math.min(cv.width, cv.height);
    tc.drawImage(cv, (cv.width - m) / 2, (cv.height - m) / 2, m, m, 0, 0, 120, 120);
    const tb = $('#cam-thumb'); tb.style.backgroundImage = 'url(' + th.toDataURL('image/jpeg', .8) + ')'; tb.classList.add('has');
    toast(ok ? 'Saved · Pictures/ClinCamera' : 'Photo taken (could not save)');
  }

  /* ---------------- video ---------------- */
  const fmtT = n => Math.floor(n / 60) + ':' + String(n % 60).padStart(2, '0');
  async function startRec() {
    const cv = $('#cam-cv');
    if (!video || video.readyState < 2) { toast('Camera not ready'); return; }
    if (!window.MediaRecorder || !cv.captureStream) { toast('Video recording is not supported here'); return; }
    let out;
    try { out = cv.captureStream(30); } catch (e) { toast('Could not start recording'); return; }
    try {
      if (!P || P.has('mic')) { micStream = await navigator.mediaDevices.getUserMedia({ audio: true }); micStream.getAudioTracks().forEach(t => out.addTrack(t)); }
      else { try { P.ask('mic'); } catch (e) {} toast('Recording without sound (allow mic for audio)'); }
    } catch (e) { micStream = null; }
    const types = ['video/mp4;codecs=avc1', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm'];
    const mime = types.find(t => { try { return MediaRecorder.isTypeSupported(t); } catch (e) { return false; } }) || '';
    try { rec = new MediaRecorder(out, Object.assign({ videoBitsPerSecond: 6e6 }, mime ? { mimeType: mime } : {})); } catch (e) { rec = null; stopMic(); toast('Could not start recording'); return; }
    recChunks = []; recT = 0;
    rec.ondataavailable = e => { if (e.data && e.data.size) recChunks.push(e.data); };
    rec.onstop = () => finishRec(rec && rec.mimeType || mime || 'video/webm');
    rec.start(500);
    buzz(); try { NT && NT.vibe && NT.vibe(40); } catch (e) {}
    $('#acam').classList.add('recording'); $('#cam-rt').textContent = '0:00';
    recTick = setInterval(() => { recT++; $('#cam-rt').textContent = fmtT(recT); if (recT >= 600) stopRec(); }, 1000);
  }
  function stopMic() { if (micStream) { micStream.getTracks().forEach(t => t.stop()); micStream = null; } }
  function stopRec() { clearInterval(recTick); if (rec && rec.state !== 'inactive') { try { rec.stop(); } catch (e) { finishRec('video/webm'); } } }
  function finishRec(mime) {
    clearInterval(recTick); stopMic(); rec = null; const lay = $('#acam'); lay && lay.classList.remove('recording');
    const blob = new Blob(recChunks, { type: mime }); recChunks = [];
    if (!blob.size) { toast('Recording was empty'); return; }
    const ext = /mp4/.test(mime) ? 'mp4' : 'webm', d = new Date(), p2 = n => String(n).padStart(2, '0');
    const name = 'CLIN_' + d.getFullYear() + p2(d.getMonth() + 1) + p2(d.getDate()) + '_' + p2(d.getHours()) + p2(d.getMinutes()) + p2(d.getSeconds()) + '.' + ext;
    const fr = new FileReader();
    fr.onload = () => {
      let ok = false; const b64 = String(fr.result); const data = b64.slice(b64.indexOf(',') + 1);
      try { ok = NT && NT.saveVideo ? NT.saveVideo(data, name, ext === 'mp4' ? 'video/mp4' : 'video/webm') : false; } catch (e) {}
      const tb = $('#cam-thumb'); try { const th = document.createElement('canvas'); th.width = th.height = 120; const cv = $('#cam-cv'), m = Math.min(cv.width, cv.height); th.getContext('2d').drawImage(cv, (cv.width - m) / 2, (cv.height - m) / 2, m, m, 0, 0, 120, 120); tb.style.backgroundImage = 'url(' + th.toDataURL('image/jpeg', .8) + ')'; tb.classList.add('has'); } catch (e) {}
      toast(ok ? 'Video saved · Movies/ClinCamera (' + fmtT(recT) + ')' : 'Video recorded (could not save)');
    };
    fr.readAsDataURL(blob);
  }

  /* ---------------- lifecycle ---------------- */
  document.addEventListener('visibilitychange', () => { if (!open) return; if (document.hidden) { if (rec) stopRec(); cancelAnimationFrame(raf); raf = 0; stopStream(); } else startCam(true); });
  window.NCam = {
    render() {
      if (!built) { built = true; build(); try { initGL(); } catch (e) { gl = null; flat = $('#cam-cv').getContext('2d'); } }
      open = true; S.zoom = 1; syncUI(); chips();
      if (P && !P.has('camera')) askPerm(); else startCam(true);
    },
    leave() { stopAll(); },
    state: S, fx: FX
  };
})();
