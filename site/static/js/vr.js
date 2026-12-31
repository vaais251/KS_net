// WebXR mode. The rig is scaled so one real metre is one metre on the ground, or shrunk to a model you can walk around.
import { T, clamp, D2R } from './world.js';
const HTTPS = 'VR needs a secure page. Open the live site with https in your headset browser.';
export function setupVR({ r, rig, cam, world, light, stops, start, getHour, setHour, onEnd }) {
  const btn = document.querySelector('#vr'), help = document.querySelector('#vr-help'), msg = document.querySelector('#vr-message'), signs = new T.Group(); let at = 0, model = false, yaw = 0, saved = null, snap = false, panel = null, timer = 0, built = false, supported = false;
  world.scene.add(signs); signs.visible = false; r.xr.setReferenceSpaceType('local-floor'); r.xr.setFramebufferScaleFactor(.9);
  (async () => { try { supported = !!navigator.xr && await navigator.xr.isSessionSupported('immersive-vr') } catch { supported = false } btn.dataset.vr = supported ? 'ready' : 'none' })();

  function text(lines, w = 1024, size = 64, bg = 'rgba(0,35,63,.86)') {
    const c = document.createElement('canvas'), g = c.getContext('2d'), h = Math.round(lines.length * size * 1.45 + size * 1.1); c.width = w; c.height = h; g.fillStyle = bg; g.beginPath(); g.roundRect(0, 0, w, h, size * .7); g.fill(); g.fillStyle = '#fff'; g.textAlign = 'center'; g.textBaseline = 'middle';
    lines.forEach((l, i) => { let s = i ? size * .72 : size; g.font = `600 ${s}px Figtree, sans-serif`; while (g.measureText(l).width > w - size * 1.4 && s > 20) g.font = `600 ${s *= .95}px Figtree, sans-serif`; g.fillStyle = i ? '#bfe6fb' : '#fff'; g.fillText(l, w / 2, size * 1.25 + i * size * 1.4) });
    const tex = new T.CanvasTexture(c); tex.anisotropy = 4; const s = new T.Mesh(new T.PlaneGeometry(1, 1), new T.ShaderMaterial({ uniforms: { map: { value: tex } }, transparent: true, depthTest: false, depthWrite: false, side: T.DoubleSide, vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }', fragmentShader: 'uniform sampler2D map; varying vec2 v; void main(){ vec4 c = texture2D(map, v); gl_FragColor = vec4(c.rgb, c.a); }' })); s.frustumCulled = false; s.userData.free = () => { tex.dispose(); s.material.dispose(); s.geometry.dispose() }; s.userData.ratio = w / h; s.renderOrder = 20; return s;
  }
  function build() { if (built) return; built = true; for (const p of world.meta.peaks) { const s = text([p.name, `${p.h.toLocaleString('en-GB')} m`], 640, 72); s.position.set(p.x, world.heightAt(p.x, p.z), p.z); s.userData.peak = true; signs.add(s) } }
  function say(lines, secs = 7) { if (panel) { rig.remove(panel); panel.userData.free() } panel = text(lines); panel.scale.set(1.25, 1.25 / panel.userData.ratio, 1); panel.position.set(0, 1.12, -1.9); panel.rotation.x = -.16; rig.add(panel); timer = secs }
  function place() {
    const s = stops[at]; if (model) { const c = world.meta.size, k = c / 2.2; rig.scale.setScalar(k); rig.position.set(0, world.meta.lo / 1000 - .75 * k, c * .5 + .55 * k); rig.rotation.y = 0 } else { rig.scale.setScalar(.001); rig.position.set(s.x, world.heightAt(s.x, s.z) + .009, s.z); yaw = -Math.atan2(s.lx - s.x, -(s.lz - s.z)); rig.rotation.y = yaw }
    rig.updateMatrixWorld(true);
  }
  const TIPS = ['Trigger: next place', 'Grip: shrink the mountains to a model', 'Stick left or right: turn', 'Stick up or down: move the sun'];
  const next = () => { model = false; at = (at + 1) % stops.length; place(); say([stops[at].name, stops[at].text], 6) }, toggle = () => { model = !model; place(); say(model ? [`${world.meta.size} km of mountains on a table`, 'Walk around it. Grip again to stand inside.'] : [stops[at].name, stops[at].text], 5) };

  async function enter() {
    if (!supported) { msg.textContent = window.isSecureContext ? 'No VR headset found on this device. Open this page in the browser of a headset such as Meta Quest, then press Enter VR.' : HTTPS; help.showModal(); return }
    try {
      const s = await navigator.xr.requestSession('immersive-vr', { optionalFeatures: ['local-floor', 'bounded-floor'] }); build(); saved = { near: cam.near, far: cam.far, fov: cam.fov, detail: world.detail, dpr: r.getPixelRatio() }; at = Math.max(0, stops.indexOf(start())); model = false; cam.near = .3; cam.far = 160000; cam.position.set(0, 0, 0); cam.quaternion.identity(); world.detail = .6; r.setPixelRatio(1);
      s.addEventListener('select', next); s.addEventListener('squeeze', toggle); s.addEventListener('end', leave); await r.xr.setSession(s); r.xr.setFoveation?.(1); signs.visible = true; place(); say([stops[at].name, ...TIPS], 12);
    } catch (e) { console.error(e); msg.textContent = 'VR could not start. Close other VR apps, allow access when asked, and try again.'; help.showModal() }
  }
  function leave() { signs.visible = false; if (panel) { rig.remove(panel); panel = null } rig.scale.setScalar(1); rig.position.set(0, 0, 0); rig.rotation.set(0, 0, 0); rig.updateMatrixWorld(true); Object.assign(cam, { near: saved.near, far: saved.far, fov: saved.fov }); cam.scale.setScalar(1); world.detail = saved.detail; r.setPixelRatio(saved.dpr); onEnd() }
  btn.onclick = enter; help.querySelector('button').onclick = () => help.close();

  const e = new T.Vector3(), eye = () => e.setFromMatrixPosition(r.xr.getCamera().matrixWorld);
  function frame(dt) {
    if (panel && (timer -= dt) < 0) { rig.remove(panel); panel.userData.free(); panel = null }
    for (const src of r.xr.getSession()?.inputSources || []) { const a = src.gamepad?.axes; if (!a) continue; const x = a[2] ?? a[0] ?? 0, y = a[3] ?? a[1] ?? 0; if (Math.abs(x) > .7 && !snap) { snap = true; const p = eye().clone(), t = -Math.sign(x) * 30 * D2R, o = rig.position.clone().sub(p).applyAxisAngle(new T.Vector3(0, 1, 0), t); rig.position.copy(p).add(o); rig.rotation.y += t; rig.updateMatrixWorld(true) } else if (Math.abs(x) < .3) snap = false; if (Math.abs(y) > .35) setHour(clamp(getHour() - y * dt * 1.6, 4, 22.5)) }
    const p = eye(); for (const s of signs.children) { const d = s.position.distanceTo(p) || 1, w = clamp(d * .085, model ? .6 : .05, 9); s.scale.set(w, w / s.userData.ratio, 1); s.position.y = world.heightAt(s.position.x, s.position.z) + w * .42; s.lookAt(p); s.visible = d > .3 && (model || world.sees(p, s.position.x, s.position.y, s.position.z)) }
  }
  return { enter, leave, frame, eye, next, toggle, get state() { return { at, model } } };
}
