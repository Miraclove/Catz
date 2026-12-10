import { builtInCatNames } from "./christmas-card.js";
import { openWorkshopCardEditor, syncWorkshopCardEditor } from "./christmas-workshop-controls.js";
import { normalizeLanguage, setLanguage, setLocalizedText, t as translate } from "./i18n.js";
import {
  keyboardLayoutChoices,
  loadKeyboardLayoutCatalog,
  loadKeyboardLayoutVariant,
  resolveKeyboardLayout,
} from "./keyboard-layout.js";
import { watchSystemKeyboardLayout } from "./keyboard-layout-system.js";
import { installLanguagePicker } from "./language-picker.js";

(function(){
  const t=document.createElement("link").relList;
  if(t&&t.supports&&t.supports("modulepreload"))return;
  for(const i of document.querySelectorAll('link[rel="modulepreload"]'))o(i);
  new MutationObserver(i=>{
    for(const a of i)if(a.type==="childList")for(const l of a.addedNodes)l.tagName==="LINK"&&l.rel==="modulepreload"&&o(l)
  }).observe(document, {
    childList:!0, subtree:!0
  });
  function e(i){
    const a={
      
    };
    return i.integrity&&(a.integrity=i.integrity), i.referrerPolicy&&(a.referrerPolicy=i.referrerPolicy), i.crossOrigin==="use-credentials"?a.credentials="include":i.crossOrigin==="anonymous"?a.credentials="omit":a.credentials="same-origin", a
  }
  function o(i){
    if(i.ep)return;
    i.ep=!0;
    const a=e(i);
    fetch(i.href, a)
  }
  
})();
const m="Catz", V={
  windows:[{
    label:"main", title:"Catz", width:564, height:480, resizable:!1, decorations:!1, transparent:!0, shadow:!1, alwaysOnTop:!0, skipTaskbar:!0, focus:!1, focusable:!1, backgroundThrottling:"disabled", backgroundColor:"#00000000"
  }]
};
function te(s, t, e, o){
  if(typeof t=="function"?s!==t||!o:!t.has(s))throw new TypeError("Cannot read private member from an object whose class did not declare it");
  return e==="m"?o:e==="a"?o.call(s):o?o.value:t.get(s)
}
function se(s, t, e, o, i){
  if(typeof t=="function"?s!==t||!0:!t.has(s))throw new TypeError("Cannot write private member to an object whose class did not declare it");
  return t.set(s, e), e
}
var S;
const fe="__TAURI_TO_IPC_KEY__";
function ie(s, t=!1){
  return window.__TAURI_INTERNALS__.transformCallback(s, t)
}
async function b(s, t={
  
}, e){
  return window.__TAURI_INTERNALS__.invoke(s, t, e)
}
class be{
  get rid(){
    return te(this, S, "f")
  }
  constructor(t){
    S.set(this, void 0), se(this, S, t)
  }
  async close(){
    return b("plugin:resources|close", {
      rid:this.rid
    })
  }
  async[(S=new WeakMap, Symbol.asyncDispose)](){
    await this.close()
  }
  
}
var q;
(function(s){
  s.WINDOW_RESIZED="tauri://resize", s.WINDOW_MOVED="tauri://move", s.WINDOW_CLOSE_REQUESTED="tauri://close-requested", s.WINDOW_DESTROYED="tauri://destroyed", s.WINDOW_FOCUS="tauri://focus", s.WINDOW_BLUR="tauri://blur", s.WINDOW_SCALE_FACTOR_CHANGED="tauri://scale-change", s.WINDOW_THEME_CHANGED="tauri://theme-changed", s.WINDOW_CREATED="tauri://window-created", s.WINDOW_SUSPENDED="tauri://suspended", s.WINDOW_RESUMED="tauri://resumed", s.WEBVIEW_CREATED="tauri://webview-created", s.DRAG_ENTER="tauri://drag-enter", s.DRAG_OVER="tauri://drag-over", s.DRAG_DROP="tauri://drag-drop", s.DRAG_LEAVE="tauri://drag-leave"
})(q||(q={
  
}));
async function Z(s, t){
  window.__TAURI_EVENT_PLUGIN_INTERNALS__.unregisterListener(s, t), await b("plugin:event|unlisten", {
    event:s, eventId:t
  })
}
async function E(s, t, e){
  var o;
  const i=typeof e?.target=="string"?{
    kind:"AnyLabel", label:e.target
  }:(o=e?.target)!==null&&o!==void 0?o:{
    kind:"Any"
  };
  return b("plugin:event|listen", {
    event:s, target:i, handler:ie(t)
  }).then(a=>async()=>Z(s, a))
}
async function ye(s, t, e){
  return E(s, o=>{
    Z(s, o.id), t(o)
  }, e)
}
async function ge(s, t){
  await b("plugin:event|emit", {
    event:s, payload:t
  })
}
async function ve(s, t, e){
  await b("plugin:event|emit_to", {
    target:typeof s=="string"?{
      kind:"AnyLabel", label:s
    }:s, event:t, payload:e
  })
}
const B={
  width:V.windows[0].width, height:V.windows[0].height, anchorX:230, anchorY:405
}, Y={...builtInCatNames}, z={
  "mx-clear":"MX Clear · Tactile", "mx-blue":"MX Blue · Clicky"
}, H={
  crisp:"Crisp Click", g502:"Logitech G502"
}, X={
  keyboardSound:!1, mouseSound:!1, keyboardTone:"mx-clear", mouseTone:"crisp", keyboardVolume:50, mouseVolume:50, breed:"black", handoverAnimation:!0, duelVoice:!0, scale:1, showKeyLabels:!1, showKeyBubbles:!0, keyboardLayout:"auto", language:"en", privacyMode:!1, paused:!1, clickThrough:!1, alwaysOnTop:!0, reducedMotion:!1,
  christmasTheme: false,
}, J="0.6.0", U="catz.preview.breed", j=["handoverAnimation", "duelVoice", "keyboardSound", "mouseSound", "reducedMotion", "paused"], f="__TAURI_INTERNALS__"in window, L=f&&navigator.platform.startsWith("Win");
const isMac = f && navigator.platform.startsWith("Mac");
const previewKeyboardLayoutKey = "catz.preview.keyboardLayout";
const previewLanguageKey = "catz.preview.language";
const keyboardLayoutIds = new Set(keyboardLayoutChoices.map(({ value }) => value));
const printedLayoutIds = new Set(["physical:ko-390", "physical:ko-final", "physical:zh-zhuyin", "physical:zh-cangjie"]);

function isCatalogLayout(value) {
  return printedLayoutIds.has(value) || (typeof value === "string" && /^xkb:[a-z]{1,16}(?::[\w-]{1,48})?$/.test(value));
}

function normalizeKeyboardLayout(value) {
  return keyboardLayoutIds.has(value) || isCatalogLayout(value) ? value : "auto";
}

function isCompositionKey(event) {
  return event.isComposing || event.key === "Dead" || event.key === "Process";
}

class oe{
  cleanups=[];
  async start(t, e, o, i, onViewport){
    return this.cleanups.push(await E("pet-input", s=>t(s.payload), {
      target:"main"
    })), this.cleanups.push(await E("pet-settings", s=>e(s.payload))), this.cleanups.push(await E("pet-action", s=>o(s.payload))), this.cleanups.push(await E("pet-notification", s=>i?.(s.payload), {
      target:"main"
    })), this.cleanups.push(await E("pet-viewport", s=>onViewport?.(s.payload), {
      target:"main"
    })), b("get_state")
  }
  updateSettings(t){
    return b("update_settings", {
      patch:t
    })
  }
  hitRegions(t){
    return b("set_hit_regions", {
      regions:t
    })
  }
  drag(){
    return b("begin_drag")
  }
  reset(){
    return b("reset_position")
  }
  resetWindowBounds(t, e){
    return b("reset_window_bounds", {
      width:t, height:e
    })
  }
  quit(){
    return b("quit_app")
  }
  demo(){
    
  }
  openMenu(t){
    return b("open_pet_menu", {
      x: t?.x ?? null, y: t?.y ?? null
    })
  }
  dispose(){
    this.cleanups.forEach(t=>t()), this.cleanups=[]
  }
  
}
const G=()=>({
  inputMonitoring:!1, supported:!1, listenerRunning:!1, message:"Browser preview only reacts to input on this page. Install the desktop app for global sync."
});
class ne{
  settings={
    ...X
  };
  keys=new Set;
  buttons=new Set;
  pulses=[];
  cursor={
    x:345, y:135
  };
  seq=0;
  pulseId=0;
  onInput=null;
  onSettings=null;
  cleanups=[];
  timers=[];
  interval=null;
  anonymousUntil=0;
  frame(){
    this.pulses=this.pulses.filter(e=>Date.now()-e.atMs<1500).slice(-48);
    const t=this.settings.paused||this.settings.privacyMode;
    return{
      seq:++this.seq, keys:t?[]:[...this.keys], buttons:t?[]:[...this.buttons], cursor:{
        ...this.cursor
      }, pulses:t?[]:[...this.pulses], privacy:this.settings.privacyMode, typingActive:this.settings.privacyMode&&!this.settings.paused&&Date.now()<this.anonymousUntil, systemPrivacy:!1, paused:this.settings.paused, permissions:G()
    }
    
  }
  pulse(t){
    !this.settings.paused&&!this.settings.privacyMode&&this.pulses.push({
      id:++this.pulseId, code:t, atMs:Date.now()
    })
  }
  clearInput() {
    this.keys.clear();
    this.buttons.clear();
    this.pulses = [];
  }
  startSettings(onSettings) {
    this.onSettings = onSettings;
    try{
      const i=localStorage.getItem(U);
      i&&Object.hasOwn(Y, i)&&(this.settings.breed=i);
      this.settings.keyboardLayout = normalizeKeyboardLayout(localStorage.getItem(previewKeyboardLayoutKey));
      this.settings.language = normalizeLanguage(localStorage.getItem(previewLanguageKey));
      const a=d=>localStorage.getItem("catz.preview."+d), l=a("keyboardTone"), h=a("mouseTone");
      this.settings.christmasTheme = a("christmasTheme") === "true";
      l&&Object.hasOwn(z, l)&&(this.settings.keyboardTone=l), h&&Object.hasOwn(H, h)&&(this.settings.mouseTone=h);
      for(const d of["keyboardVolume", "mouseVolume"]){
        const u=a(d), g=Number(u);
        u&&Number.isInteger(g)&&g>=0&&g<=100&&(this.settings[d]=g)
      }
      for(const d of j){
        const u=localStorage.getItem("catz.preview."+d);
        u!==null&&(this.settings[d]=u!=="false")
      }
      
    }
    catch{
      
    }
    const syncLayout = (event) => {
      if (event.key !== previewKeyboardLayoutKey && event.key !== null) return;
      let keyboardLayout;
      try {
        if (event.storageArea !== localStorage) return;
        keyboardLayout = normalizeKeyboardLayout(localStorage.getItem(previewKeyboardLayoutKey));
      } catch {
        return;
      }
      if (keyboardLayout === this.settings.keyboardLayout) return;
      this.settings = { ...this.settings, keyboardLayout };
      this.onSettings?.(this.settings);
    };
    window.addEventListener("storage", syncLayout);
    this.cleanups.push(() => window.removeEventListener("storage", syncLayout));
    return { settings: this.settings, input: this.frame(), version: J };
  }
  async start(t, e){
    this.onInput = t;
    const state = this.startSettings(e);
    const o=(i, a)=>{
      window.addEventListener(i, a), this.cleanups.push(()=>window.removeEventListener(i, a))
    };
    return o("keydown", i=>{
      if(!i.target?.closest('input,button,[role="dialog"]')&&!this.settings.paused){
        if(this.settings.privacyMode){
          this.anonymousUntil=Date.now()+400;
          return
        }
        if (isCompositionKey(i)) {
          // Composition keys can arrive without a matching keyup.
          this.keys.delete(i.code);
          if (!i.repeat && i.code && i.code !== "Unidentified") this.pulse(i.code);
          return;
        }
        if (!i.repeat && !this.keys.has(i.code)) {
          this.keys.add(i.code);
          this.pulse(i.code);
        }
        if (["Space", "ArrowDown", "ArrowUp"].includes(i.code)) i.preventDefault();
      }
      
    }), o("keyup", i=>{
      this.keys.delete(i.code)
    }), o("blur", ()=>this.clearInput()), o("pagehide", ()=>this.clearInput()), o("pointermove", i=>{
      const a=document.querySelector("canvas");
      if(!a)return;
      const l=a.getBoundingClientRect();
      this.cursor={
        x:(i.clientX-l.left)*B.width/l.width, y:(i.clientY-l.top)*B.height/l.height
      }
      
    }), o("pointerdown", i=>{
      if(i.target?.closest('button,input,[role="dialog"]')||this.settings.paused||this.settings.privacyMode)return;
      const a=["MouseLeft", "MouseMiddle", "MouseRight"][i.button];
      a&&(this.buttons.has(a)||this.pulse(a), this.buttons.add(a))
    }), o("pointerup", i=>{
      const a=["MouseLeft", "MouseMiddle", "MouseRight"][i.button];
      a&&this.buttons.delete(a)
    }), o("wheel", i=>{
      i.target?.closest('[role="dialog"]')||this.pulse(i.deltaY<0?"WheelUp":"WheelDown")
    }), this.interval=setInterval(()=>this.onInput?.(this.frame()), 33), state
    
  }
  async updateSettings(t){
    this.settings={
      ...this.settings, ...t
    };
    if (Object.hasOwn(t, "keyboardLayout")) this.settings.keyboardLayout = normalizeKeyboardLayout(t.keyboardLayout);
    if (Object.hasOwn(t, "language")) this.settings.language = normalizeLanguage(t.language);
    try{
      t.breed&&localStorage.setItem(U, t.breed);
      if (Object.hasOwn(t, "keyboardLayout")) localStorage.setItem(previewKeyboardLayoutKey, this.settings.keyboardLayout);
      if (Object.hasOwn(t, "language")) localStorage.setItem(previewLanguageKey, this.settings.language);
      for(const e of[...j, "keyboardTone", "mouseTone", "keyboardVolume", "mouseVolume", "christmasTheme"])t[e]!==void 0&&localStorage.setItem("catz.preview."+e, String(t[e]))
    }
    catch{
      
    }
    this.anonymousUntil = 0;
    if (this.settings.paused || this.settings.privacyMode) this.clearInput();
    this.onSettings?.(this.settings);
    return this.settings;
  }
  async hitRegions(){
    
  }
  async drag(){
    
  }
  async reset(){
    this.cursor={
      x:345, y:135
    }
    
  }
  async resetWindowBounds(){
    return""
  }
  async quit(){
    
  }
  demo(t){
    if(this.timers.forEach(clearTimeout), this.timers=[], this.keys.clear(), this.buttons.clear(), t==="typing")["KeyM", "KeyO", "KeyS", "KeyS", "KeyL", "KeyI", "KeyN", "KeyG", "Space", "KeyA", "KeyS", "KeyD"].forEach((o, i)=>{
      this.timers.push(setTimeout(()=>{
        if(!this.settings.paused){
          if(this.settings.privacyMode){
            this.anonymousUntil=Date.now()+400;
            return
          }
          this.keys.add(o), this.pulse(o)
        }
        
      }, i*165)), this.timers.push(setTimeout(()=>this.keys.delete(o), i*165+120))
    });
    else if(t==="hold")this.keys=new Set(["ShiftLeft", "KeyA", "KeyL"]), this.keys.forEach(e=>this.pulse(e)), this.timers.push(setTimeout(()=>this.keys.clear(), 4e3));
    else if(t==="mouse")for(let e=0;
    e<70;
    e++)this.timers.push(setTimeout(()=>{
      this.cursor={
        x:230+Math.cos(e/12)*170, y:185+Math.sin(e/10)*120
      }, e%14===0&&(this.buttons.add("MouseLeft"), this.pulse("MouseLeft")), e%14===7&&this.buttons.delete("MouseLeft")
    }, e*35));
    else if(t==="petting")for(let e=0;
    e<90;
    e++)this.timers.push(setTimeout(()=>{
      this.cursor={
        x:230+Math.sin(e*.4)*48, y:153+Math.cos(e*.3)*10
      }
      
    }, e*33))
  }
  dispose(){
    this.clearInput();
    this.cleanups.forEach(t=>t()), this.timers.forEach(clearTimeout), this.interval&&clearInterval(this.interval)
  }
  
}
const w=f?new oe:new ne, ae="/assets/keyboard-mx-clear.wav", re="/assets/keyboard-mx-blue.wav", ce="/assets/mouse-crisp.wav", le="/assets/mouse-g502.wav", ue={
  "mx-clear":ae, "mx-blue":re, crisp:ce, g502:le
};
class A{
  context;
  buffers=new Map;
  sources=new Set;
  revision=0;
  async play(t, e){
    if(e<=0)return;
    const o=this.context??=new AudioContext, i=this.revision, a=performance.now();
    this.buffers.has(t)||this.buffers.set(t, fetch(ue[t]).then(u=>{
      if(!u.ok)throw new Error("Could not load keyboard or mouse sound");
      return u.arrayBuffer()
    }).then(u=>o.decodeAudioData(u)).catch(u=>{
      throw this.buffers.delete(t), u
    }));
    const[l]=await Promise.all([this.buffers.get(t), o.state==="running"?void 0:o.resume()]);
    if(i!==this.revision||performance.now()-a>200)return;
    const h=o.createGain();
    h.gain.value=e/100;
    const d=o.createBufferSource();
    d.buffer=l, d.connect(h).connect(o.destination), this.sources.add(d), d.onended=()=>{
      this.sources.delete(d), d.disconnect(), h.disconnect()
    }, d.start()
  }
  stop(){
    this.revision++;
    for(const t of this.sources)t.stop();
    this.sources.clear()
  }
  dispose(){
    this.stop(), this.context&&this.context.close(), this.context=void 0, this.buffers.clear()
  }
  
}
class me{
  players={
    keyboard:new A, mouse:new A
  };
  lastPulse=0;
  blocked=!1;
  configure(t, e){
    for(const o of["keyboard", "mouse"])(e.paused||e.privacyMode||t[`${o}Sound`]!==e[`${o}Sound`]||t[`${o}Tone`]!==e[`${o}Tone`]||t[`${o}Volume`]!==e[`${o}Volume`])&&this.players[o].stop()
  }
  receive(t, e, o){
    const i=!o||t.privacy||t.systemPrivacy||t.paused||e.paused||e.privacyMode;
    i&&!this.blocked&&(this.players.keyboard.stop(), this.players.mouse.stop()), this.blocked=!!i;
    const a=Date.now();
    for(const l of t.pulses){
      if(l.id<=this.lastPulse||(this.lastPulse=l.id, i||a-l.atMs>200||l.code.startsWith("Wheel")))continue;
      const h=l.code.startsWith("Mouse")?"mouse":"keyboard";
      e[`${h}Sound`]&&this.players[h].play(e[`${h}Tone`], e[`${h}Volume`]).catch(d=>console.warn("Keyboard or mouse sound failed to play", d))
    }
    
  }
  dispose(){
    this.players.keyboard.dispose(), this.players.mouse.dispose()
  }
  
}
const we='<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M19.5 4.5C11 2 4 7 5 13c.6 3.9 4.9 6.1 8.5 4.2C18 14.9 19.5 9.9 19.5 4.5Z" fill="currentColor" opacity=".22"/><path d="M5 20c2-5 5-8 10-11M19.5 4.5C11 2 4 7 5 13c.6 3.9 4.9 6.1 8.5 4.2C18 14.9 19.5 9.9 19.5 4.5Z" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"/></svg>', de='<svg viewBox="0 0 20 20" fill="none" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>', D=[{
  id:"general", title:"General", path:"M4 6h6m4 0h6M4 12h10m4 0h2M4 18h2m4 0h10 M10 3.5v5m4 1v5m-8 1v5"
}, {
  id:"input", title:"Input Sync", path:"M4 6.5h16a1.5 1.5 0 0 1 1.5 1.5v8a1.5 1.5 0 0 1-1.5 1.5H4A1.5 1.5 0 0 1 2.5 16V8A1.5 1.5 0 0 1 4 6.5Z M6.5 10h.1m3.5 0h.1m3.5 0h.1m3.5 0h.1M7 14h.1m3 0h6"
}, {
  id:"privacy", title:"Privacy & Permissions", path:"M12 2.8c2.8 2 5.6 3.2 8 3.6v5.3c0 4.9-3.6 8.1-8 10.2-4.4-2.1-8-5.3-8-10.2V6.4c2.4-.4 5.2-1.6 8-3.6Z M8.7 11.9l2.2 2.2 4.6-4.6"
}], pe={
  handoverAnimation:["Handover animation"],
  keyboardSound:["Keyboard clicks"],
  mouseSound:["Mouse clicks"],
  duelVoice:["Handover sound"],
  alwaysOnTop:["Always on top"],
  clickThrough:["Mouse passthrough", "Click the leaf on the cat to restore interaction."],
  christmasTheme:["Christmas workshop"],
  reducedMotion:["Reduce motion"],
  paused:["Pause input sync"],
  showKeyBubbles:["Key bubbles"],
  showKeyLabels:["Keycap labels"],
  privacyMode:["Privacy mode", "Anonymous paw taps. Input sounds muted."]
};
function F(s){
  return`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${s}"/></svg>`
}
function y(s, { nested = false } = {}){
  const[t, note]=pe[s];
  return`<div class="pref-row${nested ? " pref-row-nested" : ""}">
    <div><span class="pref-label" id="label-${s}">${t}</span>${note ? `<p id="note-${s}">${note}</p>` : ""}</div>
    <button class="switch" type="button" role="switch" aria-checked="false"
      aria-labelledby="label-${s}" ${note ? `aria-describedby="note-${s}"` : ""} data-setting="${s}"><span></span></button>
  </div>`
}
const I=["keyboard", "mouse"];
const inputMonitoringPurpose = "Keyboard and mouse reactions in other apps. Input stays on this Mac.";
const reopenForInputSync = "Quit and reopen Catz to start input sync.";
const enableInputMonitoring = "Turn on Catz in Input Monitoring.";

function mountInputMonitoring(query, usesSystemPreferences) {
  const status = query("#input-monitoring-status");
  const setup = query("#input-monitoring-setup");
  const enableStep = query("#input-monitoring-enable-step");
  const promptNote = query("#input-monitoring-prompt-note");
  const action = query("#input-monitoring-action");
  const feedback = query("#input-monitoring-feedback");
  const overview = query("#input-monitoring-overview");
  const purpose = query("#input-monitoring-purpose");
  const reopenNote = query("#input-monitoring-reopen-note");
  let permissions;
  let pending = false;

  function render() {
    const granted = permissions.inputMonitoring;
    const statusLabel = granted ? "Granted" : "Not allowed";
    if (status.textContent !== translate(statusLabel)) setLocalizedText(status, statusLabel);
    status.classList.toggle("is-ready", granted);
    setup.hidden = granted && permissions.listenerRunning;
    enableStep.hidden = granted;
    promptNote.hidden = granted;
    overview.hidden = permissions.listenerRunning;
    setLocalizedText(query("#input-monitoring-overview-note"), granted ? reopenForInputSync : enableInputMonitoring);
    setLocalizedText(purpose, granted && !permissions.listenerRunning ? reopenForInputSync : inputMonitoringPurpose);
    reopenNote.hidden = granted;
    action.hidden = false;
    const settingsLabel = usesSystemPreferences ? "Open System Preferences" : "Open System Settings";
    setLocalizedText(action, granted ? settingsLabel : "Set up Input Monitoring");
    action.classList.toggle("primary-button", !granted);
    action.classList.toggle("secondary-button", granted);
  }

  action.addEventListener("click", async () => {
    if (pending || !permissions) return;
    pending = true;
    action.setAttribute("aria-disabled", "true");
    setLocalizedText(feedback, "");
    try {
      await b("setup_input_monitoring");
    } catch (error) {
      console.warn("Input Monitoring action failed", error);
      setLocalizedText(feedback, "Couldn’t open System Settings. Search your Mac’s settings for Input Monitoring.");
    } finally {
      pending = false;
      action.removeAttribute("aria-disabled");
    }
  });

  return (next) => {
    if (next.inputMonitoring && permissions?.inputMonitoring === false) {
      setLocalizedText(feedback, "");
    }
    permissions = next;
    render();
  };
}

function he(s){
  const t=s==="keyboard"?"Keyboard":"Mouse", e=s==="keyboard"?z:H;
  return`<div class="pref-group">
    ${y(`${s}Sound`)}
    <div class="pref-row">
      <label class="pref-label" for="${s}-tone">${t} tone</label>
      <div class="sound-options">
        <select class="breed-select" id="${s}-tone">
          ${Object.entries(e).map(([o,i])=>`<option value="${o}">${
    i
  }
  </option>`).join("")}
        </select><button class="secondary-button"id="${s}-preview"type="button"aria-label="Preview ${t} tone">Preview</button>
      </div></div>
    <div class="pref-row">
      <label class="pref-label" for="${s}-volume">${t} volume</label><div class="scale-control"><input id="${s}-volume"type="range"min="0"max="100"step="1"><output id="${s}-value"for="${s}-volume"></output>
      </div></div>
  </div>` }

const systemLayoutMessages = {
  browser: "Layout reported by the browser.",
  windows: "Layout reported by Windows.",
  macos: "Layout reported by macOS.",
  xkb: "Layout reported by Linux (XKB).",
};

function keyboardLayoutSettings() {
  return `<details class="pref-group keyboard-layout-settings" id="keyboard-layout-advanced">
    <summary class="pref-label">Advanced</summary>
    <div class="pref-row keyboard-layout-row">
      <label class="pref-label" for="keyboard-layout">Keyboard layout</label>
      <select class="breed-select" id="keyboard-layout" aria-describedby="keyboard-layout-catalog-status keyboard-layout-source keyboard-layout-form">
        ${keyboardLayoutChoices.map(({ value, label }) => `<option value="${value}">${label}</option>`).join("")}
      </select>
    </div>
    <div class="keyboard-layout-detail">
      <p class="pref-note" id="keyboard-layout-catalog-status" role="status" hidden></p>
      <p class="pref-note" id="keyboard-layout-source" role="status"></p>
      <p class="pref-note" id="keyboard-layout-form"></p>
      <div class="keyboard-layout-preview" id="keyboard-layout-preview" role="group"
        aria-label="Keyboard layout preview" aria-describedby="keyboard-layout-hint" tabindex="0">
        <div class="keyboard-layout-keys" aria-hidden="true" translate="no"></div>
      </div>
      <p class="pref-note" id="keyboard-layout-hint"></p>
    </div>
  </details>`;
}

function displayedKeyboardForm(model) {
  if (model.form) return model.form;
  // These keys identify the shape drawn by the model when its physical form is unknown.
  if (model.byCode.has("IntlYen")) return "jis";
  if (model.byCode.has("IntlRo")) return "abnt2";
  return model.byCode.has("IntlBackslash") ? "iso" : "ansi";
}

const percent = (fraction) => `${fraction * 100}%`;

function createLayoutKey({ code, label, latinLabel, shiftLabel, usesEastAsianFont, x, y, width, height, outline }) {
  const key = document.createElement("span");
  key.className = "keyboard-layout-key";
  if (usesEastAsianFont) key.classList.add("keyboard-layout-key-east-asian");
  key.dataset.code = code;
  if (latinLabel || shiftLabel) {
    key.classList.add("keyboard-layout-key-printed");
    if (label) key.classList.add("has-primary-legend");
    if (latinLabel && shiftLabel) key.classList.add("has-two-secondary-legends");
    for (const [position, text] of [["primary", label], ["latin", latinLabel], ["shift", shiftLabel]]) {
      if (!text) continue;
      const legend = document.createElement("span");
      legend.className = `keyboard-layout-legend-${position}`;
      legend.textContent = text;
      key.append(legend);
    }
  } else if (code === "Backquote" && (label === "半角/全角" || label === "半/全")) {
    key.classList.add("keyboard-layout-key-jis-mode");
    for (const part of label.split(/(\/)/)) {
      const line = document.createElement("span");
      line.textContent = part;
      line.hidden = part === "/";
      key.append(line);
    }
  } else {
    key.textContent = label ?? "";
    if (label?.includes(" ")) key.classList.add("keyboard-layout-key-multiline");
  }
  Object.assign(key.style, { left: percent(x), top: percent(y), width: percent(width), height: percent(height) });
  if (outline) {
    const points = outline.map(([px, py]) => `${percent((px - x) / width)} ${percent((py - y) / height)}`);
    key.style.clipPath = `polygon(${points.join(", ")})`;
  }
  return key;
}

function mountKeyboardLayout(query, save, platform) {
  const advanced = query("#keyboard-layout-advanced");
  const inputPage = query("#page-input");
  const select = query("#keyboard-layout");
  const catalogStatus = query("#keyboard-layout-catalog-status");
  const source = query("#keyboard-layout-source");
  const form = query("#keyboard-layout-form");
  const preview = query("#keyboard-layout-preview");
  const keys = query(".keyboard-layout-keys");
  const hint = query("#keyboard-layout-hint");
  const pressed = new Set();
  const pulseTimers = new Map();
  const caps = new Map();
  const catalogIds = new Set();
  let catalogLoad;
  let catalogGroup;
  let savedCatalogOption;
  let disposed = false;
  let snapshot;
  let preference;
  let revision = 0;
  let model;
  let sourceMessage;
  let blocked;
  const resolve = (value, activeLayout) => resolveKeyboardLayout(value, activeLayout, platform);

  function clearKeyPulse(key) {
    const timer = pulseTimers.get(key);
    if (timer === undefined) return;
    clearTimeout(timer);
    pulseTimers.delete(key);
    key.classList.remove("is-pulsing");
  }

  function releaseKeys() {
    for (const key of pressed) key.classList.remove("is-pressed");
    pressed.clear();
    for (const key of pulseTimers.keys()) clearKeyPulse(key);
  }

  function render(next, message) {
    if (sourceMessage !== message) {
      sourceMessage = message;
      setLocalizedText(source, message);
    }
    if (next === model) return;
    model = next;
    releaseKeys();
    caps.clear();
    preview.hidden = hint.hidden = !next;
    form.hidden = !next;
    if (!next) {
      setLocalizedText(form, "");
      keys.replaceChildren();
      return;
    }
    const formMessage = next.form
      ? "Keyboard preview · {form}"
      : "Physical keyboard shape unknown. The preview uses {form}.";
    setLocalizedText(form, formMessage, { form: displayedKeyboardForm(next).toUpperCase() });
    for (const geometry of next.keys) caps.set(geometry.code, createLayoutKey(geometry));
    keys.replaceChildren(...caps.values());
  }

  function renderCurrent() {
    const next = resolve(preference, snapshot);
    const message = next.status === "manual" ? "Using the selected layout."
      : next.status === "system" ? systemLayoutMessages[snapshot.source]
      : "System layout unavailable. Showing US QWERTY. Choose a layout to override.";
    render(next, message);
  }

  function syncCatalogLanguage() {
    if (catalogGroup) catalogGroup.label = translate("System layout catalog");
  }

  function syncSelection() {
    savedCatalogOption?.remove();
    savedCatalogOption = undefined;
    if (isCatalogLayout(preference) && !catalogIds.has(preference)) {
      // The stable preference can be restored before its catalog name is available.
      savedCatalogOption = new Option("", preference);
      savedCatalogOption.disabled = true;
      setLocalizedText(savedCatalogOption, "Saved system layout");
      select.append(savedCatalogOption);
    }
    select.value = preference;
  }

  async function populateCatalog() {
    catalogStatus.hidden = false;
    setLocalizedText(catalogStatus, "Loading the system layout catalog…");
    try {
      const choices = await loadKeyboardLayoutCatalog();
      if (disposed) return;
      if (choices?.length) {
        catalogGroup = document.createElement("optgroup");
        syncCatalogLanguage();
        for (const { value, label } of choices) {
          const option = new Option(label, value);
          option.translate = printedLayoutIds.has(value);
          catalogGroup.append(option);
          catalogIds.add(value);
        }
        select.append(catalogGroup);
        syncSelection();
        setLocalizedText(catalogStatus, "");
        catalogStatus.hidden = true;
        return;
      }
    } catch {
      // The built-in shortcuts stay usable if the catalog cannot be loaded.
    }
    if (!disposed) setLocalizedText(catalogStatus, "Could not load the system layout catalog.");
  }

  function loadCatalog() {
    catalogLoad ??= populateCatalog();
    return catalogLoad;
  }

  async function loadSelectedLayout(next, requested, catalog) {
    try {
      if (catalog) await catalog;
      if (requested !== revision) return;
      if (!catalog || catalogIds.has(next)) {
        await loadKeyboardLayoutVariant(next);
        if (requested !== revision) return;
        if (resolve(next, null).status === "manual") {
          renderCurrent();
          return;
        }
      }
    } catch {
      // Leave the selection visible so the user can switch to another layout.
    }
    if (requested === revision) render(resolve("auto", null), "Keyboard layout could not load. Showing US QWERTY.");
  }

  function setPreference(value) {
    const next = normalizeKeyboardLayout(value);
    if (preference === next) return;
    preference = next;
    syncSelection();
    const requested = ++revision;
    releaseKeys();
    const catalog = isCatalogLayout(next) ? loadCatalog() : null;
    if (next === "auto" || resolve(next, null).status === "manual") {
      renderCurrent();
      return;
    }
    render(null, "Loading keyboard layout…");
    void loadSelectedLayout(next, requested, catalog);
  }

  function setBlocked(next) {
    if (blocked === next) return;
    blocked = next;
    if (blocked) releaseKeys();
    setLocalizedText(hint, blocked ? "Keyboard practice is paused." : "Focus the preview and press a key to see its position.");
  }

  preview.addEventListener("keydown", (event) => {
    const { code } = event;
    if (blocked || code === "Tab" || code === "Escape") return;
    const key = caps.get(code);
    if (!key) return;
    if (isCompositionKey(event)) {
      if (pressed.delete(key)) key.classList.remove("is-pressed");
      if (!event.repeat) {
        clearKeyPulse(key);
        key.classList.add("is-pulsing");
        pulseTimers.set(key, setTimeout(() => clearKeyPulse(key), 135));
      }
      return;
    }
    if (!event.repeat) {
      clearKeyPulse(key);
      pressed.add(key);
      key.classList.add("is-pressed");
    }
    if (!event.altKey && !event.ctrlKey && !event.metaKey && !event.shiftKey
      && (code === "Space" || code.startsWith("Arrow"))) event.preventDefault();
  });
  preview.addEventListener("keyup", ({ code }) => {
    const key = caps.get(code);
    if (pressed.delete(key)) key.classList.remove("is-pressed");
  });
  preview.addEventListener("blur", releaseKeys);
  window.addEventListener("blur", releaseKeys);
  window.addEventListener("pagehide", releaseKeys);
  advanced.addEventListener("toggle", () => {
    if (advanced.open) void loadCatalog();
    else releaseKeys();
  });
  select.addEventListener("keydown", (event) => { if (event.code === "Escape") event.stopPropagation(); });
  select.addEventListener("change", () => {
    setPreference(select.value);
    save(select.value);
  });

  setPreference("auto");
  setBlocked(false);
  const watchOptions = f ? { invoke: b, listen: E } : {
    isForegroundActive: () => preference === "auto" && advanced.open && !inputPage.hidden,
  };
  const stopWatching = watchSystemKeyboardLayout((next) => {
    snapshot = next;
    if (preference === "auto") {
      releaseKeys();
      renderCurrent();
    }
  }, watchOptions);
  return {
    setPreference,
    setBlocked,
    syncCatalogLanguage,
    dispose() {
      disposed = true;
      revision++;
      releaseKeys();
      stopWatching();
      window.removeEventListener("blur", releaseKeys);
      window.removeEventListener("pagehide", releaseKeys);
    },
  };
}

function ke(s, t, { usesSystemPreferences = false, desktopAvailable = true, workshopActions, platform = navigator.userAgentData?.platform || navigator.platform } = {}) {
  const monitoringPrompt = usesSystemPreferences
    ? "If macOS shows a permission prompt, choose Open System Preferences."
    : "If macOS shows a permission prompt, choose Open System Settings.";
  const monitoringPath = usesSystemPreferences
    ? "Security &amp; Privacy → Privacy → Input Monitoring"
    : "Privacy &amp; Security → Input Monitoring";
  const e=n=>s.querySelector(n);let o={...X};const i=new A;let a,h;s.innerHTML=`<section class="settings-panel" id="settings" role="dialog" aria-labelledby="settings-title">
      <header class="panel-titlebar" data-tauri-drag-region>
        <span class="panel-title" id="settings-title">Settings</span>
        <button class="icon-button" id="close-settings" type="button" aria-label="Close settings">${
    de
  }
  </button>
      </header><div class="panel-layout"><aside class="panel-sidebar">
          <nav aria-label="Settings sections">${D.map(({id:n,title:c,path:r})=>`
            <button type="button" data-page="${n}" aria-controls="page-${n}" ${n==="general"?'aria-current="page"':""}>
              ${F(r)}<span>${c}</span></button>`).join("")}
          </nav><footer class="panel-footer"><div><strong>${
    m
  }
  </strong><span>${J}</span></div>
            <button class="icon-button" id="quit" type="button" aria-label="Quit ${m}" title="Quit ${m}">${F("M12 3v8m-4.5-6a8 8 0 1 0 9 0")}</button></footer>
        </aside><div class="panel-scroll"><section id="page-general"aria-labelledby="title-general"><h1 id="title-general">General</h1>
            ${desktopAvailable ? "" : '<p class="pref-note" id="desktop-unavailable"></p>'}
            ${isMac ? `<div class="pref-group input-monitoring-overview" id="input-monitoring-overview" hidden>
              <div class="pref-row">
                <div><span class="pref-label">Input Monitoring</span><p id="input-monitoring-overview-note"></p></div>
                <button class="secondary-button" type="button" data-open-privacy>View Input Monitoring</button>
              </div>
            </div>` : ""}
            <h3>Appearance &amp; motion</h3>
            <div class="pref-group">
              ${y("christmasTheme")}
              ${workshopActions ? `<div class="workshop-setting-preview">
                <canvas id="workshop-preview" width="980" height="764" role="img" aria-label="Christmas workshop"></canvas>
              </div>
              <div class="pref-row" id="christmas-workshop-actions" hidden>
                <div>
                  <div class="studio-inline">
                    <button class="primary-button" type="button" id="workshop-open-gift">Open the gift</button>
                    <button class="secondary-button" type="button" id="workshop-save-card">Write a Christmas card</button>
                  </div>
                  <p id="workshop-feedback" role="status"></p>
                </div>
              </div>` : ""}
            </div>
            <div class="pref-group"><div class="pref-row"><label class="pref-label"for="breed">Cat breed</label>
                <select id="breed" class="breed-select" style="max-inline-size: 65%">
                  ${Object.entries(Y).map(([n,c])=>`<option value="${n}">${c}</option>`).join("")}
                </select>
              </div>
              <div class="pref-row scale-row">
                <label class="pref-label" for="scale">Desktop pet size</label>
                <div class="scale-control">
                  <input id="scale" type="range" min="65" max="140" step="5" value="100"/>
                  <output id="scale-value" for="scale">100%</output>
                </div>
              </div>
              ${y("reducedMotion")}
            </div>
            <div class="pref-group">
              ${y("handoverAnimation")}
              ${y("duelVoice", { nested: true })}
            </div>
            ${desktopAvailable ? `<h3>Desktop window</h3>
            <div class="pref-group">
              ${y("alwaysOnTop")}
              ${y("clickThrough")}
              <div class="pref-row">
                <span class="pref-label">Cat position</span>
                <button class="secondary-button" id="reset-position" type="button">Find my cat</button>
              </div>
            </div>` : ""}
          </section>
          <section id="page-input" aria-labelledby="title-input" hidden>
            <h1 id="title-input">Input Sync</h1>
            <h3>Connection</h3>
            <div class="pref-group">
              <div class="pref-row">
                <div><span class="pref-label">Global keyboard &amp; mouse</span><p id="permission-description">Checking connection…</p></div>
                <span class="connection-status" id="permission-badge" role="status">Checking</span>
              </div>
              ${isMac ? `<div class="pref-row" id="connection-help" hidden>
                <button type="button" class="secondary-button" data-open-privacy>View Input Monitoring</button>
              </div>` : ""}
              ${y("paused")}
            </div>
            <h3>Keyboard feedback</h3>
            <div class="pref-group">${y("showKeyBubbles")}${y("showKeyLabels")}</div>
            ${keyboardLayoutSettings()}
            <h3>Keyboard &amp; mouse sounds</h3>
            ${I.map(he).join("")}
          </section>
          <section id="page-privacy" aria-labelledby="title-privacy" hidden>
            <h1 id="title-privacy" tabindex="-1">Privacy &amp; Permissions</h1>
            ${isMac ? `<section class="pref-group input-monitoring-card" aria-labelledby="input-monitoring-title">
              <div class="input-monitoring-heading">
                <h2 class="pref-label" id="input-monitoring-title">Input Monitoring</h2>
                <span class="connection-status" id="input-monitoring-status" role="status">Checking</span>
              </div>
              <div class="input-monitoring-actions">
                <p id="input-monitoring-purpose">${inputMonitoringPurpose}</p>
                <button class="primary-button" type="button" id="input-monitoring-action" aria-describedby="input-monitoring-purpose" hidden>Set up Input Monitoring</button>
              </div>
              <p id="input-monitoring-feedback" role="status"></p>
              <div id="input-monitoring-setup" hidden>
                <p id="input-monitoring-prompt-note">${monitoringPrompt}</p>
                <ol class="input-monitoring-guide" role="list" aria-labelledby="input-monitoring-title">
                  <li id="input-monitoring-enable-step">
                    <div class="input-monitoring-illustration" aria-hidden="true">
                      <div class="input-monitoring-example">
                        <span class="input-monitoring-example-title">Input Monitoring</span>
                        <div class="input-monitoring-example-row">
                          <img src="/assets/icon-master.png" alt="" width="20" height="20">
                          <strong translate="no">Catz</strong>
                          <span class="input-monitoring-example-switch"></span>
                        </div>
                      </div>
                    </div>
                    <p>Turn on Catz</p>
                    <p class="input-monitoring-step-note">${monitoringPath}</p>
                  </li>
                  <li>
                    <div class="input-monitoring-illustration input-monitoring-reopen-art" aria-hidden="true">
                      <div class="input-monitoring-reopen-example">
                        <img src="/assets/icon-master.png" alt="" width="38" height="38">
                        <span>↻</span>
                      </div>
                    </div>
                    <p>Quit &amp; Reopen</p>
                    <p class="input-monitoring-step-note" id="input-monitoring-reopen-note">If macOS asks</p>
                  </li>
                </ol>
              </div>
            </section>` : ""}
            <div class="pref-group">${y("privacyMode")}</div>
            <button class="secondary-button" id="open-privacy-policy" type="button" hidden>Privacy policy</button>
            ${isMac ? "" : '<p class="pref-note">Catz processes keyboard and mouse activity in memory on this device.</p>'}
            ${L?'<p class="pref-note">Windows connects to keyboard and mouse at launch. Pause it under Input Sync, or turn on privacy mode at any time.</p>':""}
          </section>
        </div>
      </div>
      <div class="toast" id="panel-toast" role="status" hidden></div>
    </section>`;
  const d=e("#settings"), u=e("#scale"), g=e("#breed"), Q=[...d.querySelectorAll("[data-setting]")];
  const updateInputMonitoring = isMac ? mountInputMonitoring(e, usesSystemPreferences) : null;
  const keyboardLayout = mountKeyboardLayout(e, (value) => $({ keyboardLayout: value }, "Could not save the keyboard layout."), platform);
  const syncBrowserLanguage = f ? null : installLanguagePicker(e(".panel-sidebar"), {
    language: o.language,
    macOS: false,
    save: (language) => w.updateSettings({ language }),
    onError: (message) => k(message),
  });
  let settingsRevision = 0;
  const workshopControls = e("#christmas-workshop-actions");
  const workshopFeedback = e("#workshop-feedback");
  const workshopToggle = e('[data-setting="christmasTheme"]');
  const workshopPreview = workshopActions?.createPreview?.(e("#workshop-preview"));
  let committedSettings = o;
  let settingsQueue = Promise.resolve();
  const pendingSettings = new Set();
  if (workshopControls) {
    const openGift = e("#workshop-open-gift");
    const saveCard = e("#workshop-save-card");
    let pending = false;
    const available = () => workshopControls.isConnected && !workshopControls.closest("[hidden]");

    async function runWorkshopAction(action, onResult, failureMessage) {
      if (pending || !available()) return;
      pending = true;
      openGift.setAttribute("aria-disabled", "true");
      saveCard.setAttribute("aria-disabled", "true");
      workshopFeedback.replaceChildren();
      try {
        const result = await action();
        if (available()) onResult(result);
      } catch {
        if (available()) setLocalizedText(workshopFeedback, failureMessage);
      } finally {
        pending = false;
        openGift.removeAttribute("aria-disabled");
        saveCard.removeAttribute("aria-disabled");
      }
    }

    const giftFailure = "Could not open the gift.";
    openGift.addEventListener("click", () => runWorkshopAction(workshopActions.openGift, (opened) => {
      if (opened === false) setLocalizedText(workshopFeedback, giftFailure);
      else W({ revealPet: true });
    }, giftFailure));
    saveCard.addEventListener("click", () => runWorkshopAction(() => {
      saveCard.focus({ preventScroll: true });
      return openWorkshopCardEditor({
        getSettings: () => o,
        renderCard: workshopActions.renderCard,
        native: f,
        invoke: b,
        isAvailable: available,
      });
    }, (saved) => {
      if (saved) setLocalizedText(workshopFeedback, "Christmas card saved.");
    }, "Could not save the Christmas card."));
  }
  function C(n){
    for(const{
      id:c
    }
    of D){
      const r=c===n, p=e(`[data-page="${c}"]`);
      r?p.setAttribute("aria-current", "page"):p.removeAttribute("aria-current"), e(`#page-${c}`).hidden=!r
    }
    e(".panel-scroll").scrollTop=0;
    syncWorkshopCardEditor();
  }
  for(const{
    id:n
  }
  of D)e(`[data-page="${n}"]`).addEventListener("click", ()=>C(n));
  for (const button of d.querySelectorAll("[data-open-privacy]")) {
    button.addEventListener("click", () => {
      C("privacy");
      e("#title-privacy").focus();
    });
  }
  function N(n){
    e("#scale-value").textContent=`${n}%`, u.setAttribute("aria-valuetext", `${n}%`);
    const c=(n-Number(u.min))/(Number(u.max)-Number(u.min));
    u.style.setProperty("--filled", `${100*c}%`)
  }
  function O(n, c){
    const r=e(`#${n}-volume`);
    e(`#${n}-value`).textContent=`${c}%`, r.setAttribute("aria-valuetext", `${c}%`), r.style.setProperty("--filled", `${c}%`)
  }
  function k(n){
    const c=e("#panel-toast");
    setLocalizedText(c, n), c.hidden=!1, clearTimeout(h), h=setTimeout(()=>{
      c.hidden=!0
    }, 4500)
  }
  function v(n){
    console.error(n), k(typeof n=="string"?n:"That action did not complete. Try again from the menu bar.")
  }
  function M(n){
    o={
      ...X,
      ...n
    };
    keyboardLayout.setPreference(o.keyboardLayout);
    keyboardLayout.setBlocked(Boolean(o.paused || o.privacyMode || a?.systemPrivacy));
    if (syncBrowserLanguage) {
      setLanguage(o.language);
      syncBrowserLanguage(o.language);
    }
    keyboardLayout.syncCatalogLanguage();
    const customNames = new Map((n.customCats || []).map((cat) => [cat.id, cat.name]));
    const names = new Map([...Object.entries(Y), ...customNames]);
    const options = [];
    const savedCats = document.createElement("optgroup");
    savedCats.label = translate("Saved cats");
    for (const [id, name] of names) {
      const option = new Option(name, id);
      if (customNames.has(id)) {
        option.translate = false;
        savedCats.append(option);
      } else {
        options.push(option);
      }
    }
    if (savedCats.childElementCount) options.push(savedCats);
    g.replaceChildren(...options);
    g.value=o.breed;
    for(const r of I){
      e(`#${r}-tone`).value=o[`${r}Tone`];
      const p=o[`${r}Volume`];
      e(`#${r}-volume`).value=String(p), O(r, p)
    }
    for(const r of Q){
      const p=r.dataset.setting;
      r.setAttribute("aria-checked", String(o[p]))
    }
    e('[data-setting="duelVoice"]').disabled = !o.handoverAnimation || o.reducedMotion;
    workshopPreview?.sync(o);
    if (workshopControls) {
      const focusedAction = workshopControls.contains(document.activeElement);
      const hadEditor = !!document.querySelector(".christmas-card-editor[open]");
      workshopControls.hidden = o.christmasTheme !== true;
      if (workshopControls.hidden) workshopFeedback.replaceChildren();
      syncWorkshopCardEditor();
      if (workshopControls.hidden && (focusedAction || hadEditor && document.activeElement === document.body)) {
        workshopToggle.focus({ preventScroll: true });
      }
    }
    const c=Math.round(o.scale*100);
    u.value=String(c), N(c), a&&R(a)
  }
  function syncSettings(next) {
    committedSettings = next;
    M(Object.assign({}, next, ...pendingSettings));
  }
  function $(patch, errorMessage) {
    const showImmediately = ["christmasTheme", "reducedMotion", "paused", "keyboardLayout"].some(key => Object.hasOwn(patch, key));
    if (showImmediately) {
      pendingSettings.add(patch);
      syncSettings(committedSettings);
    }
    // Apply settings patches in order and keep newer native broadcasts authoritative.
    settingsQueue = settingsQueue.then(async () => {
      const revision = settingsRevision;
      let next;
      try {
        next = await w.updateSettings(patch);
      } catch (error) {
        if (errorMessage) k(errorMessage);
        else v(error);
      } finally {
        pendingSettings.delete(patch);
        syncSettings(next && settingsRevision === revision ? next : committedSettings);
      }
    });
  }
  function R(state){
    const { permissions } = state;
    const { listenerRunning, inputMonitoring, supported, message } = permissions;
    const description = e("#permission-description");
    const badge = e("#permission-badge");
    let connection = "Needs permission";
    let detail = "";
    let detailValues;

    if (!f) {
      connection = "Preview";
      detail = "Browser preview only reacts to this page.";
    } else if (listenerRunning) {
      connection = "Connected";
      if (state.paused || o.paused) {
        detail = "Sync is paused. The cat will not react to input.";
      } else if (state.systemPrivacy) {
        detail = "Secure input is active. Keyboard feedback is paused.";
      } else if (o.privacyMode) {
        detail = "Privacy mode is on. Typing shows only anonymous paw taps.";
      }
    } else if (!desktopAvailable) {
      connection = "Preview";
      detail = message;
      setLocalizedText(e("#desktop-unavailable"), detail);
    } else if (supported === false) {
      detail = "Global input is not supported on this system.";
    } else if (isMac) {
      if (inputMonitoring) connection = "Input sync disconnected";
      detail = inputMonitoring ? reopenForInputSync : inputMonitoringPurpose;
    } else if (L) {
      if (inputMonitoring) connection = "Connecting";
      detail = "Connecting to keyboard and mouse. If it stays disconnected, quit and reopen the app.";
    } else if (message?.startsWith("Input sync disconnected: ")) {
      connection = "Input sync disconnected";
      detail = "Input sync disconnected. {error}";
      detailValues = { error: message.slice("Input sync disconnected: ".length) };
    } else {
      if (inputMonitoring) connection = "Connecting";
      detail = message || "Waiting for Input Monitoring.";
    }

    if (description.textContent !== translate(detail, detailValues)) {
      setLocalizedText(description, detail, detailValues);
    }
    if (badge.textContent !== translate(connection)) setLocalizedText(badge, connection);
    badge.classList.toggle("is-ready", f && listenerRunning);
    if (updateInputMonitoring) {
      e("#connection-help").hidden = listenerRunning;
      updateInputMonitoring(permissions);
    }
  }
  function ee(n){
    a=n, R(n);
    keyboardLayout.setBlocked(Boolean(o.paused || o.privacyMode || n.systemPrivacy));
  }
  for(const n of I){
    const c=e(`#${n}-tone`), r=e(`#${n}-volume`), p=()=>{
      i.stop(), i.play(c.value, Number(r.value)).catch(v)
    };
    c.addEventListener("change", ()=>{
      p(), $({
        [`${n}Tone`]:c.value
      })
    }), r.addEventListener("input", ()=>O(n, Number(r.value))), r.addEventListener("change", ()=>{
      p(), $({
        [`${n}Volume`]:Number(r.value)
      })
    }), e(`#${n}-preview`).addEventListener("click", p)
  }
  function W(options){
    if (!f) {
      keyboardLayout.dispose();
      workshopPreview?.dispose();
    }
    i.dispose(), t(options);
    syncWorkshopCardEditor();
  }
  e("#close-settings").addEventListener("click", () => W()), s.addEventListener("keydown", n=>{
    if(n.key==="Escape"&&(n.preventDefault(), W()), n.key==="Tab"&&!f){
      const c=[...d.querySelectorAll("button:enabled, input:enabled, select:enabled, summary, [tabindex='0']")].filter(_=>_.getClientRects().length>0), r=c[0], p=c.at(-1);
      n.shiftKey&&document.activeElement===r?(n.preventDefault(), p?.focus()):!n.shiftKey&&document.activeElement===p&&(n.preventDefault(), r?.focus())
    }
    
  }), d.addEventListener("click", n=>{
    const r=n.target.closest("[data-setting]")?.dataset.setting;
    r&&$({
      [r]:!o[r]
    })
  });
  let T;
  function x(){
    clearTimeout(T);
    const n=Number(u.value)/100;
    n!==o.scale&&$({
      scale:n
    })
  }
  return u.addEventListener("input", ()=>{
    N(Number(u.value)), clearTimeout(T), T=setTimeout(x, 120)
  }), u.addEventListener("change", x), g.addEventListener("change", ()=>{
    $({
      breed:g.value
    })
  }), e("#reset-position")?.addEventListener("click", ()=>{
    w.reset().then(()=>k(f?"The cat is back in a visible desktop position.":"The desktop app can recover the window position.")).catch(v)
  }), e("#quit").addEventListener("click", ()=>{
    f?w.quit().catch(v):k("You can close this tab to leave the browser preview.")
  }), {
    setSettings(settings) {
      settingsRevision++;
      syncSettings(settings);
    },
    setStatus:ee, report:v
  }
  
}
export{
  Y as B, X as D, f as I, be as R, B as S, q as T, me as a, w as b, fe as c, E as d, ge as e, ve as f, b as i, we as l, ke as m, ye as o, m as p
};
