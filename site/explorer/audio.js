/* awzf-ui-sound/0.1 — synthesized feedback, never quantum sonification.
   Silent until explicitly enabled. Persist intent; unlock only in a user gesture. */
(function(root) {
  "use strict";
  var ctx, master, bus, enabled = false, active = 0, last = -Infinity, button;
  try { enabled = localStorage.getItem("awzf-sound") === "on"; } catch(e) {}
  var presets = { select:[293.66,.07], toggle:[349.23,.09], view:[392,.18], genome:[440,.24], flip:[261.63,.14], capture:[523.25,.12], enabled:[293.66,.2] };
  function label(message) {
    if (!button) return;
    button.textContent = message || (enabled ? "Sound on" : "Sound off");
    button.setAttribute("aria-pressed", String(enabled));
    button.title = "Optional synthesized interface sounds. Click to " + (enabled ? "mute" : "enable") + ".";
  }
  async function unlock() {
    var C = root.AudioContext || root.webkitAudioContext;
    if (!C) throw new Error("unsupported");
    if (!ctx) {
      ctx = new C(); master = ctx.createGain(); master.gain.value = .22;
      bus = ctx.createGain(); bus.gain.value = .45; bus.connect(master); master.connect(ctx.destination);
    }
    if (ctx.state === "suspended") await ctx.resume();
    if (ctx.state !== "running") throw new Error("blocked");
  }
  function tone(frequency, start, length, gain) {
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.setValueAtTime(frequency, start);
    o.frequency.exponentialRampToValueAtTime(frequency * .995, start + length);
    g.gain.setValueAtTime(.0001,start); g.gain.exponentialRampToValueAtTime(gain,start+.008);
    g.gain.exponentialRampToValueAtTime(.0001,start+length);
    o.connect(g); g.connect(bus); active++;
    o.onended = function() { active--; o.disconnect(); g.disconnect(); };
    o.start(start); o.stop(start+length+.01);
  }
  async function play(event) {
    if (!enabled || document.hidden) return;
    try {
      await unlock();
      var now = ctx.currentTime, p = presets[event] || presets.select;
      if (now-last < .065 || active >= 6) return;
      last = now; tone(p[0],now,p[1],.32);
      if (/^(view|genome|enabled|flip)$/.test(event)) tone(p[0]*1.5,now+.045,p[1]*.8,.12);
    } catch(e) { enabled = false; label("Sound unavailable"); }
  }
  // The switch lives on the settings page (#sound-setting); other pages only play, if sound is on.
  function mount() {
    var slot = document.querySelector("#sound-setting"); if (!slot) return;
    button = document.createElement("button"); button.className = "btn sound-toggle"; button.type = "button";
    button.setAttribute("aria-label","Toggle interface sound"); label();
    button.onclick = async function() {
      enabled = !enabled;
      try { localStorage.setItem("awzf-sound",enabled ? "on" : "off"); } catch(e) {}
      if (master) master.gain.value = enabled ? .22 : 0;
      label(); if (enabled) await play("enabled");
    };
    slot.appendChild(button);
  }
  document.addEventListener("click",function(e) {
    var el = e.target.closest("button,a,select"); if (!el || el === button) return;
    if (el.closest("#genome-seg,#deck")) play("genome");
    else if (el.closest("#modes,#level-seg") || el.matches("[data-design],[data-market]")) play("view");
    else if (el.matches("#b-spin,#b-reset")) play("toggle");
    else if (el.matches("#b-link,#metadata-download")) play("select");
  });
  document.addEventListener("visibilitychange",function() { if(master) master.gain.value = document.hidden || !enabled ? 0 : .22; });
  root.AWZFAudio = {version:"awzf-ui-sound/0.1",play:play,isEnabled:function(){return enabled;}};
  mount();
})(window);
