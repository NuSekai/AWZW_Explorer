/* View 06 · Expression: the origin pixel lens (origin-decoder-v1), shown as it works.
   Shots 0–5 (sorted) become the name, shots 6–9 the ticker: 8 bits → a number → mod 26 → a letter.
   Shots 10–15 are the 8×6 face: 1 = ink, 0 = paper. Nothing here is new data; it replays the decode.
   Used by space.js in "expression" mode. */
(function (root) {
  "use strict";
  var A = root.AWZF, timers = [], AZ = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";
  function clear() { timers.forEach(function (t) { clearTimeout(t); clearInterval(t); }); timers = []; }
  function later(ms, fn) { timers.push(setTimeout(fn, ms)); }

  function face(g) { var rows = []; for (var r = 0; r < 6; r++) rows.push(g.slice(80 + r * 8, 88 + r * 8)); return rows; }
  function mirrored(row) { return row === row.split("").reverse().join(""); }

  // sit just below the creature's name block, whatever its size
  function place(el) {
    var view = el.parentNode, id = view && view.querySelector(".ident");
    if (!id) return;
    el.style.top = Math.round(id.getBoundingClientRect().bottom - view.getBoundingClientRect().top + 10) + "px";
  }
  function render(el, G, opts) {
    opts = opts || {};
    clear();
    place(el);
    if (!el._placed) { el._placed = true; root.addEventListener("resize", function () { place(el); }); }
    var g = G.g, D = A.genomes.g0, isD = g === D.g, word = G.name + G.ticker, word0 = D.name + D.ticker;
    var rows = face(g), rows0 = face(D.g), animate = opts.animate !== false;
    var same = 0; for (var i = 80; i < 128; i++) if (g[i] === D.g[i]) same++;
    var inPlace = 0; for (i = 0; i < 6; i++) if (G.name[i] === D.name[i]) inPlace++;
    var sym = rows.filter(mirrored).length;

    var tiles = "";
    for (var k = 0; k < 10; k++) {
      var bits = g.slice(k * 8, k * 8 + 8), n = parseInt(bits, 2), reg = k < 6 ? "name" : "ticker";
      var match = !isD && k < 6 && G.name[k] === D.name[k];
      tiles += '<div class="xt ' + reg + (match ? " match" : "") + '" data-k="' + k + '">' +
        '<div class="xb">' + bits.split("").map(function (b, j) { return '<i data-l="' + (k * 8 + j) + '" class="' + (b === "1" ? "on" : "") + '"></i>'; }).join("") + "</div>" +
        '<div class="xn"><b>' + n + "</b><span>mod 26 → " + (n % 26) + "</span></div>" +
        '<div class="xf">' + word[k] + "</div>" +
        '<div class="xs">shot ' + String(k).padStart(2, "0") + "</div></div>";
      if (k === 5) tiles += '<div class="xgap">$</div>';
    }

    function grid(rs, cls, ref) {
      return '<div class="xface ' + cls + '">' + rs.map(function (row, r) {
        return '<div class="xr' + (mirrored(row) ? " sym" : "") + '">' + row.split("").map(function (b, c) {
          var l = 80 + r * 8 + c, m = ref && ref[r][c] === b ? " same" : "";
          return '<i data-l="' + l + '" class="' + (b === "1" ? "ink" : "paper") + m + '"></i>';
        }).join("") + "</div>";
      }).join("") + '<span class="xmirror"></span></div>';
    }

    var cmp = isD ? '<p class="xnote">Dochly is the reference: every other creature\'s name and face are compared with this one.</p>' :
      '<div class="xcmp"><div class="xcap">Dochly · matching pixels bright</div>' + grid(rows0, "small", rows) +
      '<p class="xnote">' + same + " of 48 face pixels match Dochly's. " + inPlace + " of 6 name letters in the same place" +
      (inPlace >= 3 ? " (Namesake)." : ".") + "</p></div>";

    el.innerHTML =
      '<div class="xhead"><div><span class="t-label">origin-decoder-v1 · the original pixel lens</span>' +
      '<p class="xsub">Each of the first ten shots is 8 bits → a number → mod 26 → a letter (name, then ticker). The last six shots draw the 8×6 face, 1 = ink. Click any bit to inspect its locus.</p></div>' +
      '<button class="btn xreplay" type="button" aria-label="Replay decode">' + (root.document.documentElement.classList.contains("embed") ? "▶" : "▶ Replay decode") + '</button></div>' +
      '<div class="xboard">' + tiles + "</div>" +
      '<div class="xlow"><div class="xmain"><div class="xcap">Face · shots 10–15 · 1 = ink, 0 = paper</div>' + grid(rows, "big", null) + "</div>" +
      '<div class="xside"><p class="xnote">' + (sym ? sym + " of 6 rows read the same both ways" + (sym >= 2 ? " (Twin mirrors)." : ".") : "No row reads the same both ways.") + " The dashed line is the mirror.</p>" + cmp + "</div></div>";

    el.querySelectorAll("[data-l]").forEach(function (c) {
      c.onclick = function () { if (opts.onSelect) opts.onSelect(+c.dataset.l); };
    });
    el.querySelector(".xreplay").onclick = function () { render(el, G, Object.assign({}, opts, { animate: true })); };
    mark(el, opts.sel);

    if (!animate || (!opts.forceAnimate && A.reducedMotion())) { el.classList.add("done"); return; } /* embed passes forceAnimate: the decode replay is the content */
    // the decode, replayed: each shot's bits light, its number counts, its letter flips into place; then the face fills
    el.classList.remove("done"); el.classList.add("play");
    el.querySelectorAll(".xt").forEach(function (t, k) {
      var start = k * 320, bitsEl = t.querySelectorAll(".xb i"), f = t.querySelector(".xf"), target = word[k];
      bitsEl.forEach(function (b, j) { later(start + j * 45, function () { b.classList.add("lit"); }); });
      later(start + 380, function () {
        t.classList.add("num");
        var steps = 0, flip = setInterval(function () {
          steps++; f.textContent = steps < 7 ? AZ[(AZ.indexOf(target) + 26 - 7 + steps) % 26] : target;
          if (steps >= 7) { clearInterval(flip); t.classList.add("set"); }
        }, 55);
        timers.push(flip);
      });
    });
    var faceStart = 10 * 320 + 700;
    el.querySelectorAll(".xface.big i").forEach(function (p, n) { later(faceStart + n * 28, function () { p.classList.add("lit"); }); });
    later(faceStart + 48 * 28 + 300, function () { el.classList.add("done"); el.classList.remove("play"); });
  }
  function mark(el, sel) {
    el.querySelectorAll("[data-l]").forEach(function (c) { c.classList.toggle("sel", sel != null && +c.dataset.l === sel); });
  }

  var CSS = [
    ".expr{position:absolute;left:3%;right:3%;top:92px;bottom:66px;display:none;grid-template-rows:auto auto minmax(0,1fr);gap:12px;pointer-events:auto;min-height:0}",
    ".expr.on{display:grid}",
    "#app[data-mode=expression] .caption,#app[data-mode=expression] #b-spin,#app[data-mode=expression] #b-reset,#app[data-mode=expression] #b-cap,#app[data-mode=expression] .interact-hint{display:none!important}",
    ".xhead{display:flex;justify-content:space-between;align-items:flex-start;gap:14px}",
    ".xsub{margin:4px 0 0;font-size:11px;color:var(--ink-2);line-height:1.5;max-width:720px}",
    /* the ten shot tiles: always one row, scaled to the width */
    ".xboard{container-type:inline-size;display:grid;grid-template-columns:repeat(6,minmax(0,1fr)) 18px repeat(4,minmax(0,1fr));gap:clamp(3px,.7cqw,8px)}",
    ".xgap{align-self:center;justify-self:center;color:var(--red);font:clamp(14px,2.2cqw,26px) var(--pixel)}",
    ".xt{min-width:0;border:1px solid var(--line);padding:clamp(4px,.8cqw,9px) clamp(3px,.6cqw,8px);background:#08080d;text-align:center}",
    ".xt.name{--rc:#26e0c8}.xt.ticker{--rc:#ffb020}",
    ".xt.match{box-shadow:inset 0 0 0 1px var(--rc)}",
    ".xb{display:grid;grid-template-columns:repeat(8,1fr);gap:clamp(1px,.25cqw,3px);margin-bottom:clamp(3px,.6cqw,8px)}",
    ".xb i{display:block;aspect-ratio:1;background:#1c1c24;cursor:pointer}",
    ".xb i.on{background:var(--rc)}",
    ".xn{font-size:clamp(8px,1cqw,11px);color:var(--dim);line-height:1.3}.xn b{display:block;color:var(--ink);font-weight:500;font-size:clamp(10px,1.5cqw,17px)}.xn span{white-space:nowrap}",
    ".xf{font:clamp(18px,4.2cqw,54px)/1.1 var(--pixel);color:var(--rc);margin:2px 0}",
    ".xs{font-size:clamp(7px,.9cqw,10px);color:var(--faint,#55545a);letter-spacing:.06em;white-space:nowrap}",
    /* the face fills what height is left */
    ".xlow{container-type:size;min-height:0;display:flex;gap:clamp(14px,3cqw,40px);align-items:flex-start}",
    ".xlow>*{--cell:min(calc((100cqh - 22px) / 6.7), calc(55cqw / 8.8), 56px)}",
    ".xside{display:flex;flex-direction:column;gap:14px;min-width:0;max-width:360px}.xside .xnote{margin:0}.xcmp .xnote{margin-top:8px}",
    ".xcap{font-size:10px;color:var(--dim);letter-spacing:.1em;text-transform:uppercase;margin-bottom:6px}",
    ".xface{position:relative;display:inline-grid;gap:calc(var(--cell) * .1);padding:calc(var(--cell) * .25);background:#0b0b10;border:1px solid var(--line)}",
    ".xface .xr{display:grid;grid-template-columns:repeat(8,1fr);gap:calc(var(--cell) * .1)}",
    ".xface.big i{width:var(--cell);aspect-ratio:1;display:block;cursor:pointer}",
    ".xface.small i{width:max(9px,calc(var(--cell) * .42));aspect-ratio:1;display:block;cursor:pointer}",
    ".xface i.paper{background:#ecebe4}.xface i.ink{background:#111118;box-shadow:inset 0 0 0 1px #2a2a35}",
    ".xface.small i:not(.same){opacity:.22}",
    ".xface .xr.sym{box-shadow:0 0 0 1px #a77bff,0 0 12px #a77bff66}",
    ".xmirror{position:absolute;top:4px;bottom:4px;left:50%;border-left:1px dashed #a77bff;opacity:.75;pointer-events:none}",
    ".xnote{font-size:11px;color:var(--ink-2);line-height:1.6;margin:8px 0 0;max-width:340px}",
    ".expr [data-l].sel{outline:2px solid #ff3131;outline-offset:1px}",
    ".expr.play .xb i{opacity:.15}.expr.play .xb i.lit{opacity:1;transition:opacity .12s}",
    ".expr.play .xt .xn,.expr.play .xt .xf{visibility:hidden}.expr.play .xt.num .xn,.expr.play .xt.num .xf{visibility:visible}",
    ".expr.play .xt.set .xf{animation:xpop .25s ease-out}",
    ".expr.play .xface.big i{opacity:0;transform:translateY(-6px)}.expr.play .xface.big i.lit{opacity:1;transform:none;transition:opacity .18s,transform .18s}",
    ".expr.play .xface.big .xr.sym,.expr.play .xmirror{box-shadow:none;opacity:0}",
    ".expr.done .xmirror{transition:opacity .4s}",
    "@keyframes xpop{0%{transform:scale(1.25)}100%{transform:none}}"
  ].join("");
  if (root.document) { var st = root.document.createElement("style"); st.textContent = CSS; root.document.head.appendChild(st); }

  root.AWZFExpressionLens = { render: render, mark: mark, clear: clear };
})(window);
