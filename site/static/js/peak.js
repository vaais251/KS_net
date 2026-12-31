// The first thing on the home page: the logo, made of a real mountain. The photograph of Mitre Peak is lit again by a sun
// that people drag along the logo's arc, from first light to the stars. The sun really sets behind the ridge.
// It draws only when something changes, so it costs nothing while people read. Without WebGL the photograph simply stays.
const box = document.querySelector('[data-peak]'), $ = s => box.querySelector(s), img = $('.peak-photo'), canvas = $('canvas'), hold = $('.sun-hold'), inp = $('.sun-hold input'), knob = $('.sun-knob'), out = $('.sun-hold output');
const still = matchMedia('(prefers-reduced-motion: reduce)').matches, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t, ease = t => t * t * (3 - 2 * t);
const REST = .30, UP = .12, DOWN = .80, SET = .90;      // where the sun waits, leaves the ridge, comes back to it, and is gone

/* the hours: [position, sky above, sky near the ridge, light of the sky on the snow, light of the sun, stars] in linear colour */
const HOURS = [
  [0,   [.003, .030, .130], [.050, .190, .430], [.120, .280, .580], [0, 0, 0], .5],
  [.07, [.005, .050, .200], [.560, .230, .170], [.120, .260, .560], [2.4, .46, .10], .12],
  [.17, [.004, .070, .300], [.700, .430, .260], [.120, .270, .580], [3.1, 1.16, .36], 0],
  [.30, [.002, .082, .370], [.250, .560, .860], [.135, .290, .600], [2.75, 1.72, .92], 0],
  [.50, [.002, .080, .360], [.200, .540, .880], [.215, .365, .620], [1.75, 1.60, 1.38], 0],
  [.64, [.003, .075, .340], [.300, .540, .800], [.140, .280, .580], [2.60, 1.62, .84], 0],
  [.76, [.007, .048, .230], [.840, .400, .150], [.085, .180, .420], [3.30, 1.12, .27], 0],
  [.85, [.010, .026, .140], [.760, .180, .080], [.060, .105, .290], [2.90, .52, .12], .1],
  [.905, [.003, .011, .062], [.140, .070, .170], [.034, .062, .165], [.05, .05, .09], .6],
  [.95, [.0015, .006, .032], [.018, .050, .140], [.022, .046, .125], [.09, .14, .25], .92],
  [1,   [.0008, .004, .022], [.008, .032, .100], [.018, .040, .112], [.11, .17, .30], 1]];
const NAMES = [[.08, 'First light'], [.2, 'Sunrise'], [.42, 'Morning'], [.6, 'Midday'], [.72, 'Afternoon'], [.82, 'Golden hour'], [.91, 'Sunset'], [2, 'A night of stars']];
const at = v => { let i = 0; while (i < HOURS.length - 2 && v > HOURS[i + 1][0]) i++; const a = HOURS[i], b = HOURS[i + 1], t = ease(clamp((v - a[0]) / (b[0] - a[0]))); return [1, 2, 3, 4].map(k => a[k].map((x, j) => mix(x, b[k][j], t))).concat(mix(a[5], b[5], t)) };

const tall = () => W < 900 && !matchMedia('(max-height:500px)').matches;
let W = 1, H = 1, R = 100, cx = 0, cy = 0, floor = 0, rect = [0, 0, 1, 1];
function measure() { const b = box.getBoundingClientRect(), p = img.getBoundingClientRect(); W = b.width; H = b.height; rect = [p.left - b.left, p.top - b.top, p.width, p.height]; cx = rect[0] + rect[2] * .5375; const top = rect[1] + rect[3] * .3535; R = tall() ? Math.min(W * .37, 190) : matchMedia('(max-height:500px)').matches ? Math.min(W * .15, 116) : Math.min(W * .225, H * .36); cy = top + R * .40; floor = (tall() ? $('h1') : $('.trip')).getBoundingClientRect().top - b.top - R * .12 - 34; hold.style.setProperty('--ring', (R * .118).toFixed(1) + 'px') }
function sun(v) {      // on the arc, and below its ends straight down behind the ridge
  const t = clamp((v - UP) / (DOWN - UP)), a = Math.PI * (.9 - .8 * t); let x = cx + Math.cos(a) * R * .94, y = cy - Math.sin(a) * R * .94; const low = v < UP ? 1 - v / UP : v > DOWN ? clamp((v - DOWN) / (SET - DOWN)) : 0;
  if (low) { x += (v < UP ? 1 : -1) * R * .22 * low * low; y += low * R } return [x, y];
}

const off = (() => { try { return localStorage.ks3d == 'off' || !!navigator.connection?.saveData && localStorage.ks3d != 'on' } catch { return false } })();
const gl = !off ? canvas.getContext('webgl', { antialias: false, alpha: false, powerPreference: 'low-power' }) : null;
if (gl) build().catch(e => { console.warn(e); hold.hidden = true }); else hold.hidden = true;

async function build() {
  const load = src => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = src }), small = Math.min(screen.width, screen.height) < 700;
  const [photo, map] = await Promise.all([load(small ? img.dataset.small : img.dataset.big), load(img.dataset.map)]);
  const sh = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(o)); return o }, pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'));
  gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;uniform sampler2D tPic,tMap;uniform vec2 size,sun,mid,lean;uniform vec4 rect;uniform float dpr,R,v,stars;uniform vec3 hi,lo,amb,ray;
    vec3 lin(vec3 c){return pow(c,vec3(2.2));} float h2(vec2 p){p=fract(p*vec2(123.34,345.45));p+=dot(p,p+34.345);return fract(p.x*p.y);}
    vec2 fold(vec2 u){return abs(mod(u+1.,2.)-1.);}
    float star(vec2 p,float s,float k){vec2 g=floor(p/s),f=fract(p/s)-.5;float r=h2(g);if(r<k)return 0.;vec2 o=(vec2(h2(g+7.1),h2(g+3.7))-.5)*.7;float d=length(f-o)*s;return smoothstep(1.35,.2,d)*(.35+.65*h2(g+1.3));}
    void main(){ vec2 p=vec2(gl_FragCoord.x,size.y-gl_FragCoord.y)/dpr, m=p-lean*.35, s=p+lean;
      vec2 uv=(m-rect.xy)/rect.zw, us=(s-rect.xy)/rect.zw, q=fold(uv), qs=fold(us);
      float inside=smoothstep(1.02,.9,uv.y), rock=texture2D(tMap,vec2(q.x,clamp(q.y,.002,.998)/3.)).r, nx=texture2D(tMap,vec2(q.x,(1.+clamp(q.y,.002,.998))/3.)).r*2.-1.; if(uv.y>1.)rock=1.; if(uv.y<0.)rock=0.; if(uv.x<0.||uv.x>1.)nx=-nx;
      /* sky: the photograph's own shades, given the colours of the hour */
      float l=texture2D(tMap,vec2(qs.x,(2.+clamp(qs.y,.004,.996))/3.)).r, y=(s.y-rect.y)/rect.w; float g=smoothstep(.24,.63,l)*.55+smoothstep(-.08,.62,y)*.45; vec2 d=s-sun; float far=length(d)/R;
      float warm=exp(-far*1.15); vec3 sky=mix(hi,lo,pow(clamp(g,0.,1.),1.7)); sky=mix(sky,lo*1.1,warm*.32*step(.001,ray.r));
      float up=max(0.,1.-smoothstep(.86,.92,v)); vec3 gold=vec3(1.,.52,.14); sky+=gold*up*(exp(-far*far*30.)*.62+exp(-far*5.)*.30+warm*.10);
      float night=stars*(1.-smoothstep(.55,1.,g)*.7); if(stars>.01){float w=length(p-vec2(size.x/dpr*.78,-size.y/dpr*.1)); vec2 e=p*mat2(.8,-.6,.6,.8); float band=exp(-pow((e.y-size.y/dpr*.12)/(R*.55),2.));
        sky+=night*(star(p,11.,.93-.22*band)*.5+star(p+37.,21.,.88-.10*band)*.95+star(p+91.,47.,.84)*1.7)*vec3(.80,.90,1.)+night*band*vec3(.016,.030,.070);}
      /* the arc of the logo, brighter where the sun has been */
      vec2 a=s-mid; float ang=atan(-a.y,a.x)/3.14159, t=clamp((.9-ang)/.8,0.,1.), rr=length(a), w=sin(t*3.14159)*R*.105, in1=(ang>.1&&ang<.9)?1.:0.; float arc=in1*smoothstep(.7,-.7,abs(rr-(R-w*.5))-w*.5);
      float done=smoothstep(.012,-.012,t-(v-${UP.toFixed(3)})/${(DOWN - UP).toFixed(3)}); vec3 blue=mix(vec3(.03,.30,.72),vec3(.03,.52,1.08),done); sky=mix(sky,blue+gold*up*exp(-far*5.)*.55,arc*mix(.55,.97,done)*(1.-stars*.35));
      float disc=length(d)/(R*.086); sky=mix(sky,mix(vec3(1.25,.98,.62),vec3(1.12,.50,.075),smoothstep(.1,1.,disc)),up*smoothstep(1.+1.5/(R*.086),1.-1.5/(R*.086),disc));
      /* the mountain: the photograph without its blue light, then the light of this hour */
      vec3 snow=lin(texture2D(tPic,vec2(q.x,clamp(q.y,.002,.998))).rgb)/vec3(.262,.470,.800); snow=mix(vec3(dot(snow,vec3(.3,.5,.2))),snow,.62); float hgt=clamp((.98-uv.y)/.63,0.,1.);
      vec2 dir=(sun-m)/R; float side=clamp(dir.x*1.25,-1.,1.), elev=clamp((mid.y+R*.55-sun.y)/(R*1.5),0.,1.); float face=nx*side*(1.15-.55*elev)+elev*.62-.06;
      float line=mix(.80,-.40,smoothstep(.0,.50,elev)); float lit=smoothstep(.0,.62,face)*smoothstep(line-.16,line+.18,hgt+nx*.06); lit=mix(lit,smoothstep(.15,.95,-nx*.5+.45),smoothstep(.905,.93,v));
      vec3 land=snow*(amb*(.82+.18*nx*side)+ray*lit*mix(.66,.42,smoothstep(.1,.8,elev))); float haze=(1.-hgt)*.34*(1.-stars*.8); land=mix(land,mix(lo,hi,.45)*.9,haze*.55);
      float rim=up*exp(-far*2.3)*.30; land+=gold*rim*snow;
      vec3 c=mix(sky,land,rock); c+=gold*up*exp(-far*3.2)*.10*rock; c=c/(1.+max(max(c.r,c.g),c.b)*.12)*1.08; c=pow(max(c,0.),vec3(1./2.2)); c+=(h2(gl_FragCoord.xy*.71)-.5)/170.; gl_FragColor=vec4(c,1.); }`));
  gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr)); gl.useProgram(pr);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.bindAttribLocation(pr, 0, 'p'); gl.vertexAttribPointer(gl.getAttribLocation(pr, 'p'), 2, gl.FLOAT, false, 0, 0);
  const U = {}, u = n => U[n] ??= gl.getUniformLocation(pr, n), tex = (i, im) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); for (const [k, x] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, x) }; tex(0, photo); tex(1, map); gl.uniform1i(u('tPic'), 0); gl.uniform1i(u('tMap'), 1);

  let v = still ? REST : 0, want = v, lean = [0, 0], to = [0, 0], raf = 0, last = 0, used = false, intro = !still, born = 0, gone = false;
  function size() { measure(); const d = Math.min(devicePixelRatio || 1, small ? 2 : 1.5); canvas.width = Math.round(W * d); canvas.height = Math.round(H * d); gl.viewport(0, 0, canvas.width, canvas.height); gl.uniform2f(u('size'), canvas.width, canvas.height); gl.uniform1f(u('dpr'), d); gl.uniform4f(u('rect'), ...rect); gl.uniform1f(u('R'), R); gl.uniform2f(u('mid'), cx, cy); wake() }
  function draw() {
    const [hi, lo, amb, ray, st] = at(v), s = sun(v), k = sun(clamp(v, .02, SET)); gl.uniform3f(u('hi'), ...hi); gl.uniform3f(u('lo'), ...lo); gl.uniform3f(u('amb'), ...amb); gl.uniform3f(u('ray'), ...ray); gl.uniform1f(u('stars'), st); gl.uniform1f(u('v'), v); gl.uniform2f(u('sun'), ...s); gl.uniform2f(u('lean'), ...lean); gl.drawArrays(gl.TRIANGLES, 0, 3);
    hold.classList.toggle('west', v < .24 && !tall()); hold.style.transform = `translate(${(k[0] - lean[0]).toFixed(1)}px,${(Math.min(k[1], floor) - lean[1]).toFixed(1)}px)`;
  }
  function tick(now) {
    raf = 0; const dt = Math.min(.05, (now - last) / 1000 || .016); last = now; if (gone) return;
    if (intro) { born ||= now; const t = clamp((now - born - 250) / 3000); v = want = REST * (1 - (1 - t) ** 2.2); if (t >= 1) { intro = false; inp.value = REST * 100; box.classList.add('ready') } } else v += (want - v) * (1 - Math.exp(-dt * 11));
    lean = lean.map((x, i) => x + (to[i] - x) * (1 - Math.exp(-dt * 5))); draw(); if (intro || Math.abs(want - v) > .0006 || Math.hypot(to[0] - lean[0], to[1] - lean[1]) > .15) wake();
  }
  const wake = () => raf ||= requestAnimationFrame(tick);
  const say = () => { const n = NAMES.find(n => want <= n[0])[1]; inp.setAttribute('aria-valuetext', n); if (used) out.textContent = n };
  const set = (x, own) => { intro = false; used = true; want = clamp(x); if (!own) inp.value = Math.round(want * 100); box.classList.add('ready', 'used'); say(); wake() };
  const near = (x, y) => { let best = 0, d = 1e9; for (let i = 0; i <= 200; i++) { const p = sun(i / 200 * SET), e = (p[0] - x) ** 2 + (p[1] - y) ** 2; if (e < d) { d = e; best = i / 200 * SET } } const p = sun(SET); return best > SET - .02 && y > p[1] ? clamp(SET + (y - p[1]) / R * .25, 0, 1) : best };
  inp.addEventListener('input', () => set(inp.value / 100, true)); say();
  let grab = null; knob.addEventListener('pointerdown', e => { knob.setPointerCapture(e.pointerId); const b = box.getBoundingClientRect(), s = sun(Math.min(v, SET)); grab = [e.clientX - b.left - s[0], e.clientY - b.top - Math.min(s[1], floor)]; box.classList.add('drag'); e.preventDefault(); inp.focus({ preventScroll: true }) });
  knob.addEventListener('pointermove', e => { if (!grab) return; const b = box.getBoundingClientRect(); set(near(e.clientX - b.left - grab[0], e.clientY - b.top - grab[1])) });
  for (const n of ['pointerup', 'pointercancel']) knob.addEventListener(n, () => { grab = null; box.classList.remove('drag') });
  if (!still && matchMedia('(hover:hover)').matches) box.addEventListener('pointermove', e => { if (grab) return; to = [(e.clientX / innerWidth - .5) * 14, (e.clientY / innerHeight - .5) * 8]; wake() }, { passive: true });
  new ResizeObserver(size).observe(box); new IntersectionObserver(([e]) => { gone = !e.isIntersecting; if (!gone) wake() }).observe(box); canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); gone = true; box.classList.remove('live'); hold.hidden = true });
  size(); draw(); box.classList.add('live'); if (still) { inp.value = REST * 100; box.classList.add('ready') }
}

/* the photograph answers the question "What would you like?", and the button counts the tours that fit */
const form = $('.trip'), alt = $('.peak-other'), credit = $('.credit'), KINDS = JSON.parse(box.dataset.kinds), CARDS = JSON.parse(box.dataset.cards), first = credit.innerHTML, button = form.querySelector('button'); let turn = 0;
form.addEventListener('change', () => count()); addEventListener('pageshow', () => { count(); show(form.kind.value) }); form.kind.addEventListener('change', () => show(form.kind.value));
function count() { const k = form.kind.value, m = +form.month.value, o = form.days.selectedOptions[0].dataset, n = CARDS.filter(c => (!k || c[0] == k) && (!m || c[1].includes(m)) && (!o.lo || c[2].some(s => s[0] <= +o.hi && s[1] >= +o.lo))).length; button.textContent = !k && !m && !o.lo ? 'Show tours' : n ? `Show ${n} ${n == 1 ? 'tour' : 'tours'}` : 'See the nearest tours' }
function show(k) {
  const me = ++turn, p = KINDS[k]; if (!p) { box.classList.remove('other'); credit.innerHTML = first; return }
  const i = new Image(); i.onload = () => { if (me != turn) return; alt.hidden = false; alt.src = i.src; alt.alt = p.alt; alt.style.objectPosition = p.at; box.classList.add('other'); credit.innerHTML = p.credit }; i.src = innerWidth < 700 && devicePixelRatio < 2 ? p.small : p.src;
}
