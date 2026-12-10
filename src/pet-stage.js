import{
  S as C, D as $e, I as F, l as Me, p as vt, b as Z, a as An, m as zn, B as Dn, i as invoke, d as listen
}
from "./settings-panel.js";
import { CatzPluginHost } from "./plugin-host.js";
import { drawFaceMarkings, fillFurMarking, hasFaceMarkings } from "./face-markings.js";
import { drawBackMarkings, flankDepth } from "./back-markings.js";
import { christmasGiftBounds, createWorkshopMotion, drawChristmasGarland, drawChristmasGift, drawChristmasHat, drawChristmasTree, drawChristmasWorkshop, workshopCordEnd, workshopHeadwear } from "./christmas-theme.js";
import { openWorkshopCardEditor, syncWorkshopCardEditor } from "./christmas-workshop-controls.js";
import { applyTranslations, observeTranslations, setLanguage, setLocalizedAttribute, setLocalizedText, t as translate } from "./i18n.js";
import { watchForUpdates } from "./updates.js";
import { createDeskDevices } from "./desk-devices.js";
import { createCatSpeech } from "./cat-speech.js";
import { createPetMenu } from "./pet-menu.js";
import { createNativeCanvasPresenter, overlayRegion } from "./native-overlay.js";
import { loadKeyboardLayoutVariant, resolveKeyboardLayout } from "./keyboard-layout.js";
import { watchSystemKeyboardLayout } from "./keyboard-layout-system.js";
const D={
  x:118, y:331, width:276, height:72
}, Vt=8, se=11.8, zt=D.x+D.width/2, Xe=D.y+D.height, it=520, Ge=.68, Fe=340;
function Q(t, e, n=0){
  const s=it/(it+Xe-e), o=(t-zt)*s;
  return{
    x:zt+o, y:Fe+(e-D.y)*Ge*s-n*s
  }
  
}
function Wn(t){
  const e=t.y-Fe, n=D.y+e*(it+D.height)/(it*Ge+e);
  return{
    x:zt+(t.x-zt)*(it+Xe-n)/it, y:n
  }
  
}
function dt(t, e, n, s, o){
  return[Q(t, e, o), Q(t+n, e, o), Q(t+n, e+s, o), Q(t, e+s, o)]
}

const defaultKeyboardLayout = resolveKeyboardLayout("auto", null);
const sceneKeyboards = new WeakMap();
const keyboardWidth = D.width - 12;
const keyboardHeight = D.height - 12;

function sceneKeyPosition(key) {
  // The shared diagram faces the typist. Rotate it to face the cat on the desk.
  const stageX = (x) => D.x + 6 + (1 - x) * keyboardWidth;
  const stageY = (y) => D.y + 6 + (1 - y) * keyboardHeight;
  const x = stageX(key.x + key.width), y = stageY(key.y + key.height);
  const width = key.width * keyboardWidth, height = key.height * keyboardHeight;
  const outline = key.outline?.map(([px, py]) => ({ x: stageX(px), y: stageY(py) }));
  // Start the stepped outline at its back-left corner, with the full-width
  // front edge last. The legend and paw land on the continuous shaft.
  if (outline) outline.push(...outline.splice(0, 2));
  const center = { x: outline ? (outline[0].x + outline[1].x) / 2 : x + width / 2, y: y + height / 2 };
  return { ...key, x, y, width, height, outline, center };
}

function sceneKeyboard(layout) {
  let keyboard = sceneKeyboards.get(layout);
  if (keyboard) return keyboard;
  const keys = layout.keys.map(sceneKeyPosition).sort((a, b) => a.y - b.y);
  const targets = new Map(keys.map(({ code, center }) => [
    code, { ...Q(center.x, center.y, se), side: center.x < zt ? "left" : "right" },
  ]));
  const aliases = new Map();
  if (layout.byCode.has("IntlYen")) {
    // macOS uses Lang2/Lang1 for the Eisu and Kana positions on its JIS bottom row.
    for (const [a, b] of [["Lang2", "NonConvert"], ["Lang1", "KanaMode"]]) {
      if (targets.has(a) && !targets.has(b)) aliases.set(b, a);
      if (targets.has(b) && !targets.has(a)) aliases.set(a, b);
    }
  }
  keyboard = { keys, targets, aliases, caps: keys.map((key) => ({
    key, up: Ce(key, false), down: Ce(key, true),
  })) };
  sceneKeyboards.set(layout, keyboard);
  return keyboard;
}

const inputBubbleMessages = new Map([
  ["MouseLeft", "Left click"],
  ["MouseRight", "Right click"],
  ["MouseMiddle", "Middle click"],
  ["WheelUp", "↑ Scroll"],
  ["WheelDown", "↓ Scroll"],
  ["Space", "Space"],
]);
function inputBubbleLabel(code, layout){
  const message = inputBubbleMessages.get(code);
  if (message) return translate(message);
  const key = layout.byCode.get(code);
  // Empty legends in a system map are real gaps in the base layer.
  if (key) return key.label || key.latinLabel || code;
  return code.replace(/^(Key|Digit)/, "").replace(/Left|Right/g, "");
}
function isPointerInput(code) {
  return code.startsWith("Mouse") || code.startsWith("Wheel");
}
function _e(t, e){
  const n=Math.cos(t), s=Math.sin(t), o=Math.cos(e), i=Math.sin(e), r=Math.hypot(n, .76*s), a=(h, u, d)=>[h*n+d*s, u*o+(d*n-h*s)*i], l=(h, u, d)=>[h*r+d*s, u*o+(d*n-h*s)*i];
  return{
    project:a, contour:l, crownControl:l(0, -38, -9), cy:n, cp:o
  }
  
}
function oe(t){
  return t.turn*.008+t.headLean.x*35e-5
}
function Jt(t, e, n){
  const s=(a, l, h=0)=>{
    const u=Math.max(0, (-36-l)/23)*n, d=-5-(a-34)*.5+(l+28)*.22+h;
    return t(e*a+.38*u, l, d-e*.4*u)
  }, o=s(50, -14), i=t(e*57, 2, -3), r=[o[0]+(o[0]-i[0])*.75, o[1]+(o[1]-i[1])*.75];
  return{
    side:e, point:s, outer:o, outerBase:r, outerTip:s(47, -57), temple:i, inner:s(16, -34), innerBase:s(20, -36), innerTip:s(36, -61), tip:s(41, -59)
  }
  
}
function Yt(t){
  const{
    project:e
  }
  =_e(t.headYaw, t.headPitch), n=oe(t), s=Math.cos(n), o=Math.sin(n), i=([r, a])=>[231+r*s-a*o, 126+t.breath+r*o+a*s];
  return[-1, 1].map(r=>{
    const a=Jt(e, r, r<0?t.earLeft:t.earRight), [l, h]=i(a.tip), [u, d]=i(a.outer), [c]=i(a.inner), f=Math.abs(u-c)+2, p=d-h+5;
    return{
      x:(l+(u+c)/2)/2-f/2, y:h-1, width:f, height:p, kind:"ellipse"
    }
    
  })
}
const ut=.84, Qt={
  x:96, y:344
}, K={
  left:73, right:106, top:329, bottom:361
}, Hn=450, Te=.12, $n=440, Oe=1e3;
function Ne(t){
  return t.startsWith("Wheel")?Oe:1150
}
const O={
  left:{
    x:209, y:322
  }, right:{
    x:250, y:323
  }
  
};
function we(t, e, n){
  const s=n?0:16*Math.max(0, Math.min(1, 1-(e-t.at)/55));
  return{
    x:t.x, y:t.y-s
  }
  
}
function Mt(t){
  const e=Math.max(0, Math.min(1, (312-t)/186));
  return e*(.8+.2*e)
}
function kt(t){
  return{
    x:t.headLean.x+t.turn*1.35, y:t.headLean.y+t.gaze.y*.65
  }
  
}
function Ve(t, e){
  const n=Mt(211);
  return{
    x:(e==="left"?200:265)+t.trunk.x*n, y:211+(t.trunk.y+t.breath)*n
  }
  
}
function Se(t, e){
  const n=O[e], s=t.keyboardReady;
  return{
    x:n.x+s*((e==="left"?5:1)+t.trunk.x*Mt(257)), y:n.y+s*(258+t.trunk.y*Mt(257)-n.y)
  }
  
}
function mt(t, e){
  const n=e*ut;
  return{
    x:(t.x-C.anchorX)/n+C.anchorX, y:(t.y-C.anchorY)/n+C.anchorY
  }
  
}
function Xn(t, e){
  const n=e*ut;
  return{
    x:(t.x-C.anchorX)*n+C.anchorX, y:(t.y-C.anchorY)*n+C.anchorY
  }
  
}
function meowMouth(pose, project){
  return project(0, pose.gaze.y * .55 + 6 * pose.keyboardReady + 33, 35);
}
function speechHead(pose, scale){
  const { project, contour, crownControl } = _e(pose.headYaw, pose.headPitch);
  const lean = kt(pose);
  const angle = oe(pose);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const toStage = ([x, y]) => Xn({
    x: 231 + lean.x + x * cos - y * sin,
    y: 126 + lean.y + pose.breath + x * sin + y * cos,
  }, scale);
  const mouth = toStage(meowMouth(pose, project));
  const points = [crownControl];
  // The projected ear and cheek control points bound the curved outline.
  for (const side of [-1, 1]) {
    const ear = Jt(project, side, side < 0 ? pose.earLeft : pose.earRight);
    points.push(ear.temple, ear.outerBase, ear.outerTip, ear.tip, ear.innerTip, ear.innerBase, ear.inner,
      contour(side * 64, 23, 0), contour(side * 64, 36, 2), contour(side * 58, 43, 5),
      contour(side * 36, 59, 12), project(side * 49, 38 + 6 * pose.keyboardReady, 51));
  }
  let left = mouth.x, right = mouth.x, top = mouth.y, bottom = mouth.y;
  for (const point of points) {
    const { x, y } = toStage(point);
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
  }
  return { ...mouth, left, right, top, bottom };
}
function ke(t, e, n, s, o=!1){
  if(s){
    t.x=e.x, t.y=e.y, t.vx=t.vy=0;
    return
  }
  const i=Math.max(1, Math.ceil(n/(1/120))), r=Math.min(n/i, 1/120), a=o?3600:330, l=o?112:29;
  for(let h=0;
  h<i;
  h++)t.vx+=((e.x-t.x)*a-t.vx*l)*r, t.vy+=((e.y-t.y)*a-t.vy*l)*r, t.x+=t.vx*r, t.y+=t.vy*r
}
const Ot={
  x:173, y:84, width:116, height:100, kind:"ellipse"
}, Gn=[{
  x:175, y:154, width:111, height:100, kind:"ellipse"
}, {
  x:163, y:193, width:135, height:108, kind:"ellipse"
}, {
  x:162, y:239, width:138, height:93, kind:"ellipse"
}];
function Fn(t, e){
  const n=Mt(t.y+t.height/2);
  return{
    ...t, x:t.x+e.x*n, y:t.y+e.y*n
  }
  
}
function Un(t, e){
  return((t.x-e.x)/e.width*2-1)**2+((t.y-e.y)/e.height*2-1)**2<=1
}
function Pe(t, e){
  return ie(kt(e), e.trunk, e.tail, e.tailTip, Yt(e)).some(n=>Un(t, n))
}
const Kn=Array.from({
  length:6
}, (t, e)=>{
  const n=D.height/6, s=D.y+e*n, o=[0, se].flatMap(a=>dt(D.x, s, D.width, n, a)), i=Math.min(...o.map(a=>a.x)), r=Math.min(...o.map(a=>a.y));
  return{
    x:i, y:r, width:Math.max(...o.map(a=>a.x))-i, height:Math.max(...o.map(a=>a.y))-r, kind:"rect"
  }
  
}), _n=Yt({
  headYaw:0, headPitch:0, turn:0, headLean:{
    x:0
  }, breath:0, earLeft:0, earRight:0
});
function ie(t, e, n, s, o){
  return[{
    ...Ot, x:Ot.x+t.x, y:Ot.y+t.y
  }, ...Gn.map(i=>Fn(i, e)), ...o.map(i=>({
    ...i, x:i.x+t.x, y:i.y+t.y
  })), {
    x:277, y:279, width:46, height:18, kind:"ellipse"
  }, {
    x:311, y:260+n*.28, width:30, height:31, kind:"ellipse"
  }, {
    x:330, y:243+s*.38, width:43, height:26, kind:"ellipse"
  }]
}
function On(t, e=Qt, n=0, s=0, o={
  x:0, y:0
}, i={
  x:0, y:0
}, r=_n, a=ie(o, i, n, s, r)){
  return[...a, ...Kn, {
    x:e.x-20, y:e.y-16, width:40, height:41, kind:"ellipse"
  }].map(h=>({
    ...h, ...Xn(h, t), width:h.width*t*ut, height:h.height*t*ut
  }))
}
class Je{
  pose={
    mouse:{
      ...Qt
    }, mouseReach:0, headYaw:0, headPitch:0, left:{
      ...O.left, vx:0, vy:0
    }, right:{
      ...O.right, vx:0, vy:0
    }, trunk:{
      x:0, y:0
    }, headLean:{
      x:0, y:0
    }, keyboardReady:0, gaze:{
      x:0, y:0
    }, turn:0, breath:0, closed:0, petting:0, tail:0, tailTip:0, earLeft:0, earRight:0, time:0, active:!1, sleeping:!1, privacy:!1, paused:!1, anonymousTyping:!1, pressed:new Set, buttons:new Set, flashes:new Map, bubbles:[],
    keyboardLayout:defaultKeyboardLayout,
  };
  frame=null;
  settings;
  seenPulse=0;
  scrollBubble=null;
  latestPress=new Map;
  layoutChangedAt=-Infinity;
  layoutHeldKeys=new Set();
  lastAction=Date.now();
  previousCursor=null;
  mouseSample=null;
  mouseTarget={
    ...Qt
  };
  gripUntil=0;
  graspStart=null;
  graspTime=0;
  readyUntil=0;
  keyDirection=0;
  lastSeq=-1;
  breathPhase=0;
  tailPhase=0;
  nextBlink=2.4;
  blinkIndex=0;
  constructor(e){
    this.settings={
      ...e
    }
    
  }
  configure(e){
    this.settings={
      ...e
    }, e.paused||e.privacyMode?this.resetInput(!0):e.showKeyBubbles||(this.pose.bubbles=[], this.scrollBubble=null)
  }
  setKeyboardLayout(layout, now=Date.now()){
    if (layout === this.pose.keyboardLayout) return;
    this.pose.keyboardLayout = layout;
    this.layoutChangedAt = now;
    this.layoutHeldKeys = new Set(this.frame?.keys);
    this.pose.pressed.clear();
    this.latestPress.clear();
    for (const code of this.pose.flashes.keys()) {
      if (!isPointerInput(code)) this.pose.flashes.delete(code);
    }
    this.pose.bubbles = this.pose.bubbles.filter(({ code }) => isPointerInput(code));
    this.readyUntil = this.keyDirection = this.pose.keyboardReady = 0;
  }
  receive(e, n=Date.now()){
    if(e.seq<=this.lastSeq)return;
    this.lastSeq=e.seq, this.frame=e, this.sampleMouse(e, n);
    const s=e.privacy||e.systemPrivacy||e.paused||this.settings.privacyMode||this.settings.paused;
    if(this.pose.privacy=!!(e.privacy||e.systemPrivacy||this.settings.privacyMode), this.pose.paused=e.paused||this.settings.paused, s){
      this.resetInput(!0);
      return
    }
    this.pose.buttons=new Set(e.buttons);
    const { aliases, targets } = sceneKeyboard(this.pose.keyboardLayout);
    for (const code of this.layoutHeldKeys) {
      if (!e.keys.includes(code)) this.layoutHeldKeys.delete(code);
    }
    const o=e.pulses.at(-1);
    this.scrollBubble&&!(o&&o.id>this.seenPulse&&o.code.startsWith("Wheel"))&&Math.hypot(e.cursor.x-this.scrollBubble.cursor.x, e.cursor.y-this.scrollBubble.cursor.y)>6&&(this.scrollBubble=null);
    for(const i of e.pulses){
      if(i.id<=this.seenPulse)continue;
      this.seenPulse = i.id;
      const pointer = isPointerInput(i.code);
      if (!pointer) {
        // Input frames can straddle the layout update. A fresh pulse also covers
        // a release and re-press that both landed between two sampled frames.
        if (i.atMs < this.layoutChangedAt) {
          if (e.keys.includes(i.code)) this.layoutHeldKeys.add(i.code);
          continue;
        }
        this.layoutHeldKeys.delete(i.code);
      }
      const code = aliases.get(i.code) ?? i.code;
      if (!pointer) this.latestPress.set(code, i.atMs);
      this.pose.flashes.set(code, i.atMs), this.lastAction=n;
      const r=code.startsWith("Wheel");
      if(r||(this.scrollBubble=null), this.settings.showKeyBubbles&&n-i.atMs<1e3){
        if(r){
          if(this.scrollBubble&&i.atMs-this.scrollBubble.atMs<Oe){
            this.scrollBubble.cursor=e.cursor;
            continue
          }
          this.scrollBubble={
            atMs:i.atMs, cursor:e.cursor
          }
          
        }
        const l=pointer?this.pose.mouse:targets.get(code)??{
          x:248, y:D.y
        };
        this.pose.bubbles.push({
          ...i, code, x:l.x, y:Math.min(l.y-35, D.y-26)
        }), this.pose.bubbles=this.pose.bubbles.slice(-7)
      }
      
    }
    const pressed = new Set();
    for (const code of e.keys) {
      if (!this.layoutHeldKeys.has(code)) pressed.add(aliases.get(code) ?? code);
    }
    this.pose.pressed = pressed;
    (pressed.size||e.buttons.length)&&(this.lastAction=n)
  }
  sampleMouse(e, n){
    const{
      cursor:s
    }
    =e;
    if(e.paused||this.settings.paused||e.systemPrivacy||!Number.isFinite(s.x)||!Number.isFinite(s.y)||s.x===-1e4&&s.y===-1e4){
      this.mouseSample=null, this.gripUntil=0, this.mouseTarget={
        ...this.pose.mouse
      };
      return
    }
    const o=this.mouseSample;
    if(this.mouseSample=s, !o)return;
    const i=s.x-o.x, r=s.y-o.y;
    if(!i&&!r)return;
    const a=mt(s, this.settings.scale);
    Pe(a, this.pose)&&e.buttons.length===0||(this.mouseTarget.x=Math.max(K.left, Math.min(K.right, this.mouseTarget.x+i*.16)), this.mouseTarget.y=Math.max(K.top, Math.min(K.bottom, this.mouseTarget.y+r*.16)), this.gripUntil=n+Hn)
  }
  resetInput(e=!1){
    if(this.scrollBubble=null, this.pose.pressed.clear(), this.pose.buttons.clear(), this.pose.flashes.clear(), this.pose.bubbles=[], this.latestPress.clear(), this.readyUntil||!e){
      this.pose.keyboardReady=0, this.pose.trunk={
        x:0, y:0
      }, this.pose.headLean={
        x:0, y:0
      }, this.pose.gaze={
        x:0, y:0
      }, this.pose.turn=0, this.pose.headYaw=this.pose.headPitch=0, this.graspStart=null;
      for(const n of["left", "right"])Object.assign(this.pose[n], O[n], {
        vx:0, vy:0
      })
    }
    this.readyUntil=0, this.keyDirection=0, e||(this.previousCursor=this.mouseSample=null, this.gripUntil=0, this.mouseTarget={
      ...this.pose.mouse
    }), this.frame&&(this.seenPulse=Math.max(this.seenPulse, ...this.frame.pulses.map(n=>n.id)))
  }
  update(e, n){
    e=Math.min(Math.max(e, 0), .06);
    const s=this.pose;
    s.time+=e, s.privacy=!!(this.frame?.privacy||this.frame?.systemPrivacy||this.settings.privacyMode), s.paused=!!(this.frame?.paused||this.settings.paused), (s.privacy||s.paused)&&this.resetInput(!0), s.anonymousTyping=!!(this.settings.privacyMode&&this.frame?.typingActive&&!this.frame?.systemPrivacy&&!s.paused);
    const o=this.mouseSample?mt(this.mouseSample, this.settings.scale):{
      x:230, y:172
    }, i=this.previousCursor?Math.hypot(o.x-this.previousCursor.x, o.y-this.previousCursor.y):0, r=this.mouseSample!==null&&Pe(o, s);
    r&&i>.15&&i<110&&!s.paused&&(s.petting=Math.min(1, s.petting+i*.014), this.lastAction=n), this.previousCursor=o, s.petting=Math.max(0, s.petting-e*.6), (i>.2||s.anonymousTyping||r)&&!s.paused&&!this.frame?.systemPrivacy&&(this.lastAction=n), s.sleeping=n-this.lastAction>25e3&&!s.paused;
    const a=s.time-this.nextBlink, l=Math.max(0, Math.min(1, a/.09, (.29-a)/.16));
    a>=.29&&(this.nextBlink+=[4.1, 5.7, 3.3][this.blinkIndex++%3]);
    const h=s.privacy||s.sleeping?1:this.settings.reducedMotion?0:l, u=r?0:h;
    s.closed+=(u-s.closed)*(1-Math.exp(-32*e));
    const d={
      left:null, right:null
    };
    const { targets } = sceneKeyboard(s.keyboardLayout);
    for(const S of s.pressed){
      const k=targets.get(S);
      if(!k)continue;
      const E=this.latestPress.get(S)??0;
      (!d[k.side]||E>=d[k.side].at)&&(d[k.side]={
        x:k.x, y:k.y-2, at:E
      })
    }
    const c={
      left:!!d.left, right:!!d.right
    };
    for(const[S, k]of s.flashes){
      if(n-k>120){
        n-k>500&&s.flashes.delete(S);
        continue
      }
      const E=targets.get(S);
      E&&!c[E.side]&&k>=(d[E.side]?.at??0)&&(d[E.side]={
        x:E.x, y:E.y-2, at:k
      })
    }
    const f=["MouseLeft", "MouseRight", "MouseMiddle", "WheelUp", "WheelDown"].some(S=>n-(s.flashes.get(S)??0)<180), p=s.buttons.size>0||f||n<this.gripUntil, g=this.settings.reducedMotion?1:1-Math.exp(-24*e);
    s.mouse.x+=(this.mouseTarget.x-s.mouse.x)*g, s.mouse.y+=(this.mouseTarget.y-s.mouse.y)*g;
    const x=s.paused||!!this.frame?.systemPrivacy, y=p&&!x&&!s.anonymousTyping, b=this.settings.reducedMotion?1:1-Math.exp(-18*e);
    if(s.mouseReach+=(Number(y)-s.mouseReach)*b, d.left||d.right){
      this.readyUntil=n+$n;
      const S=d.left&&d.right?(d.left.x+d.right.x)/2:(d.left??d.right).x;
      this.keyDirection=Math.max(-1, Math.min(1, (S-235)/115))
    }
    const m=n<this.readyUntil||s.anonymousTyping;
    this.updatePosture(e, m, o, x), s.active=m||y||s.pressed.size>0||s.keyboardReady>.02||Math.abs(s.headLean.x)>.5||s.petting>.03||i>.2, this.updateIdleMotion(e);
    const T=y&&d.left&&(!d.right||d.left.at>d.right.at)?d.left:d.right;
    let w=d.left?we(d.left, n, this.settings.reducedMotion):Se(s, "left"), P=T?we(T, n, this.settings.reducedMotion):Se(s, "right");
    if(s.anonymousTyping){
      const S=this.settings.reducedMotion?0:Math.sin(s.time*14)*3;
      w={
        x:201, y:348+S
      }, P={
        x:272, y:350+S
      }
      
    }else x&&(w=O.left, P=O.right);
    return y?this.moveToGrip(e):(this.graspStart=null, ke(s.left, w, e, this.settings.reducedMotion||x, !!d.left)), ke(s.right, P, e, this.settings.reducedMotion||x, !!T), s.bubbles=s.bubbles.filter(S=>n-S.atMs<Ne(S.code)), s
  }
  moveToGrip(e){
    const{
      left:n, mouse:s
    }
    =this.pose;
    if(this.graspStart||(this.graspStart={
      x:n.x, y:n.y
    }, this.graspTime=0), this.graspTime+=e, n.vx=n.vy=0, this.settings.reducedMotion||this.graspTime>=Te){
      n.x=s.x, n.y=s.y-5;
      return
    }
    const o=this.graspTime/Te, i=o*o*(3-2*o);
    n.x=this.graspStart.x+(s.x-this.graspStart.x)*i, n.y=this.graspStart.y+(s.y-5-this.graspStart.y)*i-5*Math.sin(Math.PI*o)**2
  }
  updatePosture(e, n, s, o){
    const i=this.pose;
    if(this.settings.reducedMotion||o)i.keyboardReady=0, i.trunk.x=i.trunk.y=i.headLean.x=i.headLean.y=0, i.headYaw=i.headPitch=0;
    else{
      const u=1-Math.exp(-(n?14:5)*e);
      i.keyboardReady+=(Number(n)-i.keyboardReady)*u;
      const d=i.keyboardReady, c=i.mouseReach, f=(i.mouse.x-230)*.53*c*(1-.48*d)+23*this.keyDirection*d*(1-.65*c), p=13*c+24*d-10*c*d, g=1-Math.exp(-7.4*e), x=1-Math.exp(-14*e);
      i.trunk.x+=(f-i.trunk.x)*g, i.trunk.y+=(p-i.trunk.y)*g, i.headLean.x+=(i.trunk.x-i.headLean.x)*x, i.headLean.y+=(i.trunk.y-i.headLean.y)*x;
      const y=c*.32, b=2*(i.mouse.x-K.left)/(K.right-K.left)-1, m=2*(i.mouse.y-K.top)/(K.bottom-K.top)-1, T=Math.tanh((s.x-231-i.headLean.x)/165), w=Math.tanh((s.y-126-i.headLean.y)/165), P=this.mouseSample&&!i.sleeping?1-.82*d*(1-c):0, S=.44*P*(T*(1-y)+b*y), k=.23*P*(w*(1-y)+m*y), E=1-Math.exp(-8*e);
      i.headYaw+=(S-i.headYaw)*E, i.headPitch+=(k-i.headPitch)*E
    }
    const r=i.keyboardReady*(1-i.mouseReach)*.85, a=Math.tanh((s.x-230)/170)*7*(1-r)+6*this.keyDirection*r, l=Math.tanh((s.y-172)/170)*5*(1-r)+5*r, h=1-Math.exp(-13*e);
    i.gaze.x+=(a-i.gaze.x)*h, i.gaze.y+=(l-i.gaze.y)*h, i.turn+=(i.gaze.x*.7-i.turn)*(1-Math.exp(-6*e)), !n&&i.keyboardReady<.002&&(this.keyDirection=0, this.readyUntil=0)
  }
  updateIdleMotion(e){
    const n=this.pose;
    if(this.settings.reducedMotion){
      n.breath=n.tail=n.tailTip=n.earLeft=n.earRight=0;
      return
    }
    this.breathPhase+=e*(n.sleeping?1.25:2), this.tailPhase+=e*(n.sleeping?.72:n.active?2.35:1.45), n.breath=Math.sin(this.breathPhase)*1.35;
    const s=n.sleeping?2:n.active?7:5;
    n.tail+=(s*Math.sin(this.tailPhase)-n.tail)*(1-Math.exp(-5*e)), n.tailTip+=(n.tail*1.85-n.tailTip)*(1-Math.exp(-3*e));
    const o=(n.time+4.3)%7.6, i=!n.sleeping&&o<.42?Math.sin(Math.PI*o/.42)**2*9:0, r=n.sleeping?5:3*n.petting, a=n.sleeping?0:n.gaze.x*.65, l=1-Math.exp(-12*e);
    n.earLeft+=(a-r-i-n.earLeft)*l, n.earRight+=(a+r-n.earRight)*l
  }
  
}
function at(t, e){
  const n=new Path2D, s=(i, r)=>({
    x:(i.x+r.x)/2, y:(i.y+r.y)/2
  }), o=s(t[t.length-1], t[0]);
  n.moveTo(o.x, o.y);
  for(let i=0;
  i<t.length;
  i++){
    const r=t[i], a=s(r, t[(i+1)%t.length]);
    n.arcTo(r.x, r.y, a.x, a.y, e), n.lineTo(a.x, a.y)
  }
  return n.closePath(), n
}
function et(t, e, n){
  t.fillStyle=n, t.fill(e)
}
function Nn(t, e, n, s, o, i, r){
  const a=dt(t, e, n, s, i), l=dt(t, e, n, s, o);
  return{
    edge:at([a[0], a[1], a[2], l[2], l[3], a[3]], r), top:at(a, r)
  }
  
}
function insetKeyOutline(outline, insetX, insetY) {
  return outline.map((point, index) => {
    const before = outline.at(index - 1), after = outline[(index + 1) % outline.length];
    return {
      x: point.x - insetX * (Math.sign(point.y - before.y) + Math.sign(after.y - point.y)),
      y: point.y + insetY * (Math.sign(point.x - before.x) + Math.sign(after.x - point.x)),
    };
  });
}

function Ce(key, pressed){
  const { x, y, width, height, outline } = key;
  const z = se - (pressed ? 1.9 : 0);
  const insetX = 1.15, insetY = Math.min(1.05, height * .12);
  const lower = outline ? outline.map((point) => Q(point.x, point.y, Vt)) : dt(x, y, width, height, Vt);
  const top = outline
    ? insetKeyOutline(outline, insetX, insetY).map((point) => Q(point.x, point.y, z))
    : dt(x + insetX, y + insetY, width - 2 * insetX, height - 2 * insetY, z);
  const skirt = outline
    ? [...top.slice(0, 4), ...lower.slice(3), lower[0]]
    : [top[0], top[1], ...lower.slice(1), lower[0]];
  const center = Q(key.center.x, key.center.y, z);
  const right = Q(key.center.x + 1, key.center.y, z);
  const front = Q(key.center.x, key.center.y + 1, z);
  return {
    skirt:at(skirt, .75), front:at([top.at(-1), top.at(-2), lower.at(-2), lower.at(-1)], .55),
    top:at(top, .85), center, xx:center.x-right.x, xy:center.y-right.y, yx:center.x-front.x, yy:center.y-front.y,
  };
}

let deskBoard, deskPlate;
const defaultKeyboardLegendFont = "-apple-system, sans-serif";
const eastAsianKeyboardLegendFont = '"Catz Keyboard Legends", ' + defaultKeyboardLegendFont;

function drawKeyLegend(context, key, cap) {
  const { label, latinLabel, shiftLabel } = key;
  const legendFont = key.usesEastAsianFont ? eastAsianKeyboardLegendFont : defaultKeyboardLegendFont;
  const maxWidth = key.width - (key.outline ? 6 : 3);
  context.save();
  context.transform(cap.xx, cap.xy, cap.yx, cap.yy, cap.center.x, cap.center.y);
  context.fillStyle = "#5c5752";
  context.textAlign = "center";
  context.textBaseline = "middle";
  if (latinLabel || shiftLabel) {
    context.font = "4.5px " + legendFont;
    const twoUpperLegends = latinLabel && shiftLabel;
    const offset = twoUpperLegends ? maxWidth / 4 : 0;
    const upperWidth = twoUpperLegends ? maxWidth / 2 : maxWidth;
    if (latinLabel) context.fillText(latinLabel, -offset, label ? -2.15 : 0, upperWidth);
    if (shiftLabel) context.fillText(shiftLabel, offset, label ? -2.15 : 0, upperWidth);
    if (label) context.fillText(label, 0, 2.15, maxWidth);
  } else {
    context.font = (key.height < 6 ? "4px " : "6px ") + legendFont;
    context.fillText(label, 0, 0, maxWidth);
  }
  context.restore();
}

function Qn(context, pose, settings, now){
  deskBoard ??= Nn(D.x, D.y, D.width, D.height, 0, Vt, 3.1);
  deskPlate ??= at(dt(D.x + 5, D.y + 5, D.width - 10, D.height - 10, Vt), 2);
  et(context, deskBoard.edge, "#232226"), et(context, deskBoard.top, "#39373b"), et(context, deskPlate, "#aba69d");
  for (const { key, up, down } of sceneKeyboard(pose.keyboardLayout ?? defaultKeyboardLayout).caps) {
    const active = !pose.privacy && !pose.paused && (pose.pressed.has(key.code) || now - (pose.flashes.get(key.code) ?? 0) < 135);
    const cap = active ? down : up;
    const accent = key.code === "Escape" || key.code === "Enter";
    et(context, cap.skirt, active ? "#b6c36b" : accent ? "#d8a358" : "#d3cdbf");
    et(context, cap.front, active ? "#98a454" : accent ? "#b88948" : "#b7b0a4");
    et(context, cap.top, active ? "#d8ea82" : accent ? "#f6bf60" : "#faf8f1");
    if (settings.showKeyLabels && (key.label || key.latinLabel || key.shiftLabel)) drawKeyLegend(context, key, cap);
  }
}
function Zn(t, e, n){
  const s=Wn({
    x:e.mouse.x, y:e.mouse.y+7
  }), o=(y, b, m=0)=>Q(s.x+y, s.y+b, m), i=(y, b, m, T)=>y.bezierCurveTo(b.x, b.y, m.x, m.y, T.x, T.y), r=new Path2D, a=o(0, -23, 10), l=o(0, 27, 3);
  r.moveTo(a.x, a.y), i(r, o(12, -23, 11), o(21, -14, 11), o(21, -1, 8)), i(r, o(21, 6, 7), o(19, 13, 5), o(17, 17, 4)), i(r, o(14, 24, 3), o(7, 27, 3), l), i(r, o(-7, 27, 3), o(-14, 24, 3), o(-17, 17, 4)), i(r, o(-19, 13, 5), o(-21, 6, 7), o(-21, -1, 8)), i(r, o(-21, -14, 11), o(-12, -23, 11), a), r.closePath(), t.save(), t.translate(0, 2.7), et(t, r, "#a69e96"), t.lineWidth=1.1, t.strokeStyle="#625d5b", t.stroke(r), t.restore();
  const h=o(-8, -12, 12), u=t.createRadialGradient(h.x, h.y, 1, h.x, h.y, l.y-a.y);
  u.addColorStop(0, "#fffdf6"), u.addColorStop(.55, "#f5f1e8"), u.addColorStop(1, "#dad4ca"), t.fillStyle=u, t.fill(r);
  const d=y=>e.buttons.has(y)||n-(e.flashes.get(y)??0)<135, c=o(0, 0, 10);
  t.save(), t.clip(r);
  for(const[y, b]of[["MouseLeft", 1], ["MouseRight", -1]]){
    const m=new Path2D;
    m.moveTo(c.x, c.y), i(m, o(b*6, 0, 10), o(b*13, 3, 8), o(b*24, 4, 6));
    const T=new Path2D(m), w=o(b*26, 32), P=o(0, 32);
    T.lineTo(w.x, w.y), T.lineTo(P.x, P.y), T.lineTo(l.x, l.y), i(T, o(0, 20, 5), o(0, 8, 10), c), T.closePath(), et(t, T, d(y)?"#d8e58e":"rgba(255,253,247,0.38)"), t.strokeStyle="#cec7bb", t.lineWidth=.8, t.stroke(m)
  }
  const f=new Path2D;
  f.moveTo(c.x, c.y), i(f, o(0, 8, 10), o(0, 20, 5), l), t.strokeStyle="#b6aea3", t.lineWidth=1.05, t.stroke(f);
  const p=o(0, 15, 7.5), g=o(0, 18, 6.5), x=o(1, 15, 7.5).x-p.x;
  t.translate(p.x, p.y), t.rotate(Math.atan2(p.x-g.x, g.y-p.y)), t.scale(x, x), t.beginPath(), t.roundRect(-3, -5.2, 6, 10.4, 3), t.fillStyle="#756b60", t.fill(), t.beginPath(), t.roundRect(-2.05, -4.45, 4.1, 8.4, 2.05), t.fillStyle=["MouseMiddle", "WheelUp", "WheelDown"].some(d)?"#b58a3d":"#e0b56b", t.fill(), t.beginPath(), t.moveTo(-1.2, -.7), t.lineTo(1.2, -.7), t.strokeStyle="#a17e4f", t.lineWidth=.8, t.stroke(), t.restore(), t.strokeStyle="#7d766e", t.lineWidth=.95, t.stroke(r)
}
const Pt="#fff4df", Zt="#aa632f", Qe="#d79754";
function _(t, e, n){
  if(n===0||t===e)return t;
  if(n===1)return e;
  const s=parseInt(t.slice(1), 16), o=parseInt(e.slice(1), 16), i=r=>{
    const a=s>>r&255, l=o>>r&255;
    return Math.round(a+(l-a)*n)
  };
  return`rgb(${i(16)},${i(8)},${i(0)})`
}
export { _ as mixCoatColors };
function transparentCoatColor(color){
  return /^#[a-f\d]{6}$/i.test(color) ? color+"00" : "transparent";
}

function drawFurLight(context, path, x, y, radius){
  const light=context.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, "rgba(255,247,232,.23)");
  light.addColorStop(.48, "rgba(255,249,240,.09)");
  light.addColorStop(.7, "rgba(255,249,240,0)");
  light.addColorStop(1, "rgba(55,36,51,.17)");
  context.fillStyle=light;
  context.fill(path);
}
function re(t, e, n, s, o=0, coat){
  const portrait=coat?.custom;
  const i=t.createLinearGradient(...e, ...n);
  const r=portrait?_(coat.fur, coat.edge, .14*o):_(Qe, "#be8046", o);
  const a=portrait?_(coat.fur, coat.edge, .5+.12*o):_("#bf7c40", "#a66d39", o);
  const l=s?.71:.8, tip=coat?.paws??coat?.legs??(portrait?r:_(Pt, "#eddec6", o));
  const stops=[[0, r], [.31, r], [.33, a], [.38, a], [.4, r], [.52, r], [.54, a], [.58, a], [.6, r]];
  if(coat?.legs)stops.push([l-.02,coat.legs],[l+.045,coat.legs],[l+.105,tip]);
  else stops.push([l,r],[l+.018,tip]);
  for(const[h, u]of stops)i.addColorStop(h, u);
  return i
}
function Ze(t, e, n, s, o, i){
  const r=a=>{
    const l=1-a;
    return[0, 1].map(h=>l*l*l*e[h]+3*l*l*a*n[h]+3*l*a*a*s[h]+a*a*a*o[h])
  };
  t.save(), t.lineWidth=i, t.lineCap="butt";
  for(const[a, l, h]of[[.08, .24, Zt], [.46, .64, Zt], [.82, 1, "#efc394"]]){
    t.beginPath(), t.moveTo(...r(a));
    for(let u=1;
    u<=8;
    u++)t.lineTo(...r(a+(l-a)*u/8));
    t.strokeStyle=h, t.stroke()
  }
  t.fillStyle="#efc394", t.beginPath(), t.arc(...o, i/2, 0, 2*Math.PI), t.fill(), t.restore()
}
function bibPath(project, portrait){
  const path=new Path2D();
  if(portrait){
    path.moveTo(...project(-40, -194, 32, -169));
    path.bezierCurveTo(...project(-33, -158, 24, -139), ...project(-13, -131, 22, -93), ...project(-11, -103, 37, -78));
    path.quadraticCurveTo(...project(-7, -86, 45, -68), ...project(0, -78, 57, -64));
    path.bezierCurveTo(...project(13, -101, 72, -69), ...project(16, -145, 93, -110), ...project(42, -194, 86, -161));
    path.closePath();
    return path
  }
  path.moveTo(...project(-46, -190, 64, -141));
  path.bezierCurveTo(...project(-32, -155, 67, -122), ...project(-16, -145, 62, -107), ...project(-13, -109, 60, -98));
  path.bezierCurveTo(...project(-12, -41, 58, -92), ...project(-26, -18, 57, -83), ...project(-38, 3, 58, -75));
  path.lineTo(...project(37, 3, 80, -73));
  path.lineTo(...project(13, -109, 97, -79));
  path.quadraticCurveTo(...project(16, -144, 106, -98), ...project(48, -190, 86, -143));
  path.closePath();
  return path
}
function je(t, e, n, chest){
  const s=(o, i, r, a)=>n(M(o, r, e), M(i, a, e));
  const bib=bibPath(s, Boolean(chest));
  if(chest){
    const opacity=t.globalAlpha;
    t.save();
    t.globalAlpha=opacity*.53;
    fillFurMarking(t, bib, chest, 8.2);
    t.globalAlpha=opacity*.66;
    fillFurMarking(t, bib, chest, 3.4);
    t.restore();
    return
  }
  t.fillStyle=Pt, t.fill(bib);
  const outside=new Path2D(bib);
  outside.rect(-2048, -2048, 4096, 4096);
  t.save(), t.clip(outside, "evenodd"), t.fillStyle="#bf8046";
  for(const o of[-1, 1])for(let i=0;
  i<3;
  i++){
    const r=-130+23*i, a=-65+27*i+(o+1)*7;
    t.beginPath(), t.moveTo(...s(o*72, r, a, -192)), t.quadraticCurveTo(...s(o*53, r+15, a-6, -148), ...s(o*38, r+12, a+7, -124+i%2*11)), t.quadraticCurveTo(...s(o*55, r+24, a+10, -152), ...s(o*73, r+9, a+13, -192)), t.fill()
  }
  t.restore()
}
function jn(t, e, drawNose){
  t.fillStyle=Pt, t.beginPath(), t.moveTo(...e(-52, 42, 3)), t.bezierCurveTo(...e(-35, 36, 12), ...e(-15, 37, 24), ...e(0, 31, 28)), t.bezierCurveTo(...e(14, 37, 24), ...e(36, 36, 12), ...e(52, 42, 3)), t.lineTo(...e(65, 73, 0)), t.lineTo(...e(-65, 73, 0)), t.fill(), t.fillStyle=Zt;
  for(const n of[-15, -5, 5, 15]){
    const s=Math.abs(n)<10;
    t.beginPath(), t.moveTo(...e(n, -41, 2)), t.quadraticCurveTo(...e(n-5, -24, 16), ...e(n*.85, s?-11:-18, 21)), t.quadraticCurveTo(...e(n+4, -23, 16), ...e(n+3, -41, 2)), t.fill()
  }
  for(const n of[-1, 1])for(const s of[8, 18])t.beginPath(), t.moveTo(...e(n*57, s-8, 0)), t.quadraticCurveTo(...e(n*44, s+3, 10), ...e(n*32, s+4, 21)), t.quadraticCurveTo(...e(n*42, s+10, 12), ...e(n*57, s, 0)), t.fill();
  if(drawNose)t.fillStyle="#af6d57", t.beginPath(), t.moveTo(...e(-4, 17, 26)), t.quadraticCurveTo(...e(0, 15, 27), ...e(4, 17, 26)), t.quadraticCurveTo(...e(0, 25, 28), ...e(-4, 17, 26)), t.fill()
}
const Dt={
  black:{
    fur:"#19171b", edge:"#333036", iris:"#e5f672", whisker:"#b4aead"
  }, huangzongzi:{
    fur:Qe, edge:"#8c603d", iris:"#b7be73", whisker:"#fff5df", tabby:!0
  }, siamese:{
    fur:"#eee2cf", edge:"#6c594a", iris:"#69d1ff", whisker:"#675044", point:"#3d2c22"
  }, ragdoll:paletteFromProfile({
    source:"local",
    fur:"#f3eee6",
    edge:"#b8aa99",
    iris:"#7eb7d7",
    whisker:"#ffffff",
    point:"#8b7d70",
    faceMask:"#8b7d70",
    muzzle:"#fffdf8",
    blaze:true,
    chest:"#fffdf8",
    paws:"#fffdf8",
  }),
};
function ct(t, e, n, s, o, i, r=0){
  t.beginPath(), t.ellipse(e, n, s, o, r, 0, Math.PI*2), t.fillStyle=i, t.fill()
}
function drawFurTail(context, points, coat, radius, exposedRoot=false){
  const widths=[.78, .91, 1.12, 1.24, 1.19, .73, .16];
  const offsets=points.map(([x, y], index)=>{
    const [fromX, fromY]=points[Math.max(0, index-1)];
    const [toX, toY]=points[Math.min(points.length-1, index+1)];
    const dx=toX-fromX, dy=toY-fromY;
    const scale=radius*widths[index]/(Math.hypot(dx, dy)||1);
    return [[x-dy*scale, y+dx*scale], [x+dy*scale, y-dx*scale]];
  });
  const outer=offsets.map(([point])=>point), inner=offsets.map(([,point])=>point).reverse();
  const tail=new Path2D();
  tail.moveTo(...outer[0]);
  tail.bezierCurveTo(...outer[1], ...outer[2], ...outer[3]);
  tail.bezierCurveTo(...outer[4], ...outer[5], ...outer[6]);
  const [tipX, tipY]=points[6], [baseX, baseY]=points[5];
  const length=Math.hypot(tipX-baseX, tipY-baseY)||1;
  tail.quadraticCurveTo(tipX+3*(tipX-baseX)/length, tipY+3*(tipY-baseY)/length, ...inner[0]);
  tail.bezierCurveTo(...inner[1], ...inner[2], ...inner[3]);
  tail.bezierCurveTo(...inner[4], ...inner[5], ...inner[6]);
  if(exposedRoot){
    const [x,y]=points[0], dx=points[1][0]-x, dy=points[1][1]-y;
    const scale=radius/(Math.hypot(dx,dy)||1);
    tail.quadraticCurveTo(x-dx*scale,y-dy*scale,...outer[0]);
  }
  tail.closePath();
  const tip=coat.point??coat.fur;
  const shade=context.createLinearGradient(...points[0], ...points[6]);
  shade.addColorStop(0, coat.fur);
  shade.addColorStop(.55, _(coat.fur, tip, .78));
  shade.addColorStop(.86, tip);
  shade.addColorStop(1, _(tip, coat.edge, .26));
  context.fillStyle=shade;
  context.fill(tail);
  const edge=_(coat.edge, tip, .45);
  if(exposedRoot){
    const outline=context.createLinearGradient(...points[0], ...points[3]);
    outline.addColorStop(0,transparentCoatColor(coat.fur));
    outline.addColorStop(.45,edge);
    context.strokeStyle=outline;
  }else context.strokeStyle=edge;
  context.lineWidth=1.1;
  context.stroke(tail);
  if(coat.tabby){
    context.save();
    context.clip(tail);
    Ze(context, points[3], points[4], points[5], points[6], 2*radius);
    context.restore();
  }
}
function ts(t, e, n){
  const s=e.tail*.28, o=e.tailTip*.38;
  if(n.custom){
    drawFurTail(t, [[282, 288], [304, 289], [314, 297], [325, 279+s], [335, 262+s], [343, 252+o], [363, 252+o]], n, 9);
    return;
  }
  t.beginPath(), t.moveTo(282, 288), t.bezierCurveTo(304, 289, 314, 297, 325, 279+s), t.bezierCurveTo(335, 262+s, 343, 252+o, 363, 252+o), t.strokeStyle=n.edge, t.lineWidth=18.5, t.stroke(), t.strokeStyle=n.point??n.fur, t.lineWidth=17, t.stroke(), n.tabby&&Ze(t, [325, 279+s], [335, 262+s], [343, 252+o], [363, 252+o], 17)
}
function Ee(t, e, n, s, o, i, r){
  const a=[...ae(t, e, n, s), W(s, o, .6666666666666666), W(i, o, .6666666666666666), i];
  return{
    start:t, toe:s, end:i, curves:a, marking:r
  }
  
}
const N={
  left:Ee([175, 314], [169, 325], [178, 333], [188, 330], [195, 329], [194, 322], [183, 325]), right:Ee([265, 322], [264, 332], [276, 334], [283, 327], [288, 323], [284, 315], [277, 325])
};
function Re(t, e, n){
  for(let s=0;
  s<e.length;
  s+=3)t.bezierCurveTo(...n(...e[s]), ...n(...e[s+1]), ...n(...e[s+2]))
}
function jt(t, e, n, s){
  if(e.legs){
    const leg=t.createLinearGradient(0,s-24,0,s+5);
    leg.addColorStop(0,transparentCoatColor(e.legs));
    leg.addColorStop(.5,e.legs);
    leg.addColorStop(.73,e.legs);
    leg.addColorStop(.86,e.paws??e.legs);
    ct(t,n,s-5,14,21,leg);
    return;
  }
  if(e.paws||e.tabby){
    ct(t, n, s, 14, 14, e.paws??Pt);
    return
  }
  if(!e.point)return;
  const o=t.createLinearGradient(0, s-12, 0, s+2);
  o.addColorStop(0, e.fur), o.addColorStop(.6, e.custom?e.point:"#765e4c"), o.addColorStop(1, e.point), ct(t, n, s, 12, 10, o)
}
function tn(t){
  return[t(...N.left.end), t(209, 326, !0), t(249, 326, !0), t(...N.right.start)]
}
function en(t, e, n, s=(o, i)=>[o, i]){
  const o=(u, d)=>{
    const c=Mt(d);
    return s(u+c*e.trunk.x, d+c*(e.trunk.y+e.breath))
  }, i=kt(e);
  const body=new Path2D(), r=N;
  body.moveTo(...s(190+i.x, 148+i.y+e.breath));
  body.bezierCurveTo(...o(185, 183), ...o(169, 216), ...o(163, 254));
  body.bezierCurveTo(...o(158, 277), ...o(161, 302), ...s(...r.left.start)), Re(body, r.left.curves, s);
  const[, a, l, h]=tn(s);
  body.bezierCurveTo(...a, ...l, ...h), Re(body, r.right.curves, s);
  body.bezierCurveTo(...o(304, 295), ...o(304, 260), ...o(294, 229));
  body.bezierCurveTo(...o(288, 209), ...o(277, 176), ...s(271+i.x, 148+i.y+e.breath));
  body.closePath();
  t.fillStyle=n.fur;
  t.fill(body);
  t.strokeStyle=n.custom ? _(n.edge, n.fur, .46) : n.edge;
  t.lineWidth=1;
  t.stroke(body);
  if(n.custom||n.chest||n.point||n.legs||n.tabby||n.paws||e.rearView){
    t.save(), t.clip(body);
    const projectBib=(x, y)=>o(231+x, 330+y);
    if(e.rearView){
      drawBackMarkings(t, n.backMarkings, body, (u, v)=>{
        const angle=(u-.5)*Math.PI;
        const width=39+32*Math.sin(v*Math.PI*.65);
        return o(231+width*Math.sin(angle), 163+132*v+(1-Math.cos(angle))*(7+4*v));
      });
    }else{
      if(n.tabby)je(t, 0, projectBib);
      if(n.chest)je(t, 0, projectBib, n.chest);
    }
    if(n.custom)drawFurLight(t, body, ...o(216, 181), 151);
    jt(t, n, ...s(...r.left.marking)), jt(t, n, ...s(...r.right.marking)), t.restore()
  }
  return body;
}
function es(t, e, n, s, o, i, r, a, l){
  t.save(), t.translate(...s), t.scale(o, i), t.rotate((n<0?.12:-.1)*(1-l));
  const h=1-e.closed;
  if(h<.08)t.beginPath(), t.moveTo(-13, 2), t.quadraticCurveTo(0, 7.5, 13, 1), t.strokeStyle=r, t.lineWidth=1.35, t.stroke();
  else{
    t.scale(1, h);
    const u=-23+20*a, d=n*(11+4*l)*a;
    a>0&&(t.beginPath(), t.moveTo(-21, u+d), t.lineTo(21, u-d), t.lineTo(21, 20), t.lineTo(-21, 20), t.closePath(), t.clip()), ct(t, 0, 0, 16.4, 14.7, r), t.save(), t.clip(), ct(t, e.gaze.x*1.05, e.gaze.y*1.05, 5.3, 10.1, "#151518"), a>0&&(t.beginPath(), t.moveTo(-21, u+d), t.lineTo(21, u-d), t.strokeStyle="#2e2422", t.lineWidth=3*a, t.stroke()), t.restore()
  }
  t.restore()
}
function bt(t, e, n){
  const{
    outerBase:s, outerTip:o, outer:i, innerBase:r, innerTip:a, inner:l, tip:h
  }
  =e;
  n?(t.bezierCurveTo(...s, ...o, ...h), t.bezierCurveTo(...a, ...r, ...l)):(t.bezierCurveTo(...r, ...a, ...h), t.bezierCurveTo(...o, ...s, ...i))
}
function drawEarCoat(context, silhouette, ears, coat, pose, profile, morph){
  const color=coat.ears??(coat.custom ? coat.fur : coat.point);
  if(color){
    context.save();
    context.clip(silhouette);
    const marking=new Path2D();
    for(const ear of ears){
      if(profile>0){
        const near=ear.side<0;
        marking.moveTo(...ear.outer);
        bt(marking, ear, true);
        marking.bezierCurveTo(...morph(ear.point(24, -33), near?-25:0, near?-40:-42), ...morph(ear.point(40, -25), near?-43:13, near?-25:-40), ...ear.outer);
      }else{
        const tilt=Math.max(0, ear.side*Math.sin(pose.headYaw))*(9-12*pose.headPitch);
        marking.moveTo(...ear.tip);
        marking.bezierCurveTo(...ear.innerTip, ...ear.innerBase, ...ear.inner);
        marking.bezierCurveTo(...ear.point(24, -33), ...ear.point(40, -25-tilt), ...ear.point(50, -14-tilt));
        marking.lineTo(...ear.point(74, -10-tilt));
        marking.lineTo(...ear.point(74, -76));
        marking.lineTo(...ear.point(41, -76));
      }
      marking.closePath();
    }
    if(coat.custom)fillFurMarking(context, marking, color);
    else{
      context.fillStyle=color;
      context.fill(marking);
    }
    context.restore();
  }
  if(coat.tabby&&!coat.ears&&!coat.custom){
    context.save();
    context.clip(silhouette);
    for(const ear of ears){
      const outer=W(ear.tip, ear.outer, .7), inner=W(ear.tip, ear.inner, .7);
      context.beginPath();
      context.moveTo(...W(ear.tip, outer, .2));
      context.lineTo(...outer);
      context.lineTo(...inner);
      context.fillStyle="#e9ac83";
      context.fill();
    }
    context.restore();
  }
}
function nn(t, e, n, { tension:s=0, profile:o=0, torso:i, mirror=false, drawHeadwear } = {}){
  t.save();
  const markedFace=hasFaceMarkings(n), softFur=markedFace||Array.isArray(n.faceMarkings);
  const r=kt(e);
  t.translate(231+r.x, 126+r.y+e.breath), t.rotate(oe(e));
  const{
    project:a, contour:l, crownControl:h, cy:u, cp:d
  }
  =_e(e.headYaw, e.headPitch), c=(v, L, B)=>o===0?v:[v[0]+(L-v[0])*o, v[1]+(B-v[1])*o], f=Jt(a, -1, e.earLeft), p=Jt(a, 1, e.earRight);
  o>0&&(f.temple=c(f.temple, -46, 9), f.outer=c(f.outer, -35, -7), f.outerBase=c(f.outerBase, -37, -17), f.outerTip=c(f.outerTip, -40, -51), f.tip=c(f.tip, -34, -55), f.innerTip=c(f.innerTip, -29, -59), f.innerBase=c(f.innerBase, -10, -43), f.inner=c(f.inner, 1, -32), p.inner=c(p.inner, -7, -42), p.innerBase=c(p.innerBase, -4, -52), p.innerTip=c(p.innerTip, 1, -66), p.tip=c(p.tip, 9, -62), p.outerTip=c(p.outerTip, 15, -60), p.outerBase=c(p.outerBase, 27, -42), p.outer=c(p.outer, 30, -32), p.temple=c(p.temple, 44, -22));
  const crown = c(h, -2, -38);
  const g=new Path2D, x=c(l(-49, 42, 5), -34, 47);
  g.moveTo(...x);
  if(softFur){
    g.bezierCurveTo(...c(l(-57, 41, 4), -42, 46), ...c(l(-63, 39, 2), -50, 41), ...c(l(-62, 35, 2), -51, 37));
    g.quadraticCurveTo(...c(l(-57, 38, 2), -48, 37), ...c(l(-58, 32, 2), -47, 32));
  }
  g.bezierCurveTo(...c(l(-62, 26, 0), -52, softFur ? 30 : 37), ...f.temple, ...f.outer);
  const face=softFur ? new Path2D(g) : g;
  if(softFur){
    face.quadraticCurveTo(...c(f.point(33, -27), -17, -26), ...f.inner);
    face.quadraticCurveTo(...crown, ...p.inner);
    face.quadraticCurveTo(...c(p.point(33, -27), 15, -33), ...p.outer);
  }
  t.strokeStyle=softFur ? _(n.edge, n.fur, .4) : n.edge;
  const y=new Path2D;
  y.moveTo(...f.outer), bt(y, f, !0), y.quadraticCurveTo(...crown, ...p.inner), bt(y, p, !1);
  const b=c(l(49, 40, 5), 39, 24), m=c(l(61, 23, 0), 46, -4);
  bt(g, f, !0), g.quadraticCurveTo(...crown, ...p.inner), bt(g, p, !1);
  for(const contour of softFur ? [y, g, face] : [y, g]){
    if(softFur){
      contour.bezierCurveTo(...p.temple, ...m, ...c(l(56, 30, 1), 41, 15));
      contour.quadraticCurveTo(...c(l(57, 35, 2), 40, 20), ...c(l(61, 36, 2), 41, 22));
      contour.quadraticCurveTo(...c(l(54, 43, 4), 38, 25), ...b);
    }else contour.bezierCurveTo(...p.temple, ...m, ...b);
  }
  o<1&&(t.save(), t.globalAlpha*=1-o, t.lineWidth=.85, t.stroke(g), t.restore());
  const T=c(l(36, 56, 12), 33, 48), w=c(l(-34, 58, 12), -13, 51);
  if(softFur){
    face.bezierCurveTo(...T, ...w, ...x);
    face.closePath();
  }
  if(g.bezierCurveTo(...T, ...w, ...x), g.closePath(), t.fillStyle=n.fur, t.fill(g), o>0){
    if(t.save(), t.globalAlpha*=o, i){
      const L=new Path2D;
      L.rect(-350, -350, 700, 700), L.addPath(i.path, t.getTransform().inverse().multiply(i.transform)), t.clip(L, "evenodd")
    }
    const v=new Path2D;
    v.moveTo(...b), v.bezierCurveTo(...T, ...w, ...x), t.lineWidth=1.9, t.stroke(v), t.restore()
  }
  o>0&&(t.save(), t.globalAlpha*=o, t.lineWidth=1.9, t.stroke(y), t.restore());
  if(e.rearView){
    drawEarCoat(t, g, [f, p], n, e, o, c);
    if(n.custom)drawFurLight(t, g, -15, -19, 78);
    t.restore();
    return;
  }
  const P=e.gaze.y*.55+6*e.keyboardReady, S=Math.sin(e.headYaw);
  const nose=c(a(0, P+14, 24), 38, 26);
  if(n.point&&!softFur){
    t.save(), t.clip(g), t.save(), t.translate(...c(a(0, P+6, 17), 31, 18)), t.scale(54*u+(47-54*u)*o, 38*d);
    const v=t.createRadialGradient(0, 0, 0, 0, 0, 1);
    v.addColorStop(0, n.point), v.addColorStop(.48, "#453126"), v.addColorStop(.72, "#846b58"), v.addColorStop(1, "rgba(238,226,207,0)"), ct(t, 0, 0, 1, 1, v);
    const[L, B]=nose;
    t.restore(), t.save(), t.beginPath(), t.moveTo(L-3.1*u, B), t.quadraticCurveTo(L, B-2, L+3.1*u, B), t.quadraticCurveTo(L, B+5, L-3.1*u, B), t.fillStyle="#f6e9d8", t.fill(), t.restore(), t.restore();
  }
  if(n.tabby){
    t.save(), t.clip(face), jn(t, (v, L, B)=>c(a(v, L, B), 17+v*.65+B*.45, L*.91+7), !softFur);
    t.restore()
  }
  const k=new Path2D, E=new Path2D, G=c(a(0, P+20, 26), 26, 38), Rt=s*(u+(1.12-u)*o), ue=s*d, U=(v, L)=>[v*(1+(v<0?.07:-.46)*o), L*(v>0?1-.18*o:1)-.14*v*o], Xt=Math.min(1, s*8), En=Xt*Xt*(3-2*Xt), ce=14, fe=36, ye=8+8*s, Gt=s>0&&o>0?t.getTransform():void 0, Rn=Gt?s*(fe-ce)*Gt.b/Gt.d:0;
  const eyes=[-1, 1].map(side=>{
    const far=Math.max(0, side*S);
    return c(a(side*23+e.turn*.35, P, 16-24*far), side<0?ce:fe, side<0?ye:ye-Rn)
  });
  if(markedFace)drawFaceMarkings(t, face, n, { project:a, morph:c, gazeY:P, eyes, nose, muzzle:G, mirror });
  drawEarCoat(t, g, [f, p], n, e, o, c);
  if(softFur){
    drawFurLight(t, face, ...c(a(-14, -15, 16), -12, -9), 70);
    if(n.chest){
      const [throatX, throatY]=c(a(0, 49, 13), 14, 51);
      const throat=t.createRadialGradient(throatX, throatY, 0, throatX, throatY, 30);
      throat.addColorStop(0, n.chest);
      throat.addColorStop(1, transparentCoatColor(n.chest));
      t.save();
      t.globalAlpha*=.7;
      t.fillStyle=throat;
      t.fill(face);
      t.restore();
    }
  }
  for(const v of[-1, 1]){
    const L=Math.max(0, v*S), B=v<0, Y=eyes[B?0:1], A=Math.cos(e.headYaw+v*.29)/Math.cos(.29)*(1-.12*L), gt=B?1.02+.1*s:.32;
    if(es(t, e, v, Y, A+(gt-A)*o, d, n.iris, s, o), !B&&o===1)continue;
    const V=B?k:E;
    for(let $=0;
    $<3;
    $++){
      const Ft=25+$*5+6*e.keyboardReady, pe=-.6+$*3.4, ge=c(a(v*(29+$*.5), Ft, 31), B?0:38, 26+$*5), be=c(a(v*38, Ft+pe*.5-.45, 40), B?-11:38, 26+$*5), xe=c(a(v*($===1?48:46.5), Ft+pe, 50), B?-24:38, B?22+$*8:26+$*5);
      if(s>0){
        const[Ln, Bn]=U(v*($===1?9:7), $*2.3-2), Ut=G[0]+Ln*Rt, Kt=G[1]+Bn*ue, me=($===1?34:31)*(B?1-.15*o:1-.78*o), ve=($-1)*7;
        V.moveTo(...W(ge, [Ut, Kt], En)), V.quadraticCurveTo(...W(be, [Ut+v*me*.5, Kt+ve*.35-1], s), ...W(xe, [Ut+v*me, Kt+ve], s))
      }else V.moveTo(...ge), V.quadraticCurveTo(...be, ...xe)
    }
    
  }
  if(s>0){
    const muzzleColor=n.muzzle??n.faceMarkings?.find(marking=>marking.kind==="muzzle")?.color;
    const muzzlePath=new Path2D();
    muzzlePath.moveTo(...U(-14, -2));
    muzzlePath.quadraticCurveTo(...U(-10, -9), ...U(0, -4));
    muzzlePath.quadraticCurveTo(...U(11, -9), ...U(14, -1));
    muzzlePath.bezierCurveTo(...U(15, 8), ...U(6, 11), ...U(0, 4));
    muzzlePath.bezierCurveTo(...U(-7, 12), ...U(-17, 8), ...U(-14, -2));
    t.save();
    if(softFur)t.clip(g);
    t.translate(...G), t.scale(Rt, ue);
    if(softFur){
      t.globalAlpha*=.75;
      fillFurMarking(t, muzzlePath, muzzleColor??n.fur, 3.35);
    }else{
      t.fillStyle=n.point?"#eedcca":"#ded4c4";
      t.fill(muzzlePath);
      t.strokeStyle=n.edge, t.lineWidth=1.8, t.stroke(muzzlePath);
    }
    t.restore()
  }
  if(softFur){
    t.save(), t.clip(g), t.translate(...nose), t.scale(M(u, .78, o), d);
    t.beginPath(), t.moveTo(-3.4, 0), t.quadraticCurveTo(0, -2.3, 3.4, 0);
    t.quadraticCurveTo(0, 5, -3.4, 0), t.fillStyle="#a96c65", t.fill(), t.restore()
  }
  if(e.meow > 0){
    const [mouthX, mouthY] = meowMouth(e, a);
    const width = 3.5 + 1.4 * e.meow;
    const height = 1 + 4.4 * e.meow;
    t.save();
    t.clip(face);
    t.globalAlpha *= I(e.meow, 0, .18);
    ct(t, mouthX, mouthY, width + .75, height + .55, _(n.edge, "#af787c", .42));
    ct(t, mouthX, mouthY, width, height, "#38292e");
    t.clip();
    ct(t, mouthX, mouthY + height, width * .76, height * .53, "#c68a8e");
    t.restore();
  }
  t.lineWidth=1.35;
  for(const[v, L]of[[E, 1-o*o], [k, 1]])L!==0&&(t.save(), t.globalAlpha*=L, t.strokeStyle=n.tabby?"#f2e4cd":"#676269", t.stroke(v), t.clip(g), t.strokeStyle=n.whisker, t.stroke(v), t.restore());
  if (drawHeadwear) {
    const anchor = W(W(f.inner, crown, .5), W(crown, p.inner, .5), .5);
    // Keep the ears in front of the hat, including where they overlap in profile.
    for (const ear of [f, p]) {
      const outsideEar = new Path2D();
      outsideEar.rect(-350, -350, 700, 700);
      outsideEar.moveTo(...ear.outer);
      bt(outsideEar, ear, true);
      outsideEar.closePath();
      t.clip(outsideEar, "evenodd");
    }
    drawHeadwear(t, anchor, o);
  }
  t.restore()
}
function W(t, e, n){
  return[t[0]+(e[0]-t[0])*n, t[1]+(e[1]-t[1])*n]
}
function ae(t, e, n, s){
  const o=W(t, e, .5), i=W(e, n, .5), r=W(n, s, .5), a=W(o, i, .5), l=W(i, r, .5);
  return[o, a, W(a, l, .5), l, r, s]
}
function sn(t, e, n, s=0, o=0){
  const i=Math.hypot(e.x-t.x, e.y-t.y)||1, r=Math.hypot(n.x-e.x, n.y-e.y)||1, a={
    x:(e.x-t.x)/i, y:(e.y-t.y)/i
  }, l={
    x:(n.x-e.x)/r, y:(n.y-e.y)/r
  }, h=10.2-2.4*o, u=15+7*s, d=6.5+1.2*s, c=[t.x-a.y*u, t.y+a.x*u], f=[t.x+a.y*u, t.y-a.x*u], p=[e.x-(a.y+l.y)*d, e.y+(a.x+l.x)*d], g=[2*e.x-p[0], 2*e.y-p[1]], x=[n.x-l.y*h, n.y+l.x*h], y=[n.x+l.y*h, n.y-l.x*h], b=[x[0]+l.x*14, x[1]+l.y*14], m=[y[0]+l.x*14, y[1]+l.y*14];
  return{
    left:c, curveLeft:p, wristLeft:x, tipLeft:b, tipRight:m, wristRight:y, curveRight:g, right:f, width:h, direction:l
  }
  
}
function on(t, e, n){
  const{
    left:s, curveLeft:o, wristLeft:i, tipLeft:r, tipRight:a, wristRight:l, curveRight:h, right:u, width:d
  }
  =sn(t, e, n);
  return{
    contour:[s, W(s, o, 2/3), W(i, o, 2/3), i, ...ae(i, r, a, l), W(l, h, 2/3), W(u, h, 2/3), u], width:d
  }
  
}
function ns(t, e, n, s, o, i, r=0, a=!1, torso){
  const{
    left:l, curveLeft:h, wristLeft:u, tipLeft:d, tipRight:c, wristRight:f, curveRight:p, right:g, width:x, direction:y
  }
  =sn(e, n, s, o, r), b=new Path2D;
  if(b.moveTo(...l), b.quadraticCurveTo(...h, ...u), b.bezierCurveTo(...d, ...c, ...f), b.quadraticCurveTo(...p, ...g), o>0){
    const m=x+2*o, T=new Path2D;
    T.moveTo(-31, 8), T.bezierCurveTo(-18, 8, -13, m, -5, m), T.lineTo(0, m), T.bezierCurveTo(14, m, 14, -m, 0, -m), T.lineTo(-5, -m), T.bezierCurveTo(-13, -m, -18, -8, -31, -8), T.closePath(), b.addPath(T, {
      a:y.x, b:y.y, c:-y.y, d:y.x, e:s.x, f:s.y
    })
  }
  rn(t, b, e, n, s, x, i, r, void 0, a, torso)
}
function pawGradient(gradient, coat, fadeShoulder=false){
  const point=coat.legs??coat.point??coat.fur;
  const shoulder=fadeShoulder ? transparentCoatColor(coat.fur) : coat.fur;
  gradient.addColorStop(0, shoulder);
  if(fadeShoulder)gradient.addColorStop(.13, shoulder);
  if(fadeShoulder)gradient.addColorStop(.33, coat.fur);
  gradient.addColorStop(.44, coat.fur);
  gradient.addColorStop(.82, point);
  if(coat.paws){
    gradient.addColorStop(.85, point);
    gradient.addColorStop(.88, coat.paws);
  }
  gradient.addColorStop(1, coat.paws??point);
  return gradient
}
function ss(t, e, n, s, o, fadeShoulder){
  const i=o?.amount??0;
  if(!fadeShoulder&&!e.point&&!e.legs&&!e.paws&&(!o?.far||i===0))return e.fur;
  const r=o?.far, a=(h, u)=>h+(u-h)*i, l=t.createLinearGradient(a(n.x, s.x), a(n.y, o?.top??n.y), s.x, a(s.y, o?.bottom??s.y));
  if(e.paws||e.legs||e.custom)return pawGradient(l, e, fadeShoulder);
  if(e.point){
    const h=r?Math.max(0, (i-.9)*10):0;
    l.addColorStop(0, _(e.fur, "#b49a81", h)), l.addColorStop(a(.22, .2), _(e.fur, "#b1987e", h)), l.addColorStop(a(.49, .57), _("#d4c2ac", r?"#ac9178":e.fur, i)), l.addColorStop(a(.76, .85), _("#856a55", r?"#705945":"#b8a18a", i)), l.addColorStop(a(.98, 1), _(e.point, r?"#584333":"#79614c", i))
  }else l.addColorStop(0, _(e.fur, "#211f22", i)), l.addColorStop(1, _(e.fur, "#171619", i));
  return l
}
function fillForeleg(context, outline, centerline, width, color){
  context.fillStyle=color;
  context.fill(outline);
  if(width>0){
    context.strokeStyle=color;
    context.lineWidth=width;
    context.stroke(centerline);
  }
}
function rn(t, e, n, s, o, i, r, a=0, l, h=!1, torso){
  const u=l?.amount??0, d=1-u, c=new Path2D;
  c.moveTo(n.x, n.y), c.quadraticCurveTo(s.x, s.y, o.x, o.y);
  const f=t.createLinearGradient(n.x, n.y, o.x, o.y), pointed=r.legs||r.point, p=r.tabby?"142,96,62":pointed?"104,84,68":"234,232,227";
  f.addColorStop(.28, `rgba(${p},0)`), f.addColorStop(.55, `rgba(${p},0.65)`), f.addColorStop(1, pointed||r.tabby?r.edge:"#eeece6"), t.save(), t.globalAlpha*=d*(1-.83*a), t.strokeStyle=f, t.lineWidth=3.6, t.stroke(e), d>0&&(t.lineWidth=(i*2+3.6)*d, t.stroke(c)), t.restore();
  const blendShoulder=Boolean(torso&&r.custom&&!r.tabby&&u===0);
  const width=i*2*d;
  if(blendShoulder){
    // Fade the attachment over opaque body fur. The part beyond the torso
    // needs its own opaque fill when the foreleg reaches away from the body.
    const outside=new Path2D(torso);
    outside.rect(-C.width, -C.height, C.width*3, C.height*3);
    t.save();
    t.clip(outside, "evenodd");
    fillForeleg(t, e, c, width, ss(t, r, n, o, l, false));
    t.restore();
    t.save();
    t.clip(torso);
  }
  const g=l?.bottom??o.y, x=r.tabby?re(t, W([n.x, n.y], [o.x, g-66], u), [o.x, o.y+(g-o.y)*u], h, l?.far?u:0, r):ss(t, r, n, o, l, blendShoulder);
  fillForeleg(t, e, c, width, x);
  if(blendShoulder)t.restore();
  if(l&&u>0){
    const y=t.createLinearGradient(n.x, n.y, o.x, o.y), b=Math.max(0, (u-.83)/.17);
    y.addColorStop(0, r.edge+Math.round(255*b).toString(16).padStart(2, "0")), y.addColorStop(.18+.42*d, r.edge), t.save(), t.globalAlpha*=u, t.strokeStyle=y, t.lineWidth=l.far?1.7:1.9, t.stroke(e), t.restore()
  }
  if(a>0)for(const y of[-1, 0, 1])ct(t, o.x+y*5.4*a, o.y+(y===0?5.5:4)*a, a*4.8, a*5.1, r.paws??r.legs??(r.tabby?Pt:r.point??r.fur))
}
const Tt={
  approachEnd:1550, braceEnd:2420, duelEnd:5420, turnEnd:6e3, exitEnd:7920, watchEnd:8150, walkEnd:9250, sitEnd:10200, end:10580
};
function M(t, e, n){
  return t+(e-t)*n
}
function q(t){
  return t*t*(3-2*t)
}
function I(t, e, n){
  return Math.max(0, Math.min(1, (t-e)/(n-e)))
}
function Le(t, e, n, s){
  const o=Tt, i=q(I(n, 0, o.approachEnd)), r=q(I(n, o.approachEnd, o.braceEnd)), a=q(I(n, o.approachEnd+190, o.braceEnd)), l=q(I(n, o.duelEnd+40, o.duelEnd+365)), h=q(I(n, o.duelEnd+140, o.turnEnd)), u=I(n, o.turnEnd, o.exitEnd), d=q(I(n, o.duelEnd+100, o.duelEnd+680)), c=q(I(n, o.watchEnd, o.walkEnd)), f=q(I(n, o.walkEnd+280, o.sitEnd)), p=Math.max(-52, mt({
    x:4, y:0
  }, s).x), g=Math.min(518, mt({
    x:C.width-6, y:0
  }, s).x), x=p-140, y=q(I(n, o.walkEnd-80, o.walkEnd+420)), b=Math.max(0, mt({
    x:5, y:0
  }, s).x-4), m=M(M(M(x, 54, i), 115+b, r), 231, c), T=I(n, o.braceEnd, o.duelEnd), w=1.55*q(I(T, 0, .16))+.3*Math.sin(T*Math.PI*4), P=Math.sin(Math.PI*i)+.5*Math.sin(Math.PI*r)+Math.sin(Math.PI*c), S={
    breed:e, x:m, y:M(324, 330, c), settlingAtKeys:y>0, stand:1-f, heading:1-y, look:(.53+a*.12+d*.09-c*.21)*(1-y)*(1-f), pitch:-.035*d*(1-c), tension:a*(1-d), lean:w*a*(1-d), stride:P, step:(m-x)/86*2*Math.PI, crouch:q(I(n, o.walkEnd+130, o.walkEnd+350))*(1-f), working:q(I(n, o.sitEnd, o.end))
  }, k=344+b, E=u<.16?u*u/.32:u-.08, G=(g+136-k)*E/.92, Rt={
    breed:t, x:M(231, k, r)+G, y:M(330, 324, r), stand:r, turningToExit:h>0&&h<1, heading:M(-1, 1, h), look:M(-.53-.12*a, .6, l)*q(I(n, 470, o.approachEnd)), pitch:0, tension:a*(1-l), lean:w*a*(1-l), stride:.75*Math.sin(Math.PI*r)+.38*Math.sin(Math.PI*h)+q(I(u, 0, .16)), step:r*Math.PI*2.5+h*Math.PI+G/118*2*Math.PI, crouch:Math.sin(Math.PI*r)+.22*Math.sin(Math.PI*h), working:1-q(I(n, 540, o.approachEnd))
  };
  return{
    resident:n<o.exitEnd?Rt:null, visitor:S, leftEdge:p, rightEdge:g
  }
  
}
class os{
  chosen;
  play;
  get playing(){
    return this.play!==void 0
  }
  get duelStart(){
    return this.play?this.play.start+Tt.braceEnd:null
  }
  select(e, n, s){
    const o=this.chosen;
    this.chosen=e, s?o&&o!==e&&!this.play&&(this.play={
      from:o, to:e, start:n
    }):this.play=void 0
  }
  frame(e, n){
    const s=this.play;
    return s?e-s.start<Tt.end?Le(s.from, s.to, e-s.start, n):(this.play=void 0, this.chosen&&this.chosen!==s.to?(this.play={
      from:s.to, to:this.chosen, start:e
    }, Le(s.to, this.chosen, 0, n)):null):null
  }
  
}
const wt=new Je($e).pose;
function an(t, e){
  const n=t.working;
  if(n===1)return e;
  const s=(o, i)=>({
    x:M(o.x, i.x, n), y:M(o.y, i.y, n)
  });
  return{
    ...e, headYaw:M(t.look, e.headYaw, n), headPitch:M(t.pitch, e.headPitch, n), gaze:s({
      x:t.look*9, y:t.pitch*12
    }, e.gaze), turn:e.turn*n, headLean:s(wt.headLean, e.headLean), trunk:s(wt.trunk, e.trunk), left:{
      ...e.left, ...s(O.left, e.left)
    }, right:{
      ...e.right, ...s(O.right, e.right)
    }, closed:e.closed*n, breath:e.breath*n, tail:e.tail*n, tailTip:e.tailTip*n, earLeft:e.earLeft*n, earRight:e.earRight*n, keyboardReady:e.keyboardReady*n, mouseReach:e.mouseReach*n
  }
  
}
function Lt(t, e, n){
  const s=t.step+(n?0:Math.PI)+(e?0:Math.PI);
  return{
    x:t.stride*24*Math.sin(s), y:-t.stride*19*Math.max(0, Math.cos(s))
  }
  
}
function ln(t, coat=Dt[t.breed]){
  const e=t.stand, n=-2.4*t.stride*Math.sin(t.step)**2, s=12*t.crouch+n, o=e*t.heading*(69+t.lean), i=M(-147, -111, t.tension), r=t.settlingAtKeys?-211:-134, a=M(-204, M(r, i, Math.abs(t.heading)), e)+s, l=e*Math.min(1, Math.abs(t.look)/.49), h=t.settlingAtKeys||t.turningToExit&&coat.tabby, u=.035*t.tension+.56*t.pitch;
  return{
    bob:s, headX:o, headY:a, profile:l, nod:u, landingArms:h?fs.map(d=>ys(t, d)):void 0, landingBelly:h?cs(t):void 0, fore:Lt(t, !0, !0), hind:Lt(t, !1, !0), farFore:Lt(t, !0, !1), farHind:Lt(t, !1, !1)
  }
  
}
const lt={
  seated:[[40, -182], [34, -207, -34, -193, -43, -166], [-52, -139, -61, -115, -68, -76], [-72, -57, -70, -36, -56, -16], [-61, -11, -60, -4, -55, -1], [-52, 3, -47, 3, -43, 0], [-40, 0, -37, -3, -37, -8], [-36, -8, -34, -7, -33, -7], [-32, -7, -30, -7, -29, -8], [-29, -8, -29, -8, -29, -7], [-29, -1, -25, 3, -19, 3], [-13, 3, -9, 0, -9, -7], [26, -15, 73, -62, 63, -101], [54, -127, 46, -157, 40, -182]], walking:[[51, -159], [21, -143, -1, -170, -39, -161], [-69, -156, -84, -128, -83, -100], [-82, -71, -92, -54, -90, -18], [-91, -12, -95, -2, -85, 0], [-80, 1, -73, 1, -68, 0], [-62, -1, -63, -11, -69, -15], [-67, -38, -44, -58, -25, -83], [-11, -77, 10, -73, 18, -76], [15, -56, 23, -31, 25, -13], [21, 0, 29, 2, 40, 1], [50, 2, 55, -7, 46, -15], [48, -34, 65, -65, 75, -84], [106, -96, 89, -139, 51, -159]], braced:[[55, -148], [27, -182, 6, -197, -22, -190], [-57, -189, -82, -160, -90, -120], [-94, -95, -90, -59, -96, -16], [-99, -11, -101, -2, -91, 0], [-84, 1, -78, 1, -73, 0], [-66, -2, -69, -13, -76, -16], [-72, -42, -54, -68, -35, -83], [-18, -84, 0, -75, 12, -68], [22, -47, 32, -27, 36, -14], [34, -2, 42, 2, 52, 0], [64, 2, 70, -10, 58, -17], [53, -32, 44, -51, 46, -67], [100, -49, 96, -115, 55, -148]]
}, is=[[26, -135], [9, -148, -9, -146, -28, -136], [-47, -126, -57, -90, -52, -61], [-50, -44, -45, -23, -44, -13], [-48, -6, -46, 0, -39, 1], [-34, 2, -29, 2, -24, 0], [-17, -3, -19, -10, -24, -13], [-25, -25, -27, -33, -25, -39], [-23, -43, -17, -46, -19, -51], [-21, -37, -23, -20, -25, -13], [-29, -5, -27, 1, -18, 1], [-11, 2, -6, 0, -7, -10], [16, -18, 44, -58, 46, -83], [45, -108, 41, -124, 26, -135]], rs=[[-67, -156, -64, -142, -64, -122], [-62, -91, -59, -48, -59, -15], [-62, -10, -62, -1, -55, 0], [-50, 1, -42, 1, -38, 0], [-32, -2, -34, -12, -40, -15], [-41, -47, -39, -88, -34, -119]], as=[[22, -116, 25, -110, 26, -101], [30, -79, 34, -30, 34, -9], [32, -3, 35, 2, 41, 2], [48, 3, 54, 1, 55, -4], [56, -9, 55, -13, 53, -15], [68, -36, 73, -70, 63, -101]], ls=[[20, -117, 20, -119, 19, -119], [15, -84, 9, -36, 9, -7], [9, -1, 13, 3, 19, 3], [25, 3, 29, 0, 29, -7], [29, -39, 46, -85, 49, -119]], qt=([t, e])=>[t-231, e-330];
function hn(t){
  return[0, 3, 6].map(e=>t.slice(e, e+3).flatMap(qt))
}
const hs=[[40, -182], [28, -200, -36, -208, -41, -182], [-46, -147, -62, -114, -68, -76], [-73, -53, -70, -28, ...qt(N.left.start)], ...hn(N.left.curves)], te=[73, -35, 73, -70, 63, -101], ds=[57, -121, 46, -154, 40, -182], us=[[28, -89, 28, -82, 26, -76], [31, -56, 35, -24, ...qt(N.right.start)], ...hn(N.right.curves), [57, -31, 56, -56, 48, -77]];
function ot(t, e, n, s=!1){
  const o=t.stand, i=s?12*Math.max(0, 1-(e/37)**2):0;
  if(t.turningToExit){
    const l=s?32*Math.max(0, 1-(e/45)**2):0;
    return[e*.9, n*.67-l]
  }
  const r=Math.max(0, Math.min(1, (-n-16)/60)), a=Math.min(1, Math.max(0, (Math.abs(e)-30)/30))*Math.max(0, 1-Math.abs(n+65)/65);
  return[e*(1-.09*o*r), n+o*(Math.max(0, Math.min(1, (-n-16)/166))*(12*t.crouch-7)-15*a*r-i)]
}
function At([t, e]){
  return{
    x:t, y:e
  }
  
}
function cs(t){
  const e=tn((n, s, o)=>ot(t, n-231, s-330, o));
  return ae(...e)
}
const fs=["left", "right"].map(t=>{
  const e=Ve(wt, t), n=O[t], s=[e.x-231, e.y-330], o=[n.x-231, n.y-330], i=[(s[0]+o[0])/2+(t==="left"?-4:4), (s[1]+o[1])/2+9], r=on(At(s), At(i), At(o)).contour[6];
  return{
    start:s, control:i, end:o, toe:r
  }
  
});
function ys(t, e){
  const n=r=>At(ot(t, ...r)), s=on(n(e.start), n(e.control), n(e.end)), o=e.toe[0]-s.contour[6][0], i=e.toe[1]-s.contour[6][1];
  for(const r of s.contour)r[0]+=o, r[1]+=i;
  return s
}
function z(t, e, n, s, o=!1, i=!1){
  const r=t.stand, a=Math.abs(t.heading), l=lt.seated[n], h=lt.walking[n], u=lt.braced[n], d=is[n], c=o&&n>=2&&n<=7, f=c?rs[n-2]:u;
  let p=M(h[s], f[s], t.tension), g=M(h[s+1], f[s+1], t.tension);
  const x=g, y=n>=8, b=o?y?e.farFore:e.farHind:y?e.fore:e.hind, m=Math.max(0, Math.min(1, (x+82)/69));
  if(p+=b.x*m, g+=b.y*m, o&&(p+=(y?17:35)*(.2+.8*m)*(c?1-t.tension:1), g-=8*m), g+=(1-m)*e.bob, e.landingArms){
    const k=y&&(o||i||n>=9&&n<=11);
    let E;
    if(k){
      const G=n===8?0:1+(n-9)*3+s/2;
      E=e.landingArms[o?1:0].contour[G]
    }else if(!o&&(n===7||n===8))E=e.landingBelly[(n-7)*3+s/2];
    else{
      const G=o?us[n-2]:n===12?te:n===13?ds:hs[n];
      E=ot(t, G[s], G[s+1])
    }
    return[M(E[0], p, a), M(E[1], g, a)]
  }
  let T=l[s], w=l[s+1], P=d[s], S=d[s+1];
  if(o&&!y){
    const k=as[n-2];
    T=k[s], w=k[s+1], P+=64+16*m, S-=6*m
  }else if(y&&(o||i)){
    const k=ls[n-8];
    w=k[s+1];
    const E=Math.max(0, Math.min(1, (-w-16)/100));
    T=k[s]-(o?0:38+26*E), P+=T-l[s], S+=w-l[s+1], o&&(S-=4*m)
  }
  return[M(T, M(P, p, a), r), M(w, M(S+(1-m)*e.bob, g, a), r)]
}
function ht(t, e, n=!1){
  return{
    fore:z(t, e, 10, 4, n), hind:z(t, e, 5, 4, n)
  }
  
}
function Be(t, e, n=!1){
  const s=new Path2D;
  s.moveTo(...z(t, e, 0, 0));
  for(let o=1;
  o<lt.seated.length;
  o++){
    if(n&&o===3){
      const i=z(t, e, 2, 4), r=z(t, e, 7, 4);
      s.quadraticCurveTo(i[0], r[1], ...r), o=7;
      continue
    }
    if(n&&o===9){
      const i=z(t, e, 8, 4), r=z(t, e, 12, 4), a=18*t.stand*Math.abs(t.heading);
      s.bezierCurveTo(i[0], i[1]-a, r[0], r[1]-a, ...r), o=12;
      continue
    }
    s.bezierCurveTo(...z(t, e, o, 0), ...z(t, e, o, 2), ...z(t, e, o, 4))
  }
  return s.closePath(), s
}
function Wt(t, e, n, s, o){
  if(e.tabby)return re(t, [0, s-66], [0, s], o, o?1:0, e);
  const i=t.createLinearGradient(0, n, 0, Math.max(n+1, s));
  if(e.paws||e.legs||e.custom)return pawGradient(i, e);
  return e.point?(i.addColorStop(0, o?"#b49a81":e.fur), i.addColorStop(.57, o?"#ac9178":e.fur), i.addColorStop(.85, o?"#705945":"#b8a18a"), i.addColorStop(1, o?"#584333":"#79614c")):(i.addColorStop(0, o?"#211f22":e.fur), i.addColorStop(1, o?"#171619":e.fur)), i
}
function nt(t, e, n, s){
  const o=n?9:3, i=n?12:7, r=(h, u)=>z(t, e, h, u, s, n), a=new Path2D, l=r(o-1, 4);
  a.moveTo(...l);
  for(let h=o;
  h<=i;
  h++)a.bezierCurveTo(...r(h, 0), ...r(h, 2), ...r(h, 4));
  return a.quadraticCurveTo(l[0], Math.min(l[1]-5, -98), ...l), a.closePath(), a
}
function Ae(t, e, n, s){
  t.fillStyle=Wt(t, n, -137, s, !0), t.fill(e), t.strokeStyle=n.edge, t.lineWidth=1.7, t.stroke(e)
}
function dn(t, e, n){
  const s=new Path2D;
  s.rect(-350, -350, 700, 700), s.addPath(e, new DOMMatrix().translate(0, -240*n)), t.clip(s, "evenodd")
}
function ps(t, e, n, s){
  const o=un(e, s);
  if(n.custom){
    drawFurTail(t, o, n, M(9, 11, e.stand));
    return;
  }
  t.beginPath(), t.moveTo(...o[0]), t.bezierCurveTo(...o[1], ...o[2], ...o[3]), t.bezierCurveTo(...o[4], ...o[5], ...o[6]), t.strokeStyle=n.edge, t.lineWidth=M(18.5, 22, e.stand), t.stroke(), t.strokeStyle=n.point??n.fur, t.lineWidth=M(17, 20, e.stand), t.stroke(), n.tabby&&Ze(t, o[3], o[4], o[5], o[6], t.lineWidth)
}
function un(t, e){
  const n=[[-67, -112], [-91, -131], [-102, -162], [-99, -193], [-98, -215], [-86, -234], [-70, -239]];
  return[[51, -42], [73, -41], [83, -33], [94, -51], [104, -68], [112, -78], [132, -78]].map(([o, i], r)=>{
    const a=r/6, l=Math.abs(t.heading), h=t.heading<0?-1:1, u=n[r][1]+(1-t.tension)*21*a, d=a*4*t.stride*Math.sin(t.step-a), c=M(o*h, n[r][0], l);
    return[M(o*h, c, t.stand), M(i, M(i, u, l)+d+e.bob, t.stand)]
  })
}
function xt(ctx, pose, rig, coat, far, torso){
  const vertex=(segment, axis)=>z(pose, rig, segment, axis, far, true);
  const start=vertex(8, 4);
  const shoulder=At(W(start, vertex(12, 4), .5));
  const bend=At(W(vertex(9, 0), vertex(12, 2), .5));
  let wrist=At(W(vertex(9, 4), vertex(11, 4), .5));
  let elbow=vs(shoulder, bend, 1.5);
  const reach=far?null:rig.reach;
  let extended;
  if(reach){
    const dx=reach.target.x-shoulder.x, dy=reach.target.y-shoulder.y;
    const length=Math.hypot(dx, dy)||1;
    const extension=Math.min(125, Math.max(23, length-9))/length;
    const reachingWrist={x:shoulder.x+dx*extension, y:shoulder.y+dy*extension};
    const reachingElbow={x:M(shoulder.x,reachingWrist.x,.44)-7, y:M(shoulder.y,reachingWrist.y,.51)+21};
    extended=on(shoulder, reachingElbow, reachingWrist).contour;
    wrist=vs(wrist, reachingWrist, reach.amount);
    elbow=vs(elbow, reachingElbow, reach.amount);
  }
  // Both foreleg poses use the same cubic segments from shoulder to paw.
  const point=(segment, axis)=>{
    const normal=segment===8?start:vertex(segment, axis);
    const index=segment===8?0:1+(segment-9)*3+axis/2;
    return extended?W(normal, extended[index], reach.amount):normal;
  };
  const outline=new Path2D();
  outline.moveTo(...point(8, 4));
  for(let segment=9; segment<=12; segment++){
    outline.bezierCurveTo(...point(segment, 0), ...point(segment, 2), ...point(segment, 4));
  }
  const amount=Math.round(Math.abs(pose.heading)*255)/255;
  const shading=amount>0?{amount, far, top:far?-137:-148+rig.bob, bottom:point(10, 4)[1]}:undefined;
  rn(ctx, outline, shoulder, elbow, wrist, rig.landingArms[far?1:0].width, coat, 0, shading, far, torso);
}
function cn(t, e, n, s, chest){
  const o=n.stand*Math.abs(n.heading);
  t.save(), t.clip(e), je(t, o, (i, r)=>{
    const a=s.landingArms?ot(n, i, r):[i, r], l=Math.min(1, Math.max(0, -r/120));
    return[M(a[0], i, o), M(a[1], r+s.bob*l+(1-n.tension)*18*l, o)]
  }, chest), t.restore()
}
function cubicPoint(points, t){
  const u=1-t, a=u*u*u, b=3*u*u*t, c=3*u*t*t, d=t*t*t;
  return [0, 1].map(axis=>a*points[0][axis]+b*points[1][axis]+c*points[2][axis]+d*points[3][axis]);
}
function drawStandingBack(context, pose, rig, coat, outline){
  const amount=pose.stand*Math.abs(pose.heading);
  if(!amount||!coat.backMarkings?.length)return;
  const point=(segment,index)=>z(pose,rig,segment,index);
  const shoulders=[point(0,0),point(1,0),point(1,2),point(1,4)];
  const rump=[shoulders[3],point(2,0),point(2,2),point(2,4)];
  const flank=[point(12,4),point(8,4),point(7,4),rump[3]];
  context.save();
  context.clip(outline);
  context.globalAlpha*=q(amount);
  drawBackMarkings(context,coat.backMarkings,Be(pose,rig,true),(u,v)=>{
    const spine=v<.68 ? cubicPoint(shoulders,v/.68) : cubicPoint(rump,(v-.68)/.32*.74);
    return W(spine,cubicPoint(flank,v),flankDepth(u)*(.18+.67*amount));
  },pose.heading);
  context.restore();
}
function gs(t, e, n, s){
  const o=Math.abs(e.heading), i=1-o;
  if(o===0){
    t.save();
    t.translate(-231, -330);
    const outline=en(t, wt, s, (P, S, k=!1)=>{
      const[E, G]=ot(e, P-231, S-330, k);
      return[231+E, 330+G]
    });
    t.restore();
    const torso=new Path2D();
    torso.addPath(outline, new DOMMatrix().translate(-231, -330));
    xt(t, e, n, s, !0, torso);
    xt(t, e, n, s, !1, torso);
    return;
  }
  const r=(w, P)=>z(e, n, w, P), a=new Path2D;
  a.moveTo(...r(0, 0));
  for(let w=1;
  w<=8;
  w++)a.bezierCurveTo(...r(w, 0), ...r(w, 2), ...r(w, 4));
  const l=new Path2D(a), h=ot(e, ...qt(N.right.end)), u=lt.walking[8], d=lt.walking[12], c=[M(h[0], u[4], o), M(h[1], u[5]+n.bob, o)];
  a.lineTo(...c);
  const f=(w, P)=>{
    const S=ot(e, te[w], te[w+1]);
    return[M(S[0], M(u[4], d[4], P), o), M(S[1], M(u[5], d[5], P)+n.bob, o)]
  }, p=f(0, 1/3), g=f(2, 2/3), x=new Path2D;
  x.moveTo(...c), x.bezierCurveTo(...p, ...g, ...r(12, 4)), a.bezierCurveTo(...p, ...g, ...r(12, 4)), l.moveTo(...r(12, 4));
  for(const w of[a, l])w.bezierCurveTo(...r(13, 0), ...r(13, 2), ...r(13, 4));
  a.closePath();
  const y=nt(e, n, !1, !0), b=ht(e, n), m=ht(e, n, !0);
  t.strokeStyle=s.edge, t.lineWidth=M(1, 1.9, o), t.fillStyle=s.fur, t.fill(y), t.save(), t.globalAlpha*=o, t.fillStyle=Wt(t, s, -137, m.hind[1], !0), t.fill(y), t.restore(), t.stroke(y);
  const T=Math.min(1, i/.5);
  if(!s.tabby&&T<1){t.save(); xt(t, e, n, s, true); t.restore();}
  t.fillStyle=s.fur, t.fill(a), t.save(), t.globalAlpha*=o, (s.tabby||s.legs)&&t.clip(nt(e, n, !1, !1)), t.fillStyle=Wt(t, s, -148+n.bob, b.hind[1], !1), t.fill(a), t.restore(), s.tabby&&cn(t, a, e, n);
  drawStandingBack(t,e,n,s,a);
  if(s.chest)cn(t, a, e, n, s.chest);
  t.stroke(l), t.save(), t.globalAlpha*=i, t.stroke(x), t.restore();
  if((s.point||s.legs||s.tabby||s.paws)&&i>0){
    const w=new Path2D(a);
    w.addPath(y), t.save(), t.clip(w), t.globalAlpha*=i;
    for(const[P, S]of[[N.left, b.hind], [N.right, m.hind]]){
      const k=P.toe;
      jt(t, s, S[0]+(P.marking[0]-k[0]), S[1]+(P.marking[1]-k[1]))
    }
    t.restore()
  }
  return t.save(), s.tabby?dn(t, a, T):T<1&&(t.clip(a), t.globalAlpha*=T*T*(3-2*T)), xt(t, e, n, s, !0), t.restore(), xt(t, e, n, s, !1), a
}
function bs(t, e, s=Dt[e.breed], drawHeadwear){
  const n=ln(e,s), o=e.heading<0?-1:1;
  t.save(), t.translate(e.x, e.y), t.scale(o, 1), ps(t, e, s, n);
  const i=n.landingArms?gs(t, e, n, s):xs(t, e, n, s), r=i&&{
    path:i, transform:t.getTransform()
  };
  t.translate(o*n.headX, n.headY);
  const mirror=e.look<0, a=(mirror?-1:1)*o;
  t.scale(a, 1), t.rotate(n.nod), t.translate(-231, -126), nn(t, {
    ...wt, headYaw:Math.abs(e.look), headPitch:e.pitch, gaze:{
      x:Math.abs(e.look)*10, y:e.pitch*10
    }
    
  }, s, { tension: e.tension, profile: n.profile, torso: r, mirror, drawHeadwear }), t.restore()
}
function xs(t, e, n, s){
  const o=nt(e, n, !0, !0), i=ht(e, n, !0);
  Ae(t, nt(e, n, !1, !0), s, i.hind[1]), Ae(t, o, s, i.fore[1]);
  const r=Be(e, n), a=e.stand*Math.abs(e.heading), l=Math.max(0, 1-a/.7);
  if(s.tabby){
    const h=Be(e, n, !0), u=ht(e, n), d=nt(e, n, !1, !1), c=nt(e, n, !0, !1), f=(p, g, x)=>{
      const y=[g[0], M(g[1]-66, -118, l)];
      t.fillStyle=re(t, y, g, x, 0, s), t.fill(p);
      const b=t.createLinearGradient(...y, ...g);
      b.addColorStop(0, "transparent"), b.addColorStop(.65, s.edge), t.strokeStyle=b, t.lineWidth=1.7, t.stroke(p)
    };
    t.fillStyle=s.fur, t.fill(r), t.save(), t.clip(r), f(d, u.hind, !1), f(c, u.fore, !1), t.restore(), t.fillStyle=s.fur, t.fill(h), t.save(), t.clip(r), cn(t, h, e, n), t.restore(), t.strokeStyle=s.edge, t.lineWidth=M(1, 1.9, e.stand), t.stroke(r), l>0&&(t.save(), t.clip(r), dn(t, r, l), f(o, i.fore, !0), f(c, u.fore, !1), t.restore())
  }else{
    if(t.fillStyle=s.fur, t.fill(r), e.stand>0){
      t.save(), t.clip(r);
      const h=z(e, n, 8, 2)[0];
      for(const u of[!1, !0]){
        const d=z(e, n, u?10:5, 4);
        t.fillStyle=Wt(t, s, M(-17, -148+n.bob, e.stand), d[1], !1);
        if(s.legs)t.fill(nt(e,n,u,false));
        else if(u)t.fillRect(h, -300, 320, 410);
        else t.fillRect(-300, -300, h+300, 410);
      }
      t.restore()
    }
    t.strokeStyle=s.edge, t.lineWidth=M(1, 1.9, e.stand), t.stroke(r)
  }
  drawStandingBack(t,e,n,s,r);
  if(s.chest)cn(t, r, e, n, s.chest);
  if(s.custom)drawFurLight(t, r, 5, -139+n.bob, 145);
  if(e.tension*e.stand>.03){
    const h=z(e, n, 1, 4), u=e.tension*e.stand;
    t.save(), t.translate(...h), t.scale(u, u);
    const d=new Path2D;
    d.moveTo(-14, 4), d.quadraticCurveTo(-8, 0, -3, 0), d.lineTo(-8, -3), d.quadraticCurveTo(0, -3, 5, 0), d.lineTo(1, -4), d.quadraticCurveTo(10, -2, 17, 4);
    const c=new Path2D(d);
    c.lineTo(16, 7), c.lineTo(-14, 7), t.fillStyle=s.fur, t.fill(c), t.strokeStyle=s.edge, t.lineWidth=1.4, t.stroke(d), t.restore()
  }
  if(!s.tabby&&l>0){
    t.save(), t.globalAlpha*=l*l*(3-2*l);
    for(const h of[!0, !1]){
      h||t.clip(r);
      const u=h?o:nt(e, n, !0, !1), d=ht(e, n, h).fore, c=t.createLinearGradient(0, -118, 0, d[1]);
      if(s.paws||s.legs||s.custom)pawGradient(c, s);
      else c.addColorStop(.22, s.fur), c.addColorStop(.76, s.point?"#856a55":s.fur), c.addColorStop(1, s.point??s.fur);
      t.fillStyle=c, t.fill(u);
      const f=t.createLinearGradient(0, -118, 0, d[1]);
      f.addColorStop(.28, "transparent"), f.addColorStop(1, s.point||s.legs||s.tabby?s.edge:"#eeece6"), t.strokeStyle=f, t.lineWidth=1.7, t.stroke(u)
    }
    t.restore()
  }
  return r
}
function ms(t, e){
  const n=[];
  for(const s of[t.resident, t.visitor]){
    if(!s)continue;
    if(s.stand===0){
      const f=an(s, e);
      n.push(...ie(kt(f), f.trunk, f.tail, f.tailTip, Yt(f)));
      continue
    }
    const o=ln(s), i=s.heading<0?-1:1, r=(f, p, g, x)=>{
      const y=Math.max(t.leftEdge, s.x+i*f-g), b=Math.min(t.rightEdge, s.x+i*f+g);
      b>y&&n.push({
        kind:"ellipse", x:y, y:s.y+p-x, width:b-y, height:2*x
      })
    };
    r(i*o.headX, o.headY, 48, 44);
    const a=Math.sign(s.look)*i;
    for(const f of[-1, 1])r(i*o.headX+M(f*36, f<0?-34:6, o.profile)*a, o.headY-44, 12, 17);
    const l=z(s, o, 1, 4), h=z(s, o, 2, 4), u=z(s, o, 8, 4);
    r((h[0]+u[0]+26)/2, (l[1]+u[1])/2, Math.max(35, (u[0]+35-h[0])/2), (u[1]-l[1])/2+3);
    const d=z(s, o, 12, 4);
    r((u[0]+d[0])/2, (l[1]+d[1])/2+10, 32, 44);
    for(const[f, p]of[[3, 5], [9, 10]]){
      const g=z(s, o, f-1, 4, !1, !!o.landingArms&&p===10), x=z(s, o, p, 4);
      r((g[0]+x[0])/2, (g[1]+x[1])/2, 15, Math.abs(x[1]-g[1])/2+5), r(x[0], x[1]-4, 13, 8)
    }
    for(const f of[!1, !0]){
      const p=ht(s, o, !0), g=f?p.fore:p.hind;
      r(g[0], g[1]-4, 12, 10)
    }
    const c=un(s, o);
    for(const f of[0, 3])for(let p=1;
    p<=4;
    p++){
      const g=p/4, x=1-g, y=b=>x**3*c[f][b]+3*x*x*g*c[f+1][b]+3*x*g*g*c[f+2][b]+g**3*c[f+3][b];
      r(y(0), y(1), 10, 10)
    }
    
  }
  return n
}
function vs(t, e, n){
  return{
    x:t.x+(e.x-t.x)*n, y:t.y+(e.y-t.y)*n
  }
  
}
function Ms(t, e){
  const n=Ve(t, e), s=t[e], o=t.keyboardReady*Math.max(0, Math.min(1, (O[e].y-s.y)/48)), i={
    x:(n.x+s.x)/2+(e==="left"?-1:1)*(4+20*o), y:(n.y+s.y)/2+9+27*o
  }, r=Math.min(1, t.mouseReach/.85)*Math.max(0, Math.min(1, (n.x-s.x-8)/42));
  if(e==="right"||r===0)return{
    start:n, control:i, paw:s, grip:0
  };
  const a=n.x-s.x, l=n.y-s.y, h=Math.hypot(a, l), u=.13*Math.sqrt(Math.max(0, 98**2-(h/2)**2)), d={
    x:(n.x+s.x)/2+2*l/h*u, y:(n.y+s.y)/2-2*a/h*u
  };
  return{
    start:n, control:vs(i, d, r), paw:s, grip:r
  }
  
}
function drawSeatedForeground(context, pose, coat, torso, drawHeadwear){
  for(const side of ["left", "right"]){
    const {start, control, paw, grip}=Ms(pose, side);
    ns(context, start, control, paw, grip, coat, 0, side==="right", torso);
  }
  nn(context, pose, coat, { drawHeadwear });
}
function drawSeatedScene(context, pose, coat, input, settings, time, drawHeadwear){
  let torso;
  if(pose){
    ts(context, pose, coat);
    torso=en(context, pose, coat);
  }
  Qn(context, input, settings, time);
  Zn(context, input, time);
  if(pose)drawSeatedForeground(context,pose,coat,torso,drawHeadwear);
}

const giftAnimationMs = 1680;

function reactToWorkshop(pose, progress, giftMotion = null) {
  if (pose.pressed.size || pose.buttons.size || pose.keyboardReady > .1 || pose.mouseReach > .1) return pose;
  const glance = giftMotion === null ? beat(progress, .01, .155, .46, .71) : beat(giftMotion, 0, .16, .83, 1);
  const reach = giftMotion === null ? beat(progress, .11, .315, .37, .60) : beat(giftMotion, .10, .30, .37, .54);
  if (glance === 0 && reach === 0) return pose;
  return {
    ...pose,
    sleeping: false,
    closed: pose.closed * (1 - glance),
    headYaw: M(pose.headYaw, .68, glance),
    headPitch: M(pose.headPitch, .28, glance),
    headLean: { x: M(pose.headLean.x, 15, glance), y: M(pose.headLean.y, 7, glance) },
    gaze: { x: M(pose.gaze.x, 9, glance), y: M(pose.gaze.y, 5, glance) },
    earRight: pose.earRight - 5 * glance,
    right: vs(pose.right, { x: workshopCordEnd.x - 7, y: workshopCordEnd.y - 6 }, reach),
  };
}

function drawGroundShadow(context, x, y, width, height, opacity){
  context.save();
  context.translate(x, y);
  context.scale(width, height);
  const shade=context.createRadialGradient(0, 0, 0, 0, 0, 1);
  shade.addColorStop(0, `rgba(25,23,27,${opacity})`);
  shade.addColorStop(1, "rgba(25,23,27,0)");
  ct(context, 0, 0, 1, 1, shade);
  context.restore();
}

const floor = 330;
const catX = 231;
const range = (t, start, end) => q(I(t, start, end));
const beat = (t, start, up, down, end) => range(t, start, up) * (1 - range(t, down, end));
const approachTime = 1.43;
const peekLeaveTime = .20;
const peekWalkTime = 1.12;
const firstPawContact = .43;
const secondPawContact = 1.46;
const stepAfterPaws = 1.72;
const peekPullBackTime = .34;
const peekSeatTime = 1.15;
const peekReturnTime = 1.42;
const deskDevices = new WeakMap();

function motionDuration({ motion, edge, visible }) {
  if (motion === "peek" && edge && visible) return Infinity;
  return { arrival: 3.58, farewell: 2.10 }[motion] ?? 0;
}

function motionRoute(settings, edge, side) {
  const edgeOfScreen = edge?.side === side;
  const direction = side === "right" ? 1 : -1;
  const x = edgeOfScreen ? edge.x : direction > 0 ? C.width : 0;
  const boundary = mt({ x, y: C.anchorY }, settings.scale).x;
  const room = direction * (boundary - catX);
  // On an interior canvas boundary, finish the fade before the window can
  // crop the walking silhouette. At a display edge, the screen crops it.
  const distance = Math.max(24, room + (edgeOfScreen ? 148 : -99));
  return { direction, distance, opacity: edgeOfScreen ? () => 1 : (d) => 1 - range(d, Math.max(0, distance - 77), distance) };
}

function drawDeskShadows(ctx, pose) {
  drawGroundShadow(ctx, 257, 382, 140, 7, .1);
  drawGroundShadow(ctx, pose.mouse.x - 4, pose.mouse.y + 20, 19, 4.3, .2);
}

function deskProps(ctx, pose = wt, settings = $e, time = 10000) {
  drawDeskShadows(ctx, pose);
  drawSeatedScene(ctx, null, null, pose, settings, time);
}

function paintTail(ctx, points, coat, width = 9) {
  if (coat.custom) {
    drawFurTail(ctx, points, coat, width);
    return;
  }
  ctx.beginPath();
  ctx.moveTo(...points[0]);
  ctx.bezierCurveTo(...points[1], ...points[2], ...points[3]);
  ctx.bezierCurveTo(...points[4], ...points[5], ...points[6]);
  ctx.lineWidth = 2 * width + 1.5;
  ctx.strokeStyle = coat.edge;
  ctx.stroke();
  ctx.lineWidth = 2 * width;
  ctx.strokeStyle = coat.point ?? coat.fur;
  ctx.stroke();
  if (coat.tabby) Ze(ctx, points[3], points[4], points[5], points[6], 2 * width);
}

const seatedTailPoints = [[282, 288], [304, 289], [314, 297], [325, 279], [335, 262], [343, 252], [363, 252]];
function seatedTail(ctx, coat, t, accent = 1) {
  paintTail(ctx, seatedTailPoints.map(([x, y], index) => {
    const u = index / 6;
    const elapsed = t - u * .088;
    const envelope = beat(elapsed, .14, .34, .53, .79);
    const wave = Math.sin((elapsed - .14) * 13) * envelope * accent;
    return [x - 13 * u ** 2 * Math.abs(wave), y + u ** 1.45 * (32 * wave + 2 * Math.sin(t * 3.1))];
  }), coat, 8.5);
}

function restingPose(t, extras = {}) {
  return {
    ...wt,
    breath: .7 * Math.sin(t * 5),
    closed: beat(t, .18, .237, .257, .35),
    ...extras,
  };
}

function blendSeatedPose(live, target, blend) {
  if (!live || blend === 1) return target;
  const pose = { ...target };
  for (const key of ["left", "right", "trunk", "headLean", "gaze", "mouse"]) pose[key] = vs(live[key], target[key], blend);
  for (const key of ["headYaw", "headPitch", "breath", "closed", "earLeft", "earRight", "turn", "mouseReach", "keyboardReady", "tail", "tailTip"]) {
    pose[key] = M(live[key], target[key], blend);
  }
  return pose;
}

function frontPaws(ctx, pose, coat, torso, elbows) {
  for (const side of ["left", "right"]) {
    const { start, control, paw, grip } = Ms(pose, side);
    control.x += elbows?.[side]?.x ?? 0;
    control.y += elbows?.[side]?.y ?? 0;
    ns(ctx, start, control, paw, grip, coat, 0, side === "right", torso);
  }
}

function paintSeated(ctx, coat, t, pose, options = {}) {
  drawGroundShadow(ctx, catX, floor + 3, 78, 6, .20);
  seatedTail(ctx, coat, t, options.tail ?? 1);
  options.behind?.();
  const torso = en(ctx, pose, coat);
  if (options.devices) options.devices();
  frontPaws(ctx, pose, coat, torso, options.elbows);
  nn(ctx, pose, coat, { drawHeadwear: options.drawHeadwear });
}

function walkDistance(t, start, end, distance) {
  const amount = I(t, start, end);
  const acceleration = .22;
  return distance * (amount < acceleration ? amount ** 2 / (2 * acceleration) : amount - acceleration / 2) / (1 - acceleration / 2);
}

function footfall(distance, offset, amount, cycle = 128) {
  const progress = (distance / cycle + offset) % 1;
  const planted = .56;
  const reach = cycle * planted / 2;
  if (progress < planted) return { x: (reach - cycle * progress) * amount, y: 0 };
  const swing = (progress - planted) / (1 - planted);
  return { x: M(-reach, reach, q(swing)) * amount, y: -18 * Math.sin(Math.PI * swing) ** 1.25 * amount };
}

function paintWalkingRig(ctx, coat, t, pose, distance, face, { profile = 1, tailMotion = 1, head, tail, reach, edgeMotion = false, drawHeadwear } = {}) {
  const { stand, stride, direction, opacity } = pose;
  if (opacity <= 0) return;
  const rig = ln(pose, coat);
  Object.assign(rig, {
    fore: footfall(distance, .08, stride), farFore: footfall(distance, .58, stride),
    hind: footfall(distance, .38, stride), farHind: footfall(distance, .88, stride),
    reach,
  });
  ctx.save();
  ctx.globalAlpha *= opacity;
  if (edgeMotion) drawGroundShadow(ctx, pose.x - 2, floor + 3 * stand, M(75, 98, stand), M(6, 7, stand), M(.23, .19, stand));
  else drawGroundShadow(ctx, pose.x, floor + 3, M(78, 98, stand), 7, .19);
  ctx.translate(pose.x, pose.y);
  const points = un(pose, rig).map(([x, y], index) => {
    const u = index / 6;
    const wave = Math.sin(t * 9 - u * 2);
    const swing = x + 5 * u * wave * tailMotion;
    const tailX = direction < 0 ? M(seatedTailPoints[index][0] - catX, -swing, pose.heading) : swing;
    const idle = edgeMotion ? 0 : 2 * u ** 1.45 * Math.sin(t * 3.1);
    return [tailX, y + M(idle, 9 * u ** 1.6 * wave, tailMotion)];
  });
  paintTail(ctx, tail ?? points, coat, M(edgeMotion && coat.custom ? 9 : 8.5, 10.2, stand));
  ctx.scale(direction, 1);
  const outline = gs(ctx, pose, rig, coat);
  const torso = outline && { path: outline, transform: ctx.getTransform() };
  const turn = head?.turn ?? 1;
  ctx.translate(M(head?.x ?? rig.headX, rig.headX, turn), M(head?.y ?? rig.headY, rig.headY, turn));
  ctx.rotate(M(head?.roll ?? rig.nod, rig.nod, turn));
  ctx.translate(-catX, -126);
  nn(ctx, restingPose(t, face), coat, { profile: rig.profile * profile * turn, torso, mirror: direction < 0, drawHeadwear });
  ctx.restore();
}

function paintWalk(ctx, coat, t, start, end, route, { crouch = 0, drawHeadwear } = {}) {
  const distance = walkDistance(t, start + .06, end, route.distance);
  const stand = range(t, start, start + .30);
  const heading = range(t, start + .075, start + .42);
  const stride = range(distance, 1, 87);
  const pose = {
    x: catX + route.direction * distance, y: floor, stand, heading, stride,
    direction: route.direction, opacity: route.opacity(distance),
    look: M(crouch ? 0 : .29, .51, heading), pitch: -.035 * (crouch ? heading : 1),
    step: distance * Math.PI * 2 / 128, crouch: .27 * beat(t, start, start + .12, start + .16, start + .39) + crouch * heading,
    tension: 0, lean: 2.6, settlingAtKeys: true,
  };
  const lookBack = beat(t, start + .44, start + .62, start + .73, start + .99);
  paintWalkingRig(ctx, coat, t, pose, distance, {
    headYaw: pose.look - .22 * lookBack, headPitch: pose.pitch,
    gaze: { x: 4 * (crouch ? heading : 1) - 7 * lookBack, y: crouch ? -heading : -1 },
    closed: beat(t, start + .2, start + .27, start + .29, start + .37),
    breath: crouch ? 0 : .7 * Math.sin(t * 5), earRight: 4 * (crouch ? stand : 1) * Math.sin(t * 8),
  }, { profile: 1 - .4 * lookBack, tailMotion: crouch ? stand : 1, edgeMotion: crouch > 0, drawHeadwear });
}

function farewell(ctx, coat, t, route, live, settings, layout, drawHeadwear) {
  const start = .69;
  if (t < start) {
    const attention = range(t, .12, .58);
    const press = beat(t, .48, .62, .67, .76);
    const pose = restingPose(t, {
      headYaw: .29 * attention, headPitch: M(.04, -.035, attention),
      gaze: { x: 4 * attention, y: -attention },
      headLean: { x: 4 * press, y: 5 * press },
      trunk: { x: 2 * press, y: 6 * press },
      earRight: 8 * beat(t, .07, .19, .27, .48),
    });
    const swinging = { ...blendSeatedPose(live, pose, range(t, 0, .19)), keyboardLayout: layout };
    paintSeated(ctx, coat, t, swinging, { devices: () => deskProps(ctx, swinging, settings), drawHeadwear });
  } else {
    paintWalk(ctx, coat, t, start, 1.98, route, { drawHeadwear });
    ctx.save();
    ctx.globalAlpha *= 1 - range(t, 1.88, 2.10);
    deskProps(ctx, { ...wt, keyboardLayout: layout }, settings);
    ctx.restore();
  }
}

function placePaw(home, contact, grip, lift) {
  const paw = vs(home, contact, grip);
  paw.y -= Math.sin(Math.PI * grip) * lift;
  return paw;
}

function paintApproach(ctx, coat, t, route, drawHeadwear) {
  const remaining = walkDistance(1.28 - t, 0, 1.22, route.distance);
  const distance = route.distance - remaining;
  const stand = 1 - range(t, 1.03, approachTime);
  const heading = 1 - range(t, .97, 1.40);
  const stride = 1 - range(t, 1.02, 1.29);
  const pose = {
    x: catX + route.direction * remaining, y: floor, stand, heading, stride,
    direction: -route.direction, opacity: route.opacity(remaining),
    look: .51 * heading, pitch: -.045 * heading,
    step: distance * Math.PI * 2 / 128, crouch: .20 * beat(t, 1.04, 1.18, 1.23, approachTime),
    tension: 0, lean: 2.6, settlingAtKeys: true,
  };
  paintWalkingRig(ctx, coat, t, pose, distance, {
    headYaw: pose.look, headPitch: pose.pitch, gaze: { x: 4.2 * heading, y: -heading },
    closed: beat(t, 1.13, 1.19, 1.21, 1.29), earRight: 3.2 * heading * Math.sin(t * 8),
  }, { tailMotion: stand, drawHeadwear });
}

function getDeskDevices(layout) {
  let devices = deskDevices.get(layout);
  if (devices) return devices;
  const keys = sceneKeyboard(layout).keys.flatMap((key) => {
    if (!key.outline) return [key];
    // The carry animation uses the existing rectangular mesh. Two adjoining
    // sections preserve the visible cutout of the tall Enter on that mesh.
    const step = key.outline[2];
    const backHeight = step.y - key.y;
    return [
      { ...key, width: step.x - key.x, height: backHeight },
      { ...key, y: step.y, height: key.height - backHeight },
    ];
  });
  devices = createDeskDevices({
    board: D, keys, boardHeight: Vt, keyHeight: se, project: Q,
    camera: [zt, it + Xe, (it + Xe - D.y) * Ge], mouseRest: Wn({ x: Qt.x, y: Qt.y + 7 }),
    drawGroundShadow,
  });
  deskDevices.set(layout, devices);
  return devices;
}

function arrival(ctx, coat, t, route, layout, drawHeadwear) {
  if (t < approachTime) {
    paintApproach(ctx, coat, t, route, drawHeadwear);
    return;
  }

  const devices = getDeskDevices(layout);
  const keyboardDepth = M(359, 330, range(t, 2.10, 2.35));
  const mouseDepth = M(359, 320, range(t, 2.70, 3.05));
  const keyboard = devices.keyboard(t, keyboardDepth);
  const mouse = devices.mouse(t, mouseDepth);

  const keyboardGripAmount = beat(t, 1.43, 1.59, 2.43, 2.66);
  const mouseGripAmount = beat(t, 2.25, 2.46, 3.16, 3.43);
  const boardLook = beat(t, 1.43, 1.65, 2.28, 2.51);
  const mouseLook = beat(t, 2.24, 2.57, 3.04, 3.38);
  const headDip = 8 * range(t, 1.97, 2.34) * (1 - range(t, 3.04, 3.35));
  const leanToKeyboard = beat(t, 2.03, 2.32, 2.47, 2.71);
  const leanToMouse = beat(t, 2.66, 2.98, 3.15, 3.47);
  const pose = restingPose(t, {
    left: placePaw(O.left, mouse.grip, mouseGripAmount, 10),
    right: placePaw(O.right, keyboard.grip, keyboardGripAmount, 13),
    trunk: { x: -6 * boardLook + 6 * mouseLook + 14 * leanToKeyboard - 41 * leanToMouse,
      y: 5 * boardLook + 7 * mouseLook + 29 * leanToKeyboard + 31 * leanToMouse },
    headLean: { x: 9 * boardLook - 11 * mouseLook + 7 * leanToKeyboard - 22 * leanToMouse,
      y: 5 * boardLook + 8 * mouseLook + headDip + 12 * leanToKeyboard + 14 * leanToMouse },
    headYaw: .31 * boardLook - .30 * mouseLook,
    headPitch: .11 * boardLook + .16 * mouseLook + .027 * headDip,
    gaze: { x: 5 * boardLook - 6 * mouseLook, y: .6 * headDip + 2 * mouseLook },
    earRight: 7 * beat(t, 1.45, 1.55, 1.62, 1.76),
    earLeft: 6 * beat(t, 2.22, 2.33, 2.39, 2.52),
    closed: beat(t, 3.27, 3.33, 3.36, 3.46),
  });
  devices.shadow(ctx, keyboard, range(t, 1.77, 2.24));
  devices.shadow(ctx, mouse, range(t, 2.71, 3.04));
  paintSeated(ctx, coat, t, pose, {
    drawHeadwear,
    elbows: {
      left: { x: 12 * leanToMouse, y: 13 * mouseGripAmount },
      right: { x: 9 * leanToKeyboard, y: 21 * keyboardGripAmount },
    },
    behind: () => {
      devices.paint(ctx, keyboard, false);
      devices.paint(ctx, mouse, false);
    },
    devices: () => {
      devices.paint(ctx, keyboard, true);
      devices.paint(ctx, mouse, true);
    },
  });
}

function edgeModelX(edge, scale) {
  return mt({ x: edge.x, y: C.anchorY }, scale).x;
}

function schedulePeek(after, previous) {
  const kinds = ["ear", "eyes", "tail"].filter((kind) => kind !== previous?.kind);
  const kind = kinds[Math.floor(Math.random() * kinds.length)];
  const start = after + (previous ? M(2.1, 4.2, Math.random()) : M(.40, 1.08, Math.random()));
  const duration = { ear: 1.05, eyes: 2.82, tail: 1.31 }[kind] + Math.random() * (kind === "eyes" ? .85 : .23);
  return { kind, start, duration };
}

function advancePeek(playback, cursor, scale, seconds) {
  const { edge, reach, scout } = playback;
  if (!edge || reach?.returnAt != null) return;
  const valid = Number.isFinite(cursor?.x) && Number.isFinite(cursor?.y)
    && !(cursor.x === -1e4 && cursor.y === -1e4);
  const target = valid ? mt(cursor, scale) : null;
  const dt = seconds - (playback.pointerSampleTime ?? seconds);
  playback.pointerSampleTime = seconds;
  if (target) {
    playback.pointerAtHide ??= cursor;
    const { x, y } = playback.pointerAtHide;
    playback.pointerMoved ||= Math.hypot(cursor.x - x, cursor.y - y) >= 5;
    playback.lookTarget = playback.lookTarget
      ? vs(playback.lookTarget, target, 1 - Math.exp(-dt / .075)) : target;
  }
  if (seconds < peekWalkTime) return;
  if (reach?.cancelAt != null) {
    if (seconds >= reach.cancelAt + peekPullBackTime) {
      playback.reach = undefined;
      playback.scout = schedulePeek(seconds, scout);
    }
    return;
  }
  const inward = target && (target.x - edgeModelX(edge, scale)) * (edge.side === "left" ? 1 : -1);
  const nearby = target && inward >= 0 && inward <= 142 && target.y >= 142 && target.y <= 389;
  if (!reach) {
    if (seconds >= scout.start + scout.duration) playback.scout = schedulePeek(seconds, scout);
    if (nearby && playback.pointerMoved) playback.reach = { start: seconds, target, lastNearby: seconds };
    return;
  }
  if (nearby) {
    reach.target = vs(reach.target, target, 1 - Math.exp(-dt / .054));
    reach.lastNearby = seconds;
  }
  const t = seconds - reach.start;
  reach.firstTouch ||= nearby && t >= firstPawContact && t <= .75;
  reach.secondTouch ||= nearby && t >= secondPawContact && t <= stepAfterPaws;
  if (nearby && reach.firstTouch && reach.secondTouch && t >= stepAfterPaws) {
    reach.returnAt = seconds;
  } else if (seconds - reach.lastNearby > .15 || t >= 2.03) {
    reach.cancelAt = seconds;
  }
}

function peekAt({ kind, duration }, t, remaining) {
  const ear = kind === "ear" ? remaining * beat(t, 0, .31, duration - .32, duration) : 0;
  const eyes = kind === "eyes" ? remaining * beat(t, 0, .44, duration - .43, duration) : 0;
  const tail = kind === "tail" ? remaining * beat(t, 0, .34, duration - .32, duration) : 0;
  const twitch = beat(t, .31, .43, .49, .64);
  return {
    active: ear > 0 || eyes > 0 || tail > 0, tail, eyes,
    bodyInset: 138 - 52 * eyes,
    inset: 76 - 35 * ear - 103 * eyes,
    height: 181 + 22 * ear - 17 * eyes,
    roll: .58 * ear + (.19 + .045 * Math.sin(t * 2.5)) * eyes,
    yaw: .09 * ear + .12 * eyes,
    pitch: .06 * ear - .045 * eyes,
    blink: eyes * beat(t, 1.32, 1.39, 1.42, 1.53),
    flick: (ear * 8 + eyes * 4) * twitch,
  };
}

const peekingTailPoints = [[70, 303], [50, 309], [28, 309], [11, 291], [-2, 260], [-31, 253], [-48, 264]];
function paintPeekingCat(ctx, coat, edge, outward, { seconds, scout: gesture, reach, lookTarget, returnSeconds }, drawHeadwear) {
  const t = reach ? (reach.cancelAt ?? seconds) - reach.start : 0;
  const remaining = reach?.cancelAt == null ? 1 : 1 - range(seconds, reach.cancelAt, reach.cancelAt + peekPullBackTime);
  const waiting = seconds - gesture.start;
  const scout = peekAt(gesture, waiting, remaining);
  if (!reach && !scout.active) return;

  // Both swipes grow from the same shoulder. The second paw lowers into the first step.
  const attention = remaining * range(t, 0, .24);
  const stepTime = returnSeconds ?? 0;
  const turn = range(stepTime, .04, .46);
  const walkInset = 54;
  const distance = (walkInset - outward * (catX - edge)) * range(stepTime, 0, 1.06);
  const x = edge + outward * (M(scout.bodyInset, walkInset, attention) - distance);
  const lookDown = beat(stepTime, .60, .83, .96, peekSeatTime);
  const stand = M(.94, 1, turn) * (1 - range(stepTime, .51, peekSeatTime));
  const heading = M(.76, 1, turn) * (1 - range(stepTime, .54, 1.08));
  const stride = range(distance, 0, 27) * (1 - range(stepTime, .68, 1.07));
  const recoil = beat(t, .64, .82, .89, 1.10) * attention;
  const spring = beat(t, .99, 1.16, 1.26, 1.50) * attention;
  const pose = {
    x, y: floor, direction: -outward, opacity: 1, stand, heading, stride,
    look: .48 * heading, pitch: -.034 * heading + .12 * lookDown,
    step: distance * Math.PI * 2 / 128,
    crouch: M(.19 + .25 * attention + .25 * recoil + .28 * spring, 0, turn) + .22 * lookDown,
    tension: 0, lean: 2.6, settlingAtKeys: true,
  };
  const first = beat(t, .09, firstPawContact, .61, .92);
  const second = beat(t, 1.04, secondPawContact, 1.70, 2.05);
  const paw = remaining * (first + second);
  const lift = 16 * beat(t, 1.07, 1.22, 1.33, secondPawContact);
  const tail = scout.tail * (1 - attention);
  const headInset = M(scout.inset, -13 + 7 * recoil - 5 * second, attention);
  const headHeight = M(scout.height, 174 + 7 * spring + 4 * recoil, attention);
  const gazeX = lookTarget ? Math.tanh(((edge - lookTarget.x) * outward + headInset) / 110) : .4;
  const gazeY = lookTarget ? Math.tanh((lookTarget.y - headHeight - 16) / 105) : 0;
  const focus = Math.max(scout.eyes, attention);
  paintWalkingRig(ctx, coat, seconds, pose, distance, {
    headYaw: M(scout.yaw + (.19 + .12 * attention) * gazeX * focus, pose.look, turn),
    headPitch: M(scout.pitch + (.16 + .11 * attention) * gazeY * focus, pose.pitch, turn),
    gaze: {
      x: M(M(2, 9 * gazeX, focus), 4 * heading, turn),
      y: M(M(1, 7 * gazeY, focus), 3 * lookDown - heading, turn),
    },
    closed: scout.blink * (1 - attention) + attention * beat(t, .76, .83, .86, .95)
      + beat(stepTime, .90, .96, .99, 1.11),
    breath: 0,
    earRight: M(scout.flick, 6 * beat(t, .02, .14, .20, .34) + 4 * spring, attention),
  }, {
    head: {
      x: (edge + outward * headInset - x) * -outward,
      y: headHeight - floor,
      roll: M(scout.roll, .16 + .14 * recoil - .08 * second, attention),
      turn,
    },
    tail: tail ? peekingTailPoints.map(([px, py], index) => {
      const u = index / 6;
      return [edge + outward * (px + (1 - tail) * 76) - x, py - floor + 20 * u ** 1.5 * Math.sin(waiting * 9 - u * 2)];
    }) : null,
    tailMotion: stand,
    reach: paw ? { amount: paw, target: { x: (reach.target.x - x) * -outward, y: reach.target.y - floor - lift } } : null,
    edgeMotion: true,
    drawHeadwear,
  });
}

function paintEdgeMotion(ctx, coat, settings, playback, currentPose, time, drawHeadwear) {
  const { seconds, edge, live, returnSeconds } = playback;
  const outward = edge.side === "right" ? 1 : -1;
  const x = edgeModelX(edge, settings.scale);
  ctx.save();
  ctx.beginPath();
  if (edge.side === "right") ctx.rect(x - 2000, -1000, 2000, 2400);
  else ctx.rect(x, -1000, 2000, 2400);
  ctx.clip();

  const desk = { ...wt, mouse: live.mouse, keyboardLayout: currentPose.keyboardLayout };
  const releasing = seconds < peekLeaveTime;
  if (releasing || returnSeconds >= peekSeatTime) {
    const seated = releasing
      ? blendSeatedPose(live, desk, range(seconds, 0, peekLeaveTime))
      : blendSeatedPose(desk, currentPose, range(returnSeconds, peekSeatTime, peekReturnTime));
    drawGroundShadow(ctx, 229, floor, 75, 6, .23);
    drawDeskShadows(ctx, seated);
    drawSeatedScene(ctx, seated, coat, seated, settings, time, drawHeadwear);
  } else {
    if (seconds < peekWalkTime) {
      const route = motionRoute(settings, edge, edge.side);
      paintWalk(ctx, coat, seconds, peekLeaveTime, peekWalkTime, route, { crouch: .32, drawHeadwear });
    } else {
      paintPeekingCat(ctx, coat, x, outward, playback, drawHeadwear);
    }
    deskProps(ctx, desk, settings, time);
  }
  ctx.restore();
}

function paintPresence(ctx, coat, settings, playback, currentPose, time, drawHeadwear) {
  const { motion, edge, seconds, live } = playback;
  const layout = currentPose.keyboardLayout;
  if (motion === "arrival") arrival(ctx, coat, seconds, motionRoute(settings, edge, "left"), layout, drawHeadwear);
  else if (motion === "peek" && edge) paintEdgeMotion(ctx, coat, settings, playback, currentPose, time, drawHeadwear);
  else farewell(ctx, coat, seconds, motionRoute(settings, edge, edge?.side ?? "right"), live, settings, layout, drawHeadwear);
}

function paletteFromProfile(cat){
  return {
    fur:cat.fur||"#19171b",
    edge:cat.edge||"#333036",
    iris:cat.iris||"#e5f672",
    whisker:cat.whisker||"#b4aead",
    custom:cat.source!=="plugin",
    point:cat.point||undefined,
    legs:cat.legs,
    tabby:cat.tabby,
    ears:cat.ears??(cat.faceMarkings==null ? cat.point : undefined),
    faceMask:cat.faceMask,
    muzzle:cat.muzzle,
    blaze:cat.blaze,
    chest:cat.chest,
    paws:cat.paws,
    faceMarkings:cat.source==="plugin"?undefined:cat.faceMarkings,
    backMarkings:Array.isArray(cat.backMarkings)?cat.backMarkings:undefined,
  };
}

export function renderChristmasWorkshopCard(settings) {
  const profile = settings.customCats?.find((cat) => cat?.id === settings.breed);
  const builtIn = Object.hasOwn(Dt, settings.breed) ? settings.breed : "black";
  const coat = profile ? paletteFromProfile(profile) : Dt[builtIn];
  const name = profile?.name || translate(Dn[builtIn]);

  const card = document.createElement("canvas");
  card.width = 1200;
  card.height = 800;
  const context = card.getContext("2d");
  const paper = context.createRadialGradient(575, 317, 90, 600, 382, 760);
  paper.addColorStop(0, "#FFF9EB");
  paper.addColorStop(.73, "#F6E9D0");
  paper.addColorStop(1, "#EAD3B0");
  context.fillStyle = paper;
  context.fillRect(0, 0, card.width, card.height);
  context.lineWidth = 3;
  context.strokeStyle = "#315B49";
  context.strokeRect(34, 34, 1132, 732);
  context.lineWidth = 1;
  context.strokeStyle = "#B88753";
  context.strokeRect(43, 43, 1114, 714);

  context.fillStyle = "#315B49";
  context.textAlign = "center";
  context.textBaseline = "middle";
  context.font = '600 57px Georgia, "Noto Serif CJK SC", "Songti SC", serif';
  context.fillText(translate("Season’s greetings from Catz"), 600, 111, 1010);
  context.fillStyle = "#863E45";
  context.font = '500 25px "Avenir Next", "Noto Sans CJK SC", system-ui, sans-serif';
  context.fillText(name, 600, 161, 910);

  context.translate(145, 73);
  context.scale(1.66, 1.66);
  context.lineJoin = context.lineCap = "round";
  const pose = { ...wt, headYaw: .10, gaze: { x: 2.5, y: 1 } };
  drawChristmasTree(context);
  drawGroundShadow(context, 229, 330, 75, 6, .23);
  drawDeskShadows(context, pose);
  drawSeatedScene(context, pose, coat, pose, $e, 10000, drawChristmasHat);
  drawChristmasGarland(context, 1);
  drawChristmasGift(context, 1);
  return card;
}

export function drawDesktopIcon(canvas, coat=Dt.black){
  const context=canvas.getContext("2d");
  context.save();
  context.setTransform(canvas.width/64,0,0,canvas.height/64,0,0);
  context.clearRect(0,0,64,64);
  const fur=parseInt(coat.fur.slice(1),16);
  const lightness=.213*(fur>>16&255)+.715*(fur>>8&255)+.072*(fur&255);
  context.fillStyle=lightness>155?"#343e38":"#f5eee1";
  context.beginPath();
  context.moveTo(15,1);
  context.arcTo(63,1,63,63,14);
  context.arcTo(63,63,1,63,14);
  context.arcTo(1,63,1,1,14);
  context.arcTo(1,1,63,1,14);
  context.closePath();
  context.fill();
  context.translate(32,33);
  context.scale(.44,.44);
  context.translate(-231,-121);
  context.lineJoin=context.lineCap="round";
  nn(context,wt,coat);
  context.restore();
}

export function defaultMenuCat() {
  return { coat: Dt.black, label: Dn.black, custom: false };
}

function desktopIconPixels(coat){
  const size=32;
  const artwork=document.createElement("canvas");
  artwork.width=artwork.height=size*2;
  drawDesktopIcon(artwork,coat);
  const icon=document.createElement("canvas");
  icon.width=icon.height=size;
  const pixels=icon.getContext("2d");
  pixels.drawImage(artwork,0,0,size,size);
  return Array.from(pixels.getImageData(0,0,size,size).data);
}

function drawRearCat(context, coat){
  const pose={...wt,rearView:true};
  en(context,pose,coat);
  nn(context,pose,coat);
  // The tail emerges from the visible rump and lies over the haunches.
  const haunches=new Path2D();
  haunches.moveTo(187,267);
  haunches.bezierCurveTo(178,279,179,302,191,315);
  haunches.moveTo(274,267);
  haunches.bezierCurveTo(284,280,284,299,272,316);
  context.strokeStyle=_(coat.fur,coat.edge,.28);
  context.lineWidth=1.1;
  context.stroke(haunches);
  drawFurTail(context,[[233,284],[231,302],[246,313],[270,311],[298,310],[316,300],[322,286]],coat,10,true);
}

export function createCatStudioPreview(canvas){
  const context=canvas.getContext("2d");
  if(!context)throw new Error("Canvas 2D is not available on this system.");
  return (profile,view="front")=>{
    const coat=paletteFromProfile(profile);
    const scale=Math.min(canvas.width/278,canvas.height/286);
    context.save();
    context.setTransform(1,0,0,1,0,0);
    context.clearRect(0,0,canvas.width,canvas.height);
    context.translate(canvas.width/2,canvas.height/2+128*scale);
    context.scale(scale,scale);
    context.lineJoin="round";
    context.lineCap="round";
    if(view==="side"){
      drawGroundShadow(context,0,0,94,5,.17);
      bs(context,{x:0,y:0,stand:1,heading:1,look:.61,pitch:0,tension:0,lean:0,
        stride:0,step:0,crouch:0},coat);
    }else{
      context.translate(-250,-330);
      drawGroundShadow(context,231,330,73,5,.17);
      if(view==="back")drawRearCat(context,coat);
      else{
        ts(context,wt,coat);
        const torso=en(context,wt,coat);
        drawSeatedForeground(context,wt,coat,torso);
      }
    }
    context.restore();
  };
}

export function createPetPreview(canvas){
  const context=canvas.getContext("2d");
  if(!context)throw new Error("Canvas 2D is not available on this system.");
  return ({x=0, y=0, closed=0}={})=>{
    const pose={
      ...wt,
      headYaw:x*.44,
      headPitch:y*.23,
      gaze:{x:x*7, y:y*5},
      turn:x*4.9,
      closed,
    };
    const scale=Math.min(canvas.width/380, canvas.height/358);
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, canvas.width, canvas.height);
    context.save();
    context.translate(canvas.width/2-239*scale, canvas.height/2-223*scale);
    context.scale(scale, scale);
    context.lineJoin="round";
    context.lineCap="round";
    drawGroundShadow(context, 229, 330, 75, 6, .23);
    drawGroundShadow(context, 257, 382, 140, 7, .1);
    drawGroundShadow(context, pose.mouse.x-4, pose.mouse.y+20, 19, 4.3, .2);
    drawSeatedScene(context, pose, Dt.black, pose, {showKeyLabels:false}, 135);
    context.restore();
  };
}

export function createChristmasWorkshopPreview(canvas) {
  const context = canvas.getContext("2d");
  const motion = createWorkshopMotion();
  const systemReducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  let settings, coat, appearance, paintedAppearance, paintedProgress;
  let frame = 0;
  let disposed = false;

  function render(now) {
    const progress = motion.sample(now);
    if (progress !== paintedProgress || appearance !== paintedAppearance) {
      paintedProgress = progress;
      paintedAppearance = appearance;
      context.setTransform(1, 0, 0, 1, 0, 0);
      context.clearRect(0, 0, canvas.width, canvas.height);
      const scale = canvas.width / 490;
      context.setTransform(scale, 0, 0, scale, 0, 0);
      context.translate(-29, -46);
      context.lineJoin = context.lineCap = "round";
      const pose = reactToWorkshop(wt, progress);
      drawChristmasWorkshop(context, progress, null, (headwear) => {
        drawGroundShadow(context, 229, 330, 75, 6, .23);
        drawDeskShadows(context, pose);
        drawSeatedScene(context, pose, coat, pose, settings, 10000, headwear);
      });
    }
    if (motion.running && !frame) {
      frame = requestAnimationFrame((time) => {
        frame = 0;
        render(time);
      });
    } else if (!motion.running && frame) {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function sync(next) {
    if (disposed) return;
    settings = next;
    const profile = settings.customCats?.find((cat) => cat?.id === settings.breed);
    coat = profile ? paletteFromProfile(profile) : Dt[settings.breed] ?? Dt.black;
    appearance = JSON.stringify([settings.breed, settings.showKeyLabels, coat]);
    const now = performance.now();
    motion.set(settings.christmasTheme, now, settings.reducedMotion || settings.paused || systemReducedMotion.matches);
    render(now);
  }

  const onMotionPreference = () => { if (settings) sync(settings); };
  systemReducedMotion.addEventListener("change", onMotionPreference);
  return {
    sync,
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      systemReducedMotion.removeEventListener("change", onMotionPreference);
    },
  };
}

class Ts{
  canvas;
  ctx;
  constructor(e){
    this.canvas=e;
    const n=e.getContext("2d");
    if(!n)throw new Error("Canvas 2D is not available on this system.");
    this.ctx=n, this.resize()
  }
  resize(){
    const e=Math.min(window.devicePixelRatio||1, 2.5);
    this.canvas.width=Math.round(C.width*e), this.canvas.height=Math.round(C.height*e), this.canvas.style.width="100%", this.canvas.style.height="100%"
  }
  clear(){
    this.ctx.setTransform(1, 0, 0, 1, 0, 0);
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height);
  }
  draw(e, n, s, o=null, playback=null, workshopProgress=0, giftFrame=null){
    const i=this.ctx, r=this.canvas.width/C.width;
    i.setTransform(r, 0, 0, r, 0, 0), i.clearRect(0, 0, C.width, C.height), i.save(), i.translate(C.anchorX, C.anchorY), i.scale(n.scale*ut, n.scale*ut), i.translate(-230, -405), i.lineJoin="round", i.lineCap="round";
    if(playback){
      paintPresence(i, Dt[n.breed], n, playback, e, s, workshopHeadwear(workshopProgress));
      i.restore();
      return;
    }
    drawChristmasWorkshop(i, workshopProgress, giftFrame, (drawHeadwear) => {
      const a=o?new Path2D:null;
      if(o&&a){
        a.rect(o.leftEdge, -480, o.rightEdge-o.leftEdge, 3*C.height), i.save(), i.clip(a);
        for(const u of[o.resident, o.visitor])u&&drawGroundShadow(i, u.x, u.y, 75, 6, .23);
        i.restore()
      }else drawGroundShadow(i, 229, 330, 75, 6, .23);
      drawDeskShadows(i, e);
      let l=o?null:e, h=Dt[n.breed];
      if(o&&a){
        const{
          resident:u, visitor:d
        }
        =o;
        i.save(), i.clip(a);
        const c=u&&u.y>d.y?[d, u]:[u, d];
        for(const f of c)f&&(f.stand>0?bs(i, f, Dt[f.breed], drawHeadwear):(l=an(f, e), h=Dt[f.breed]));
        i.restore()
      }
      drawSeatedScene(i, l, h, e, n, s, drawHeadwear);
    });
    !o&&n.showKeyBubbles&&!e.privacy&&!e.paused&&this.drawBubbles(e, s), !o&&e.sleeping&&this.drawSleep(n.reducedMotion?0:e.time), i.restore()
  }
  roundRect(e, n, s, o, i, r, a){
    const l=this.ctx;
    l.beginPath(), l.roundRect(e, n, s, o, i), l.fillStyle=r, l.fill(), a&&(l.strokeStyle=a, l.lineWidth=1.5, l.stroke())
  }
  drawBubbles(e, n){
    const s=this.ctx;
    e.bubbles.forEach(o=>{
      const i=Math.max(0, (n-o.atMs)/1e3), r=Math.min(1, i*10)*Math.min(1, (Ne(o.code)/1e3-i)*3);
      if(r<=0)return;
      const a=inputBubbleLabel(o.code, e.keyboardLayout);
      const legendFont = e.keyboardLayout.byCode.get(o.code)?.usesEastAsianFont ? eastAsianKeyboardLegendFont : defaultKeyboardLegendFont;
      s.save(), s.globalAlpha=r, s.font="600 14px " + legendFont;
      const l=Math.max(28, s.measureText(a).width+18), h=o.x+Math.sin(o.id*2.4)*i*9, u=o.y-i*65;
      this.roundRect(h-l/2, u+3, l, 25, 8, "#595459"), this.roundRect(h-l/2, u, l, 25, 8, "#fffdf6", "#b0aaab"), s.fillStyle="#302d32", s.textAlign="center", s.textBaseline="middle", s.fillText(a, h, u+12), s.restore()
    })
  }
  drawSleep(e){
    const n=this.ctx;
    n.save(), n.font="600 15px Georgia, serif", n.fillStyle="#6d9475", n.globalAlpha=.5+Math.sin(e*1.5)*.2, n.fillText("z", 283, 134+Math.sin(e)*3), n.font="600 10px Georgia, serif", n.fillText("z", 295, 118+Math.sin(e+1)*3), n.restore()
  }
  
}

const ws="/assets/meow-handover.wav", ze=(Tt.duelEnd-Tt.braceEnd)/1e3;
class Ss{
  context;
  recording;
  source;
  cue=null;
  revision=0;
  sync(e, n){
    const s=e!==null&&n<e+ze*1e3?e:null;
    if(s===this.cue)return;
    this.cue=s;
    const o=++this.revision;
    this.source&&(this.source.stop(), this.source.disconnect(), this.source=void 0), s!==null&&this.play(s, o).catch(i=>console.warn("Duel voice failed to play", i))
  }
  async play(e, n){
    const s=this.context??=new AudioContext;
    this.recording??=fetch(ws).then(h=>{
      if(!h.ok)throw new Error("Could not load the meow recording");
      return h.arrayBuffer()
    }).then(h=>s.decodeAudioData(h)).catch(h=>{
      throw this.recording=void 0, h
    });
    const[o]=await Promise.all([this.recording, s.state==="running"?void 0:s.resume()]);
    if(n!==this.revision)return;
    const i=(e-performance.now())/1e3, r=Math.max(0, -i), a=Math.min(ze, o.duration)-r;
    if(a<=0)return;
    const l=s.createBufferSource();
    l.buffer=o, l.connect(s.destination), l.start(s.currentTime+Math.max(0, i), r, a), this.source=l
  }
  dispose(){
    this.sync(null, performance.now()), this.context&&this.context.close()
  }
  
}
export function mountDesktopPet(fn){
  document.body.classList.toggle("preview", !F);
  document.documentElement.classList.toggle("tauri-shell", F);
  fn.style.setProperty("--stage-width", C.width+"px");
  fn.innerHTML=`
  <div class="preview-heading"><span class="brand-mark">${Me}</span><div><h1>${vt}</h1><p>A tiny cat who keeps you company while you type.</p></div></div>
  ${F ? "" : `<section class="preview-workshop" aria-label="Christmas workshop">
    <div class="preview-workshop-actions">
      <button type="button" id="preview-workshop-try">Try the Christmas workshop</button>
      <button type="button" id="preview-workshop-open" hidden>Open the gift</button>
      <button type="button" id="preview-workshop-save" hidden>Write a Christmas card</button>
    </div>
    <p class="preview-workshop-feedback" id="preview-workshop-feedback" role="status"></p>
  </section>`}
  <div class="stage-shell">
    <section class="pet-stage" aria-label="${vt} desktop companion">
      <canvas id="pet" role="img" aria-label="Desktop cat"></canvas>
      <button type="button" class="workshop-gift" id="workshop-gift" aria-label="Open the gift" hidden></button>
      <div class="notification-stack" id="pet-notifications" aria-live="polite"></div>
      <div class="cat-speech-layer" id="pet-speech" aria-live="polite"></div>
      <div class="preview-tag"><span></span>Browser preview · This page only</div>
      <div class="pet-controls">
        <span class="status-pill" id="status" hidden><span class="status-dot"></span><span id="status-text"></span></span>
        <button class="icon-button recover-trigger" id="recover-interaction" aria-label="Turn off passthrough and restore interaction" title="Turn off passthrough and restore interaction" hidden>${Me}<span>Restore</span></button>
      </div>
      <div class="toast" id="toast" role="status" hidden></div>
    </section>
  </div>
  <section class="preview-footer" aria-label="Preview controls"><div class="demo-buttons"><button data-demo="typing">Try typing</button><button data-demo="hold">Hold keys</button><button data-demo="mouse">Move mouse</button><button data-demo="petting">Pet the cat</button><button id="preview-prefs">Settings</button></div><p>This is an appearance and interaction preview. Global input sync, transparent overlay and passthrough need the desktop app.</p></section>
`;
  const X=t=>document.querySelector(t), Ct=X("#pet"), yn=new Ts(Ct), stage=X(".pet-stage");
  const systemReducedMotion=matchMedia("(prefers-reduced-motion: reduce)");
  const giftButton = X("#workshop-gift");
  const workshopSection = X(".preview-workshop");
  const tryButton = X("#preview-workshop-try");
  const openButton = X("#preview-workshop-open");
  const saveButton = X("#preview-workshop-save");
  const workshopFeedback = X("#preview-workshop-feedback");
  const workshopMotion = createWorkshopMotion();
  let workshop = null;
  let workshopProgress = 0;
  let giftArtwork = null;
  let giftReset = null;
  let giftRegion;
  let giftScale;
  let unlistenGift;
  let presencePlayback=null, lastPresenceId=-1;
  let R={
    ...$e
  };
  function registerPalette(cat, defaultName){
    Dt[cat.id]=paletteFromProfile(cat);
    Dn[cat.id]=cat.name||defaultName
  }
  function registerPluginBreed(cat){
    if(!cat?.id)return;
    registerPalette(cat, "Plugin cat");
    R.customCats=[...(R.customCats||[]),cat]
  }
  function selectPluginBreed(e){
    if(Dt[e])R={
      ...R, breed:e
    }, It(R)
  }
  const pluginHost=new CatzPluginHost({
    invoke:F?window.__TAURI_INTERNALS__.invoke.bind(window.__TAURI_INTERNALS__):null,
    notify:showPetNotification,
    registerBreed:registerPluginBreed,
    selectBreed:selectPluginBreed,
    getSettings:()=>R
  });
  const H=new Je(R), ft=new os, le=new An, pn=new Ss;
  let systemKeyboardLayout = null;
  let keyboardSelection = 0;
  let keyboardFontRequested = false;
  function syncKeyboardLayout() {
    const layout = resolveKeyboardLayout(R.keyboardLayout, systemKeyboardLayout);
    if (layout === H.pose.keyboardLayout) return;
    H.setKeyboardLayout(layout);
    if (!keyboardFontRequested && document.fonts?.load
      && layout.keys.some(({ usesEastAsianFont }) => usesEastAsianFont)) {
      keyboardFontRequested = true;
      document.fonts.load('12px "Catz Keyboard Legends"', "ㄅ").then(() => {
        if (pt) Pn(performance.now());
      }).catch(() => {});
    }
  }
  let J=null, De=0, yt=null, rt, j, We, Ie="", Ht=performance.now(), St=Ht, Ye="", gn=[], Bt=null, Nt=!1, bn=[];
  const tt=t=>Math.round(t/3)*3;
  function xn(t){
    const e=kt(t);
    return[Math.round(t.mouse.x), Math.round(t.mouse.y), tt(t.tail), tt(t.tailTip), tt(e.x), tt(e.y), tt(t.trunk.x), tt(t.trunk.y), Math.round(t.headYaw*16), Math.round(t.headPitch*20), Math.round(oe(t)*45), tt(t.earLeft), tt(t.earRight), Math.round(t.breath)]
  }
  let mn=!1, pt=!0, qe=0;
  let updateChecks;
  let macOS = false;
  let linux = false;
  let nativeCanvas = false;
  const presentNativeCanvas = createNativeCanvasPresenter(yn.ctx, invoke);
  let nativeOverlaySnapshot = "[]";
  function syncNativeOverlays(){
    if (!nativeCanvas) return;
    const selector = ".pet-menu, .pet-notification, .cat-speech, .cat-speech-tail, .cat-speech-chirps span, #status, #toast, #recover-interaction";
    const regions = [];
    for (const element of stage.querySelectorAll(selector)) {
      const region = overlayRegion(element);
      if (region) regions.push({
        ...region,
        diamond: element.classList.contains("cat-speech-tail"),
        menuShadow: element.classList.contains("pet-menu"),
      });
    }
    regions.length = Math.min(regions.length, 32);
    const snapshot = JSON.stringify(regions);
    if (snapshot === nativeOverlaySnapshot) return;
    nativeOverlaySnapshot = snapshot;
    invoke("set_native_overlay_regions", { regions }).catch((error) => {
      if (nativeOverlaySnapshot === snapshot) nativeOverlaySnapshot = null;
      console.error("Could not update the desktop overlays", error);
    });
  }
  function presentNativeFrame(){
    if (!nativeCanvas) return;
    syncNativeOverlays();
    presentNativeCanvas();
  }
  const quietMotion = () => R.reducedMotion || R.paused || systemReducedMotion.matches;
  const hasSeatedScene = () => pt && !presencePlayback && !J;
  function setWorkshopFeedback(message) {
    if (workshopFeedback) setLocalizedText(workshopFeedback, message);
  }
  function syncGiftTarget() {
    const hidden = !workshop || workshopProgress !== 1 || R.clickThrough || !hasSeatedScene();
    const changed = giftButton.hidden !== hidden;
    giftButton.hidden = hidden;
    if (hidden || giftScale === R.scale) return changed;
    giftScale = R.scale;
    const { x, y } = Xn(christmasGiftBounds, giftScale);
    const width = christmasGiftBounds.width * giftScale * ut;
    const height = christmasGiftBounds.height * giftScale * ut;
    giftRegion = { x, y, width, height, kind: "rect" };
    Object.assign(giftButton.style, {
      left: `${100 * x / C.width}%`,
      top: `${100 * (y + height) / C.height}%`,
      width: `${100 * width / C.width}%`,
      height: `${100 * height / C.height}%`,
    });
    return true;
  }
  function syncGiftLabels() {
    const opening = workshop?.gift === "opening";
    for (const button of [giftButton, openButton]) {
      if (opening) button?.setAttribute("aria-disabled", "true");
      else button?.removeAttribute("aria-disabled");
    }
    if (!opening) {
      const label = workshop?.gift === "opened" ? "Open the next gift" : "Open the gift";
      setLocalizedAttribute(giftButton, "aria-label", label);
      if (openButton) setLocalizedText(openButton, label);
      const settingsGiftButton = j?.querySelector("#workshop-open-gift");
      if (settingsGiftButton) setLocalizedText(settingsGiftButton, label);
    }
  }
  function syncGiftStory() {
    if (workshopSection) {
      if (workshop) {
        workshopSection.dataset.giftState = workshop.gift;
        workshopSection.dataset.keepsake = workshop.keepsake;
      } else {
        delete workshopSection.dataset.giftState;
        delete workshopSection.dataset.keepsake;
      }
    }
    syncGiftLabels();
  }
  function syncWorkshopControls() {
    const focusedGiftAction = [giftButton, openButton, saveButton].includes(document.activeElement);
    syncGiftTarget();
    if (F) return;
    stage.classList.toggle("has-workshop", !!workshop);
    tryButton.hidden = !!workshop;
    openButton.hidden = saveButton.hidden = !workshop;
    if (!workshop && focusedGiftAction) tryButton.focus({ preventScroll: true });
  }
  function advanceGift(now) {
    if (workshop?.gift !== "opening") return null;
    if (workshopProgress !== 1 || !hasSeatedScene()) {
      workshop.startedAt = null;
      return null;
    }
    workshop.startedAt ??= now;
    const progress = Math.max(0, now - workshop.startedAt) / giftAnimationMs;
    if (progress < 1 && !quietMotion()) return progress;
    workshop.gift = "opened";
    syncGiftStory();
    setWorkshopFeedback(workshop.keepsake === "star" ? "You found a folded paper star!" : "You found a gingerbread cat!");
    return null;
  }
  function updateWorkshopArtwork(now) {
    const progress = workshopMotion.sample(now);
    if (progress !== workshopProgress && workshopSection) {
      stage.style.setProperty("--workshop-background-opacity", String(range(progress, .045, .85)));
    }
    workshopProgress = progress;
    if (progress === 0) giftArtwork = null;
  }
  function updateGiftArtwork(giftMotion) {
    // When switched off the story is discarded immediately. The last box pose
    // leaves with the props and can return to closed if the scene is reversed.
    if (!workshop) return;
    if (giftReset && workshopProgress < 1) {
      giftArtwork = {
        keepsake: giftReset.frame.keepsake,
        progress: giftReset.frame.progress * (1 - range(workshopProgress, giftReset.from, 1)),
      };
    } else {
      giftReset = null;
      giftArtwork = { keepsake: workshop.keepsake, progress: workshop.gift === "opened" ? 1 : giftMotion ?? 0 };
    }
  }
  function openGift() {
    if (!workshop) return false;
    if (workshop.gift === "opening") return true;
    if (workshop.gift === "opened") {
      workshop.keepsake = workshop.keepsake === "gingerbread" ? "star" : "gingerbread";
    }
    workshop.gift = "opening";
    workshop.startedAt = null;
    syncGiftStory();
    if (!quietMotion()) setWorkshopFeedback("The cat is lighting the workshop…");
    if (pt) Pn(performance.now());
    return true;
  }
  function openCardEditor() {
    const session = workshop;
    if (!session) return false;
    return openWorkshopCardEditor({
      getSettings: () => R,
      renderCard: renderChristmasWorkshopCard,
      native: F,
      invoke,
      isAvailable: () => session === workshop,
    });
  }
  const catSpeech = createCatSpeech(X("#pet-speech"), {
    stage, scene: C,
    canSpeak: () => pt && !presencePlayback && !ft.playing && (F || !document.hidden),
    head: (pose = H.pose) => speechHead(pose, R.scale),
    quiet: quietMotion,
    onChange: Et,
    onPermissionSetup: () => invoke("setup_input_monitoring").catch((error) => {
      console.warn("Input Monitoring action failed", error);
      ks("Couldn’t open System Settings. Search your Mac’s settings for Input Monitoring.");
    }),
    onPermissionCall: () => {
      if (!R.privacyMode) invoke("play_permission_meow").catch(console.warn);
    },
  });
  const menuBreed = () => J?.resident?.breed ?? J?.visitor?.breed ?? R.breed;
  function menuCat(breed){
    return {
      coat: Dt[breed] ?? Dt.black, label: Dn[breed] ?? Dn.black,
      custom: !!R.customCats?.some((profile) => profile.id === breed),
    };
  }
  const petMenu = F ? createPetMenu(stage, {
    scene: C,
    settings: () => R,
    cat: () => menuCat(menuBreed()),
    head: () => J ? null : speechHead(H.pose, R.scale),
    portrait: drawDesktopIcon,
    mix: _,
    onAction: (action) => invoke("pet_menu_action", { action }),
    onFocus: (open) => invoke("set_pet_menu_focus", { open }),
    onChange: () => {
      wn();
      syncNativeOverlays();
    },
    onError: $t,
  }) : null;
  function setPetViewport(viewport){
    catSpeech.setViewport(viewport);
    petMenu?.setViewport(viewport);
  }
  function showPetNotification(n){
    if (typeof n?.source === "string" && n.source.toLowerCase() === "codex"
        && (n.status ?? "done") === "done" && !n.updateVersion && !n.changedTool) {
      catSpeech.enqueue(n);
      const { sessionTitle, sessionId, viewport, ...notice } = n;
      pluginHost.emit("notification", notice);
      return;
    }
    const stack=X("#pet-notifications");
    if(!stack)return;
    const card=document.createElement("article");
    card.className="pet-notification";
    const updateVersion=n?.updateVersion;
    if(updateVersion)card.dataset.updateNotice="";
    const head=document.createElement("div");
    head.className="pet-notification-head";
    const source=document.createElement("span");
    source.className="pet-notification-source";
    source.textContent=n?.source||"Agent";
    if(source.textContent!=="Agent")source.translate=false;
    const close=document.createElement("button");
    close.type="button";
    close.className="pet-notification-close";
    close.setAttribute("aria-label","Dismiss notification");
    close.textContent="×";
    const dismiss=()=>{
      card.remove();
      if(updateVersion)Et();
    };
    close.addEventListener("click",dismiss);
    head.append(source,close);
    const message=document.createElement("p");
    if(updateVersion){
      setLocalizedText(message, "Catz {version} is available.", { version:updateVersion });
    }else if(typeof n?.changedTool==="string"){
      setLocalizedText(message, "{tool} changed", { tool:n.changedTool });
    }else{
      message.textContent=n?.message||"Task finished";
      if(message.textContent!=="Task finished"&&!(n?.source==="Codex"&&message.textContent==="Test notification"))message.translate=false;
    }
    card.append(head,message);
    if(updateVersion){
      const action=document.createElement("button");
      action.type="button";
      action.className="secondary-button";
      action.textContent="View update";
      action.addEventListener("click",()=>{
        invoke("open_settings",{updates:true}).then(dismiss).catch($t);
      });
      card.append(action);
    }else{
      const status=document.createElement("span");
      status.className="pet-notification-status";
      status.dataset.status=n?.status||"done";
      status.textContent=(n?.status||"done").toUpperCase();
      card.append(status);
    }
    stack.append(card);
    if(updateVersion)Et();
    else pluginHost.emit("notification",n);
    setTimeout(dismiss,updateVersion?15000:9000);
  }
  function ks(t){
    const e=X("#toast");
    e.textContent=t, e.hidden=!1, clearTimeout(We), We=setTimeout(()=>{
      e.hidden=!0
    }, 4500)
  }
  function $t(t){
    console.error(t), ks(typeof t=="string"?t:"That action did not complete. Try again from the menu bar.")
  }
  function he(t){
    const previousBreed = menuBreed();
    J=ft.frame(t, R.scale), pn.sync(R.duelVoice?ft.duelStart:null, t), pluginHost.emit("pet:frame", {
      input:t, settings:R
    });
    if (previousBreed !== menuBreed()) petMenu?.sync();
  }
  function It(t){
    const keyboardChanged = !keyboardSelection || t.keyboardLayout !== R.keyboardLayout;
    const e = performance.now();
    const wasMoving = workshopMotion.running;
    workshopMotion.set(t.christmasTheme, e, t.reducedMotion || t.paused || systemReducedMotion.matches);
    const themeChanged = (t.christmasTheme === true) !== !!workshop;
    if (themeChanged) {
      workshop = t.christmasTheme === true ? { gift: "closed", keepsake: "gingerbread", startedAt: null } : null;
      giftReset = workshop && workshopMotion.running && giftArtwork?.progress > 0
        ? { from: workshopMotion.sample(e), frame: giftArtwork }
        : null;
      syncGiftStory();
      setWorkshopFeedback("");
    }
    zc(t), setLanguage(t.language||"en"), le.configure(R, t), R={
      ...t
    }, H.configure(R);
    if (keyboardChanged) {
      const selection = ++keyboardSelection;
      syncKeyboardLayout();
      void loadKeyboardLayoutVariant(R.keyboardLayout).then((loaded) => {
        if (loaded && selection === keyboardSelection && !mn) syncKeyboardLayout();
      });
    }
    ft.select(R.breed, e, R.handoverAnimation&&pt&&!presencePlayback&&(F||!document.hidden)&&!R.reducedMotion&&!R.paused), he(e), de(), rt?.setSettings(t), document.body.classList.toggle("is-private", R.privacyMode), document.body.classList.toggle("is-paused", R.paused), X("#recover-interaction").hidden=!R.clickThrough;
    if (ft.playing) catSpeech.suspend();
    else catSpeech.layout();
    petMenu?.sync();
    syncWorkshopControls();
    if (!rt) syncWorkshopCardEditor();
    if (pt && (themeChanged || (quietMotion() && (wasMoving || workshop?.gift === "opening")))) Pn(e);
    Tn(), Et();
    if (!nativeCanvas) pluginHost.sync(R)
  }
  function zc(settings){
    for(const cat of settings.customCats||[]){
      if(cat?.id)registerPalette(cat, "Custom cat")
    }
  }
  let requestedDesktopIcon;
  let iconUpdate=Promise.resolve();
  function syncDesktopIcon(){
    if(!F)return;
    const coat=Dt[R.breed];
    if(!coat)return;
    const appearance = menuCat(R.breed);
    const fingerprint=JSON.stringify([
      R.breed,appearance.label,appearance.custom,coat.fur,coat.edge,coat.iris,coat.whisker,coat.ears,coat.faceMask,
      coat.muzzle,coat.blaze,coat.tabby,coat.custom,coat.chest,coat.point,coat.faceMarkings,
    ]);
    if(fingerprint===requestedDesktopIcon)return;
    requestedDesktopIcon=fingerprint;
    iconUpdate=iconUpdate.then(()=>{
      if(requestedDesktopIcon===fingerprint){
        return invoke("update_desktop_icon",{rgba:desktopIconPixels(coat), appearance});
      }
    }).catch((error)=>{
      if(requestedDesktopIcon===fingerprint)requestedDesktopIcon=undefined;
      console.warn("Could not update the Catz desktop icon.",error);
    });
  }
  function de(){
    const name = Dn[R.breed];
    const cat = name && (R.customCats?.some((profile) => profile.id === R.breed) ? name : translate(name));
    if(cat){
      const label = J ? "Switching cats, {cat} selected" : "{cat} sits by the keyboard and mouse";
      setLocalizedAttribute(Ct, "aria-label", label, { cat });
    }
    if(!J)syncDesktopIcon();
  }
  async function Mn(t){
    const e=++qe;
    try{
      const n=await Z.updateSettings(t);
      e===qe&&It(n)
    }
    catch(n){
      $t(n), It(R)
    }

  }
  function Tn(){
    const permissions = yt?.permissions;
    const needsInputPermission = macOS && permissions?.supported === true && !permissions.inputMonitoring;
    catSpeech.setPermissionNeeded(needsInputPermission);
    let title = "The cat is here · Browser preview";
    let detail = "";
    if(F){
      title = "";
      if(permissions && !permissions.listenerRunning && !needsInputPermission){
        title = "Input sync disconnected";
        if (!permissions.supported) detail = "Global input is not supported on this system.";
        else if (permissions.inputMonitoring) detail = "If it stays disconnected, quit and reopen Catz.";
        else detail = "Open System Settings → Privacy & Security → Input Monitoring and enable Catz.";
      }
    }else if(R.privacyMode){
      title = yt?.typingActive ? "Secure input · Anonymous paw taps" : "Secure input · Privacy mode";
    }else if(R.paused){
      title = "Taking a break. The cat is too.";
    }
    const message = title + detail;
    const status = X("#status");
    if(message !== Ie){
      Ie = message;
      const content = X("#status-text");
      content.replaceChildren(title);
      if(detail)content.append("\n", detail);
      applyTranslations(content);
      status.hidden = !title;
      Et();
    }
    status.classList.toggle("needs-permission", F && !!title);
    status.classList.toggle("private-status", !F && R.privacyMode);
  }
  async function Et(){
    const t=[], e=stage.getBoundingClientRect();
    if(R.clickThrough){
      const n=X("#recover-interaction").getBoundingClientRect();
      e.width>0&&e.height>0&&n.width>0&&t.push({
        x:(n.left-e.left)*C.width/e.width, y:(n.top-e.top)*C.height/e.height, width:n.width*C.width/e.width, height:n.height*C.height/e.height, kind:"rect", recovery:!0
      })
    }else if(e.width>0&&e.height>0){
      for(const card of document.querySelectorAll("[data-update-notice]")){
        const n=card.getBoundingClientRect();
        t.push({
          x:(n.left-e.left)*C.width/e.width, y:(n.top-e.top)*C.height/e.height,
          width:n.width*C.width/e.width, height:n.height*C.height/e.height, kind:"rect",
        });
      }
    }
    gn=t, await wn()
  }
  async function wn(t=xn(H.pose)){
    bn=t;
    const[e, n, s, o, i, r, a, l]=t, h=Yt(H.pose), u=J?ms(J, H.pose):void 0;
    const speechButtons = catSpeech.buttonRegions().filter((region) => !R.clickThrough || region.recovery);
    const menuHit = R.clickThrough ? null : petMenu?.hitRegion();
    Bt=[...On(R.scale, {
      x:e, y:n
    }, s, o, {
      x:i, y:r
    }, {
      x:a, y:l
    }, h, u), ...gn, ...speechButtons];
    // The gift art is already in the presented Canvas. A WebKit overlay
    // region would expose the WebView background over that native frame.
    if (!giftButton.hidden) Bt.push(giftRegion);
    if (menuHit) Bt.push(menuHit);
    if(!Nt){
      Nt=!0;
      try{
        for(;
        Bt;){
          const d=Bt;
          Bt=null;
          const c=JSON.stringify(d);
          c!==Ye&&(await Z.hitRegions(d), Ye=c)
        }

      }
      catch(d){
        $t(d)
      }
      finally{
        Nt=!1
      }

    }

  }
  function Sn(){
    j||(j=document.createElement("div"), j.className="preview-settings", document.body.append(j), rt=zn(j, ()=>{
      j?.remove(), j=void 0, rt=void 0;
      if (document.activeElement === document.body) X("#preview-prefs").focus({ preventScroll: true });
    }, { workshopActions: { openGift, renderCard: renderChristmasWorkshopCard, createPreview: createChristmasWorkshopPreview } }), rt.setSettings(R), yt&&rt.setStatus(yt), j.querySelector("#close-settings")?.focus())
    syncGiftLabels();
  }
  function He(t){
    const active=pt&&(!presencePlayback||presencePlayback.returningToDesk);
    le.receive(t, R, active&&(F||!document.hidden)), yt=t;
    if(active)H.receive(t);
    else if(t.pulses.length)H.seenPulse=Math.max(H.seenPulse, t.pulses.at(-1).id);
    Tn(), rt?.setStatus(t);
    const e=performance.now();
    F&&pt&&e-Ht>90&&Pn(e)
  }
  async function kn(){
    if(!F)return;
    const t=()=>window.innerWidth>=C.width-2&&window.innerHeight>=C.height-2;
    if(!t()){
      for(let e=0;
      e<2&&!t();
      e++)try{
        await Z.resetWindowBounds(Math.round(C.width*devicePixelRatio), Math.round(C.height*devicePixelRatio));
        await new Promise(n=>setTimeout(n, 300))
      }
      catch(n){
        console.warn("Window size calibration failed", n)
      }
      if (!t()) console.warn("Viewport and scene mismatch", window.innerWidth, window.innerHeight, window.devicePixelRatio);
    }

  }
  function Pn(t){
    updateWorkshopArtwork(t);
    if(presencePlayback){
      const playback = presencePlayback;
      const seconds = Math.max(0, (t - playback.start) / 1e3);
      if (playback.motion === "peek") advancePeek(playback, yt?.cursor, R.scale, seconds);
      const returnSeconds = playback.reach?.returnAt == null ? undefined : seconds - playback.reach.returnAt;
      const returned = returnSeconds >= peekReturnTime;
      const now = Date.now();
      if (returnSeconds >= peekSeatTime - .13) {
        if (!playback.returningToDesk) {
          playback.returningToDesk = true;
          H.resetInput();
          H.lastAction = now;
          if (yt) H.receive(yt, now);
        }
        H.update((t - St) / 1e3, now);
      }
      if(seconds < playback.duration && !returned && !R.reducedMotion && !R.paused && !systemReducedMotion.matches){
        yn.draw(H.pose, R, now, null, { ...playback, seconds, returnSeconds }, workshopProgress);
        presentNativeFrame();
        St=t, Ht=t;
        return;
      }
      finishPresence(presencePlayback);
      if(!pt)return;
      St=t;
    }
    const now=Date.now(), e=H.update(Math.min((t-St)/1e3, .06), now), n=J!==null;
    he(t), (n||J)&&(e.bubbles.length=0), n&&!J&&de();
    const giftMotion = advanceGift(t);
    const meow = catSpeech.update(t);
    const sadCall = catSpeech.callingForPermission();
    const speakingPose = meow > 0 ? {
      ...e, meow,
      headLean: { ...e.headLean, y: e.headLean.y + (sadCall ? 4 : -2.2) * meow },
      earRight: e.earRight - (sadCall ? 9 : 4) * meow,
      earLeft: e.earLeft + (sadCall ? 9 : 2) * meow,
      closed: sadCall ? Math.max(e.closed, .34 * meow) : e.closed,
    } : e;
    const displayPose = !e.privacy && !sadCall && !J
      ? reactToWorkshop(speakingPose, workshopProgress, giftMotion)
      : speakingPose;
    updateGiftArtwork(giftMotion);
    const giftTargetChanged = syncGiftTarget();
    yn.draw(displayPose, R, now, J, null, workshopProgress, giftArtwork), St=t, Ht=t;
    presentNativeFrame();
    const speechMoved = catSpeech.follow(displayPose);
    const s=xn(e);
    (giftTargetChanged || speechMoved || (J?t-De>=33:n||s.some((o, i)=>o!==bn[i])))&&(De=t, wn(s))
  }
  function ne(t){
    if(mn)return;
    if(!F&&document.hidden||!pt){
      St=t, requestAnimationFrame(ne);
      return
    }
    const scout = presencePlayback?.scout;
    const elapsed = scout ? (t - presencePlayback.start) / 1000 : 0;
    const waiting = scout && !presencePlayback.reach && elapsed >= peekWalkTime
      && (elapsed < scout.start || elapsed >= scout.start + scout.duration);
    const speaking = catSpeech.speaking();
    const n = waiting ? 1e3/30 : presencePlayback || workshopMotion.running || (H.pose.active || ft.playing || speaking || workshop?.gift === "opening") && !R.paused ? 1e3/60 : 1e3/24;
    t-Ht>=n-1&&Pn(t), requestAnimationFrame(ne)
  }
  X("#recover-interaction").addEventListener("click", ()=>{
    Mn({
      clickThrough:!1
    })
  });
  giftButton.addEventListener("click", openGift);
  tryButton?.addEventListener("click", async () => {
    await Mn({ christmasTheme: true });
    if (workshop && document.activeElement === document.body) openButton.focus();
  });
  openButton?.addEventListener("click", openGift);
  saveButton?.addEventListener("click", async () => {
    const session = workshop;
    try {
      if (await openCardEditor() && session === workshop) setWorkshopFeedback("Christmas card saved.");
    } catch (error) {
      console.error("Could not save the Christmas card.", error);
      if (session === workshop) setWorkshopFeedback("Could not save the Christmas card.");
    }
  });
  stage.addEventListener("contextmenu", t=>{
    t.preventDefault();
    if (!petMenu || presencePlayback || !pt || petMenu.contains(t.target)) return;
    const { clientX: x, clientY: y } = t;
    if (linux || R.clickThrough || !petMenu.open(x, y)) Z.openMenu({ x, y }).catch($t);
  });
  let st=null;
  Ct.addEventListener("pointerdown", t=>{
    t.button===0&&!t.ctrlKey&&F&&!presencePlayback&&(st={
      x:t.clientX, y:t.clientY
    })
  });
  Ct.addEventListener("pointermove", t=>{
    st&&Math.hypot(t.clientX-st.x, t.clientY-st.y)>5&&(st=null, Z.drag().catch($t))
  });
  window.addEventListener("pointerup", ()=>{
    st=null
  });
  window.addEventListener("blur", ()=>{
    st=null, H.resetInput()
  });
  function Cn(){
    if(!ft.playing)return;
    const t=performance.now();
    ft.select(R.breed, t, !1), he(t), de(), Et()
  }
  function changePresence(action){
    if(!action||!Number.isSafeInteger(action.id)||action.id<=lastPresenceId)return;
    lastPresenceId=action.id;
    const start=performance.now();
    const duration=motionDuration(action);
    if(action.motion || !action.visible) {
      petMenu?.close();
      catSpeech.suspend();
      if (workshop?.gift === "opening") workshop.startedAt = null;
    }
    st=null;
    Cn();
    if(action.motion==="arrival"){
      H.pose.mouse={...Qt};
      H.resetInput();
      H.lastAction=Date.now();
    }
    presencePlayback={...action, start, duration, live:blendSeatedPose(H.pose, wt, 0)};
    if (action.motion === "peek") {
      presencePlayback.pointerAtHide = yt?.cursor;
      presencePlayback.scout = schedulePeek(peekWalkTime);
    }
    pt=true;
    stage.classList.add("pet-in-motion");
    syncGiftTarget();
    Et();
    Pn(start);
  }
  function finishPresence({ motion, id, visible }){
    presencePlayback=null;
    pt=visible;
    stage.classList.toggle("pet-in-motion", !visible);
    syncGiftTarget();
    if(visible){
      if(yt)H.receive(yt);
      updateChecks?.showPending();
      catSpeech.resume();
      Et();
    }else{
      H.resetInput();
      yn.clear();
      presentNativeFrame();
    }
    if(motion&&F)invoke("finish_pet_motion", {id}).catch(console.warn);
  }
  document.addEventListener("visibilitychange", ()=>{
    H.resetInput(), St=performance.now();
    if(!F&&document.hidden){
      Cn();
      catSpeech.suspend();
    }else catSpeech.resume();
  });
  window.addEventListener("resize", ()=>{
    yn.resize(), catSpeech.layout(), petMenu?.sync(), Et(), kn()
  });
  systemReducedMotion.addEventListener("change", () => {
    const now = performance.now();
    workshopMotion.set(R.christmasTheme, now, quietMotion());
    if (pt && quietMotion()) Pn(now);
    catSpeech.layout(), Et()
  });
  for(const t of document.querySelectorAll("[data-demo]"))t.addEventListener("click", ()=>{
    Z.demo(t.dataset.demo), t.classList.add("playing"), setTimeout(()=>t.classList.remove("playing"), 1400)
  });
  F||X("#preview-prefs").addEventListener("click", Sn);
  async function Cs(){
    try{
      let t=!1;
      const e=await Z.start(He, s=>{
        t=!0, It(s)
      }, changePresence, showPetNotification, setPetViewport);
      macOS = e.platform === "macos";
      linux = e.platform === "linux";
      nativeCanvas = e.macAppStore === true;
      document.documentElement.toggleAttribute("data-native-overlay", nativeCanvas);
      if (e.petViewport) setPetViewport(e.petViewport);
      t||It(e.settings), changePresence(e.petPresence), He(e.input), pluginHost.emit("app:ready", R), observeTranslations(), applyTranslations(document), await Et(), kn();
      if(F) unlistenGift = await listen("christmas-workshop-open", openGift, { target: "main" }).catch(console.warn);
      if(F && e.distributionChannel === "github"){
        updateChecks=watchForUpdates({
          invoke, isVisible:()=>pt&&!presencePlayback,
          notify:({version})=>showPetNotification({source:"Catz", updateVersion:version}),
        });
      }
      const n=new URLSearchParams(location.search).get("demo");
      !F&&n&&setTimeout(()=>Z.demo(n), 600), !F&&new URLSearchParams(location.search).has("settings")&&setTimeout(()=>Sn(), 700);
    }
    catch(t){
      $t(t);
      const status = X("#status-text");
      status.replaceChildren("Connection incomplete", "\n", "Quit and reopen Catz.");
      applyTranslations(status);
      X("#status").hidden = false;
    }
    requestAnimationFrame(ne)
  }
  const keyboardObservation = F ? { invoke, listen } : {
    // Paw animation still needs the current layout with both text options off.
    isForegroundActive: () => pt && !j && !presencePlayback && !R.paused && !R.privacyMode
      && (R.keyboardLayout ?? "auto") === "auto",
  };
  const stopKeyboardLayout = watchSystemKeyboardLayout((snapshot) => {
    systemKeyboardLayout = snapshot;
    syncKeyboardLayout();
  }, keyboardObservation);
  window.addEventListener("beforeunload", ()=>{
    unlistenGift?.();
    stopKeyboardLayout();
    updateChecks?.dispose();
    mn=!0, le.dispose(), pn.dispose(), Z.dispose()
  });
  Cs();
}
