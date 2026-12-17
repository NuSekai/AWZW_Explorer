/* AWZF Genome Explorer · 3D instrument.
   One set of 128 locus nodes (plus a 128-node comparison set) morphs between
   representations. Camera, colour and effects never touch the genome. */
(function () {
  "use strict";
  var T = window.THREE, A = window.AWZF;
  if (!A || !window.AWZFInspector) return; // static preview: keep the pre-rendered still and summary
  if (!T) { document.getElementById("cap-text").textContent = "three.js did not load. The grid view works without it."; return; }
  var releasePage = window.AWZFPageMotion ? window.AWZFPageMotion.hold("explorer", "Preparing instrument") : function(){};
  var D = A.data, RM = A.reducedMotion();

  /* ── state ── */
  var h = A.readHash(), Studies = window.AWZFStudies;
  /* X player-card embed (?embed=<mode>, explorer/x/<section>/ share pages) or any framed load:
     compact chrome, inspector as overlay card. Same detection runs in index.html <head>. */
  var EMBED_Q = new URLSearchParams(location.search).get("embed");
  var EMBED = EMBED_Q !== null || window.self !== window.top;
  if (EMBED) document.documentElement.classList.add("embed");
  var rememberedLevel; try { rememberedLevel = localStorage.getItem("awzf-depth"); } catch (e) {}
  var study = Studies && Studies.names[h.s] ? h.s : "original";
  if (EMBED) study = "original"; /* embed: Original morphology only, no study selector */
  function morphRule() { return study === "original" ? A.MORPH_RULE : Studies.version + "/" + study; }
  var state = {
    g: "g0", // production: Genesis genome only (picker removed)
    mode: h.m || "binary", // production: opens on the canonical bits (Morphology is mode 05)
    level: ["experience", "explore", "verify"].indexOf(h.v || rememberedLevel) >= 0 ? (h.v || rememberedLevel) : "experience",
    sel: h.l != null && h.l !== "" ? Math.max(0, Math.min(127, +h.l)) : null,
    act: h.a != null ? +h.a : 4,
    actT: 1,
    playing: false,
    spin: !RM,
    rhythmPlaying: !RM,
    rhythmTime: 0,
    tab: window.AWZFInspector.names[h.t] ? h.t : h.v === "verify" ? "evidence" : "overview",
    traitsOpen: h.p === "1",
  };
  var MODES = ["binary", "sequence", "pairs", "tetrads", "morph", "anatomy", "expression", "provenance"];
  if (EMBED && !h.m && MODES.indexOf(EMBED_Q) >= 0) state.mode = EMBED_Q; // player URL selects the section
  if (MODES.indexOf(state.mode) < 0) state.mode = "binary";
  function gen() { return A.genomes[state.g]; }
  function other() { return (state.g === "g0" ? A.genomes.g1 : A.genomes.g0) || gen(); }

  /* ── renderer ── */
  var canvas = document.getElementById("c"), view = document.getElementById("view");
  var renderer = null;
  try { renderer = new T.WebGLRenderer({ canvas: canvas, antialias: true, preserveDrawingBuffer: true, alpha: true }); } catch (e) { renderer = null; }
  var still = document.getElementById("still");
  if (renderer) { if (still) still.remove(); renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2)); renderer.setClearColor(0x050508, 1); }
  else { var warn = document.createElement("div"); warn.id = "webgl-warn"; warn.style.cssText = "position:absolute;left:12px;bottom:12px;z-index:30;max-width:72%;background:#050508e6;border:1px solid var(--line-2);color:var(--ink-2);font:10px var(--mono);line-height:1.5;padding:8px 10px"; warn.textContent = "WebGL is unavailable in this browser, so the 3D view cannot render here. Enable hardware acceleration or try another browser — section switching, loci and the inspector still work over the still frame."; view.appendChild(warn); }
  var scene = new T.Scene();
  scene.fog = new T.FogExp2(0x040405, 0.035);
  var camera = new T.PerspectiveCamera(34, 1, 0.1, 200);
  var orbit = { theta: 0.5, phi: 1.32, r: 15, tgt: new T.Vector3(), want: { theta: 0.5, phi: 1.32, r: 15, tgt: new T.Vector3() } };

  /* glow sprite texture */
  function glowTex() {
    var c = document.createElement("canvas"); c.width = c.height = 64;
    var x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, "rgba(255,255,255,1)"); g.addColorStop(0.18, "rgba(255,255,255,.55)");
    g.addColorStop(0.5, "rgba(255,255,255,.08)"); g.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = g; x.fillRect(0, 0, 64, 64);
    var t = new T.CanvasTexture(c); return t;
  }
  var GLOW = glowTex();

  /* ── node sets ── */
  function NodeSet(n) {
    this.n = n;
    this.cur = new Float32Array(n * 3); this.tgt = new Float32Array(n * 3);
    this.col = new Float32Array(n * 3); this.tcol = new Float32Array(n * 3);
    this.sc = new Float32Array(n); this.tsc = new Float32Array(n);
    this.glow = new Float32Array(n); this.tglow = new Float32Array(n);
    var geo = new T.BoxGeometry(1, 1, 1);
    this.mesh = new T.InstancedMesh(geo, new T.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.96 }), n);
    this.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage);
    this.mesh.instanceColor = new T.InstancedBufferAttribute(new Float32Array(n * 3), 3);
    // hairline cage per node (merged once; scaled via a second instanced mesh of edges is not possible, so draw cages as line segments)
    var pg = new T.BufferGeometry();
    pg.setAttribute("position", new T.BufferAttribute(new Float32Array(n * 3), 3));
    pg.setAttribute("color", new T.BufferAttribute(new Float32Array(n * 3), 3));
    this.points = new T.Points(pg, new T.PointsMaterial({ size: 0.9, map: GLOW, vertexColors: true, transparent: true, depthWrite: false, blending: T.AdditiveBlending, sizeAttenuation: true }));
    this.mesh.frustumCulled = false; this.points.frustumCulled = false;
    scene.add(this.mesh); scene.add(this.points);
    this.m4 = new T.Matrix4(); this.q = new T.Quaternion(); this.v = new T.Vector3(); this.s = new T.Vector3();
    this.rp = new Float32Array(n * 3); this.rs = new Float32Array(n); this.d = new Float32Array(n); this.hl = -1; this.hv = -1;
  }
  // ripple: node i starts moving at now + delay(i) seconds
  NodeSet.prototype.stagger = function (now, delay) { for (var i = 0; i < this.n; i++) this.d[i] = now + delay(i) * 1000; };
  NodeSet.prototype.set = function (i, p, c, s, g) {
    this.tgt[i * 3] = p[0]; this.tgt[i * 3 + 1] = p[1]; this.tgt[i * 3 + 2] = p[2];
    var col = new T.Color(c);
    this.tcol[i * 3] = col.r; this.tcol[i * 3 + 1] = col.g; this.tcol[i * 3 + 2] = col.b;
    this.tsc[i] = s; this.tglow[i] = g == null ? 0 : g;
  };
  NodeSet.prototype.snap = function () { this.cur.set(this.tgt); this.col.set(this.tcol); this.sc.set(this.tsc); this.glow.set(this.tglow); };
  NodeSet.prototype.step = function (k, override, now) {
    for (var i = 0; i < this.n; i++) {
      var kk = now != null && now < this.d[i] ? 0 : k;
      for (var c = i * 3; c < i * 3 + 3; c++) { this.cur[c] += (this.tgt[c] - this.cur[c]) * kk; this.col[c] += (this.tcol[c] - this.col[c]) * kk; }
      this.sc[i] += (this.tsc[i] - this.sc[i]) * kk; this.glow[i] += (this.tglow[i] - this.glow[i]) * kk;
    }
    var pp = this.points.geometry.attributes.position.array, pc = this.points.geometry.attributes.color.array;
    for (i = 0; i < this.n; i++) {
      var px = this.cur[i * 3], py = this.cur[i * 3 + 1], pz = this.cur[i * 3 + 2], s = this.sc[i];
      if (override) { var o = override(i); if (o) { px = o[0]; py = o[1]; pz = o[2]; if (o[3] != null) s = o[3]; } }
      var boost = i === this.hl ? 1.18 : i === this.hv ? 1.12 : 1;
      if (s > 0.01) s *= boost;
      this.rp[i * 3] = px; this.rp[i * 3 + 1] = py; this.rp[i * 3 + 2] = pz; this.rs[i] = s;
      this.v.set(px, py, pz); this.s.set(s, s, s);
      this.m4.compose(this.v, this.q, this.s); this.mesh.setMatrixAt(i, this.m4);
      this.mesh.instanceColor.setXYZ(i, this.col[i * 3], this.col[i * 3 + 1], this.col[i * 3 + 2]);
      pp[i * 3] = px; pp[i * 3 + 1] = py; pp[i * 3 + 2] = pz;
      var g = this.glow[i] * (s > 0.01 ? 1 : 0) * (boost > 1 ? 2.2 : 1);
      pc[i * 3] = this.col[i * 3] * g; pc[i * 3 + 1] = this.col[i * 3 + 1] * g; pc[i * 3 + 2] = this.col[i * 3 + 2] * g;
    }
    this.mesh.instanceMatrix.needsUpdate = true; this.mesh.instanceColor.needsUpdate = true;
    this.points.geometry.attributes.position.needsUpdate = true; this.points.geometry.attributes.color.needsUpdate = true;
  };
  NodeSet.prototype.rpos = function (i) { return new T.Vector3(this.rp[i * 3], this.rp[i * 3 + 1], this.rp[i * 3 + 2]); };
  NodeSet.prototype.pos = function (i) { return new T.Vector3(this.cur[i * 3], this.cur[i * 3 + 1], this.cur[i * 3 + 2]); };

  var booted = false, main = new NodeSet(128), ghost = new NodeSet(128), hubs = new NodeSet(16);
  if (EMBED) { ghost.mesh.visible = false; ghost.points.visible = false; } /* embed: G0 only (production), no comparison set to fit around */

  /* ── selection / hover highlights: wire cages drawn over everything ── */
  var CAGE = new T.EdgesGeometry(new T.BoxGeometry(1, 1, 1));
  function cage(color, op) {
    var m = new T.LineSegments(CAGE, new T.LineBasicMaterial({ color: color, transparent: true, opacity: op, depthTest: false, depthWrite: false }));
    m.renderOrder = 10; m.visible = false; m.frustumCulled = false; scene.add(m); return m;
  }
  var selCage = cage(0x5cffc8, 1), pingCage = cage(0x5cffc8, 1), hovCage = cage(0xecebe4, 0.55), sibCage = cage(0x5cffc8, 0.22);
  var ping = { t: 9 }, hoverPend = null;
  var hvEl = document.getElementById("hv");

  /* ── inheritance flow: arrowheads + particles travelling parent → descendant ── */
  var FLOWMAX = 128, UP = new T.Vector3(0, 1, 0);
  var cones = new T.InstancedMesh(new T.ConeGeometry(0.085, 0.26, 12), new T.MeshBasicMaterial({ color: 0x5cffc8, transparent: true, opacity: 0.95 }), FLOWMAX);
  cones.count = 0; cones.frustumCulled = false; scene.add(cones);
  var fGeo = new T.BufferGeometry(); fGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(FLOWMAX * 9), 3)); fGeo.setDrawRange(0, 0);
  fGeo.setAttribute("color", new T.BufferAttribute(new Float32Array(FLOWMAX * 9), 3));
  var fPts = new T.Points(fGeo, new T.PointsMaterial({ size: 0.5, map: GLOW, vertexColors: true, color: 0x5cffc8, transparent: true, depthWrite: false, blending: T.AdditiveBlending }));
  fPts.frustumCulled = false; scene.add(fPts);
  var flows = []; // {locus:i, from:[set,i], to:[set,i]}
  var rhythm = window.AWZFInheritanceMotion;

  /* ── edges (rebuilt per mode, positions follow nodes) ── */
  var MAXE = 700;
  var eGeo = new T.BufferGeometry();
  eGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(MAXE * 6), 3));
  eGeo.setAttribute("color", new T.BufferAttribute(new Float32Array(MAXE * 6), 3));
  var edgeLines = new T.LineSegments(eGeo, new T.LineBasicMaterial({ vertexColors: true, transparent: true, opacity: 0.9, blending: T.AdditiveBlending, depthWrite: false }));
  edgeLines.frustumCulled = false;
  scene.add(edgeLines);
  var edges = []; // {a:[set,i], b:[set,i], c:hex, w:intensity, shot}

  /* Study decoration: 12 cage edges per locus, one batched draw call.
     Each cell follows a canonical address during representation changes. */
  var cellGeo = new T.BufferGeometry(), cellPositions = new Float32Array(128 * 12 * 6), cellColors = new Float32Array(128 * 12 * 6);
  cellGeo.setAttribute("position", new T.BufferAttribute(cellPositions, 3));
  cellGeo.setAttribute("color", new T.BufferAttribute(cellColors, 3));
  var cells = new T.LineSegments(cellGeo, new T.LineBasicMaterial({vertexColors:true, transparent:true, opacity:.65, depthWrite:false, blending:T.AdditiveBlending}));
  cells.frustumCulled = false; scene.add(cells);
  var cubeEdges = [[0,1],[0,2],[0,4],[1,3],[1,5],[2,3],[2,6],[3,7],[4,5],[4,6],[5,7],[6,7]];
  function updateStudyCells() {
    cells.visible = state.mode === "morph" && study !== "original";
    if (!cells.visible) return;
    var k = 0;
    for (var i = 0; i < 128; i++) {
      var size = study === "sculpture" ? .14 : study === "organism" ? .075 + (i % 8) * .004 : .09;
      cubeEdges.forEach(function(e) { e.forEach(function(v) {
        for (var c = 0; c < 3; c++) {
          cellPositions[k] = main.cur[i * 3 + c] + ((v >> c) & 1 ? size : -size);
          cellColors[k++] = main.col[i * 3 + c] * (gen().g[i] === "1" ? 1 : .38);
        }
      }); });
    }
    cellGeo.attributes.position.needsUpdate = true; cellGeo.attributes.color.needsUpdate = true;
  }

  /* ── extras: Bloch spheres, chip, wall frame ── */
  var bloch = new T.Group(), chip = new T.Group(), guides = new T.Group();
  scene.add(bloch); scene.add(chip); scene.add(guides);
  var spheres = [];
  (function buildBloch() {
    for (var q = 0; q < 8; q++) {
      var g = new T.Group();
      var ringMat = new T.LineBasicMaterial({ color: 0x4b63ff, transparent: true, opacity: 0.55 });
      var faintMat = new T.LineBasicMaterial({ color: 0x4b63ff, transparent: true, opacity: 0.18 });
      [[0, 0, 0], [Math.PI / 2, 0, 0], [0, Math.PI / 2, 0]].forEach(function (rot, k) {
        var pts = []; for (var a = 0; a <= 64; a++) pts.push(new T.Vector3(Math.cos(a / 64 * Math.PI * 2), Math.sin(a / 64 * Math.PI * 2), 0));
        var l = new T.Line(new T.BufferGeometry().setFromPoints(pts), k === 1 ? ringMat : faintMat);
        l.rotation.set(rot[0], rot[1], rot[2]); g.add(l);
      });
      var axis = new T.Line(new T.BufferGeometry().setFromPoints([new T.Vector3(0, 1.25, 0), new T.Vector3(0, -1.25, 0)]), faintMat);
      g.add(axis);
      var arrowGeo = new T.BufferGeometry().setFromPoints([new T.Vector3(), new T.Vector3(0, 1, 0)]);
      var arrow = new T.Line(arrowGeo, new T.LineBasicMaterial({ color: 0x5cffc8 }));
      var tip = new T.Mesh(new T.SphereGeometry(0.07, 10, 8), new T.MeshBasicMaterial({ color: 0x5cffc8 }));
      var pole0 = new T.Mesh(new T.OctahedronGeometry(0.06), new T.MeshBasicMaterial({ color: 0xecebe4 }));
      var pole1 = pole0.clone(); pole0.position.y = 1; pole1.position.y = -1;
      g.add(arrow); g.add(tip); g.add(pole0); g.add(pole1);
      g.userData = { arrow: arrow, tip: tip, cur: new T.Vector3(0, 1, 0) };
      bloch.add(g); spheres.push(g);
    }
  })();
  (function buildChip() {
    if (!D.chip) return; // production data ships no Exp001 calibration block (Qubit Space deferred)
    var C = D.chip, pos = {};
    C.qubits.forEach(function (q) {
      var p = new T.Vector3((q.x - 2) * 1.5, (2 - q.y) * 1.5, 0); pos[q.id] = p;
      var f = q.readout_fidelity, c = new T.Color().setHSL(0.45 - (0.99 - f) * 8, 0.9, 0.6);
      var m = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshBasicMaterial({ color: c }));
      m.position.copy(p); m.userData.q = q; chip.add(m);
      var ring = new T.Mesh(new T.RingGeometry(0.28, 0.3, 32), new T.MeshBasicMaterial({ color: 0x4b63ff, transparent: true, opacity: 0.6, side: T.DoubleSide }));
      ring.position.copy(p); chip.add(ring);
    });
    C.links.forEach(function (l) {
      var t = Math.max(0, Math.min(1, (l.cz_fidelity - 0.985) / 0.015));
      var line = new T.Line(new T.BufferGeometry().setFromPoints([pos[l.a], pos[l.b]]), new T.LineBasicMaterial({ color: new T.Color().setHSL(0.02 + t * 0.45, 0.85, 0.35 + t * 0.25), transparent: true, opacity: 0.9 }));
      chip.add(line);
    });
    chip.userData.pos = pos;
  })();

  /* ── layout helpers ── */
  var SP = 0.42;
  function wall(col, row, z) { return [(col - 7.5) * SP, (3.5 - row) * SP, z || 0]; }
  function hex(css) { return new T.Color(css).getHex(); }
  var INK = 0xecebe4, DIMC = 0x2a2a35, RED = 0xff3131, PHOS = 0x5cffc8;
  function sphereRowPos(q) { return [(q % 4 - 1.5) * 2.65, q < 4 ? 1.6 : -1.6, 0]; }
  function sphereColPos(q) { return [-5.6, (3.5 - (7 - q)) * SP, 0]; } // qubit q sits on wall row 7-q

  /* ── per-mode layouts ── */
  var labelSpecs = [];
  function L(p, text, cls, color) { labelSpecs.push({ p: new T.Vector3(p[0], p[1], p[2]), text: text, cls: cls || "", color: color }); }

  function layout() {
    var G = gen(), m = state.mode, bs = A.bases(G);
    document.getElementById("app").dataset.mode=m;
    edges = []; labelSpecs = []; flows = [];
    scene.fog.density = m === "morph" ? 0.012 : 0.035;
    document.getElementById("study-panel").hidden = m !== "morph";
    document.getElementById("study-select").value = study;
    document.getElementById("morph-version").textContent = morphRule();
    bloch.visible = false; chip.visible = false;
    for (var i = 0; i < 128; i++) ghost.set(i, [0, 0, 0], DIMC, 0, 0);
    for (i = 0; i < 16; i++) hubs.set(i, [0, 0, 0], DIMC, 0, 0);

    if (m === "morph") {
      var M = study === "original" ? A.morphology(G) : Studies.build(G, study);
      M.nodes.forEach(function (n) {
        var c = n.bit ? A.BASE_HEX[n.base] : 0x30303c;
        main.set(n.i, n.p, c, n.bit ? 0.13 : 0.05, n.bit ? 0.9 : 0.1);
      });
      M.centers.forEach(function (c, t) { hubs.set(t, c, A.REGION_HEX[A.region(t * 8)], 0.06, 0.7); });
      var EW = study === "original" ? { signal: 0.95, ring: 0.5, spoke: 0.62, hair: 0.09 } : { signal: 0.95, ring: 0.85, spoke: 0.62, hair: 0.09 };
      M.edges.forEach(function (e) {
        var na = M.nodes[e[0]], k = e[2];
        var c = k === "signal" ? A.BASE_HEX[na.base] : k === "spoke" ? A.BASE_HEX[na.base] : k === "ring" ? 0xecebe4 : 0x4b63ff;
        var b = e[1] < 0 ? [hubs, -1 - e[1]] : [main, e[1]];
        edges.push({ a: [main, e[0]], b: b, c: c, w: EW[k], shot: na.shot, pulse: k !== "hair" });
      });
      for (var t = 0; t < 15; t++) edges.push({ a: [hubs, t], b: [hubs, t + 1], c: 0xecebe4, w: 0.5, shot: t, pulse: true });
      L([M.centers[15][0] + 1.4, M.centers[15][1], M.centers[15][2]], (study === "original" || study === "organism" ? "body · head" : "tetrad 15 · body"), "left", A.REGION_CSS.body);
      L([M.centers[0][0] - 1.0, M.centers[0][1], M.centers[0][2]], (study === "original" || study === "organism" ? "name · tail" : "tetrad 00 · name"), "right", A.REGION_CSS.name);
      setCam(0.35, 1.35, 15.5, [0, 0, 0]);
    }
    else if (m === "binary" || m === "sequence") {
      // Binary replays where the columns come from: the shots as received (provider counts table, or a simulation's
      // draw order), then the decoder's sort. Shot order itself is never recorded by the provider.
      var src = m === "binary" ? binSource(G) : null, col0 = null;
      if (src && binPhase === "received") col0 = src.colOf;
      for (i = 0; i < 128; i++) {
        var lc = A.locus(G, i), on = lc.bit === "1";
        if (m === "binary") main.set(i, wall(col0 ? col0[lc.shot] : lc.shot, lc.pos), on ? INK : DIMC, on ? 0.34 : 0.12, on ? 0.35 : 0);
        else {
          var bz = { A: 0, W: 0.25, Z: 0.5, F: 0.75 }[lc.base];
          main.set(i, wall(lc.shot, lc.pos, bz), A.BASE_HEX[lc.base], on ? 0.36 : 0.22, on ? 0.4 : 0.12);
        }
      }
      if (m === "sequence") {
        for (i = 0; i < 128; i += 2) edges.push({ a: [main, i], b: [main, i + 1], c: A.BASE_HEX[bs[i / 2]], w: 0.7 });
        // repeated words, read in order (down each shot, then the next shot): links join the bases of each occurrence
        var W = seqWords(bs);
        W.marks.forEach(function (mk) {
          for (var q = mk.at; q < mk.at + mk.word.length - 1; q++) edges.push({ a: [main, q * 2 + 1], b: [main, q * 2 + 2], c: mk.c, w: 0.95, shot: q >> 2, pulse: true });
        });
        if (!EMBED) L(wall(7.5, 9.5), W.legend, "", "#6e6d68"); /* embed: wide legend line clips at post size; caption explains green/amber */
        seqTape = { p: new T.Vector3().fromArray(wall(7.5, -2)), text: "", cls: "seat", color: "#ecebe4" };
        labelSpecs.push(seqTape);
      }
      if (m === "binary" && col0) {
        for (var s = 0; s < 16; s++) { var tag = src.tagOf[s]; if (tag) L(wall(col0[s] + (tag.span - 1) / 2, -1.1), tag.text, "", "#ffb020"); }
        L(wall(7.5, -2), src.label, "", "#ffb020");
        L(wall(7.5, 8.6), "as received · the decoder sorts these next", "", "#6e6d68");
      } else {
        if (!EMBED) for (var s = 0; s < 16; s++) L(wall(s, -1.1), String(s).padStart(2, "0"), "", "#6e6d68"); /* embed: number row projects into the ident band at post size */
        if (m === "binary" && !EMBED) L(wall(7.5, -2), src ? "sorted ascending: the published order" : "sorted ascending: the published order (no unsorted result kept)", "", "#6e6d68"); /* embed: wide title label clips at both edges; caption carries it */
        if (!EMBED) L(wall(7.5, 8.6), "shots across → · qubits down ↓", "", "#6e6d68"); /* embed: axis caption omitted, section caption carries orientation */
      }
      if (!EMBED) for (var r = 0; r < 8; r++) L(wall(-1.3, r), "q" + (7 - r), "", "#6e6d68"); /* embed: row/column markers omitted — they crowd the blocks at post size */
      if (m === "binary" && !EMBED) {
        // how often each qubit read 1 (row) and how many 1s each shot has (column)
        for (r = 0; r < 8; r++) { var ones = 0; for (s = 0; s < 16; s++) ones += G.g[s * 8 + r] === "1" ? 1 : 0; L(wall(16.4, r), ones + "/16", "left", ones >= 12 ? "#ecebe4" : "#6e6d68"); }
        for (s = 0; s < 16; s++) { var cs = 0; for (r = 0; r < 8; r++) cs += G.g[s * 8 + r] === "1" ? 1 : 0; L(wall(col0 ? col0[s] : s, 7.9), String(cs), "", "#6e6d68"); }
        L(wall(16.4, -1.1), "ones", "left", "#6e6d68");
      }
      setCam(0.25, 1.45, 11.5, [0, 0, 0.3]);
    }
    else if (m === "pairs") {
      window.AWZFBasePairs.layout(G).forEach(function(pair){
        pair.loci.forEach(function(i,j){
          var on=G.g[i] === "1";
          main.set(i,pair.positions[j],A.BASE_HEX[pair.base],on?.19:.12,on?.45:.2);
        });
        edges.push({a:[main,pair.loci[0]],b:[main,pair.loci[1]],c:A.BASE_HEX[pair.base],w:.9,shot:pair.shot});
        L([pair.center[0],pair.center[1]+.28,0],pair.base,"",A.BASE_CSS[pair.base]);
      });
      setCam(.08,1.48,14,[0,0,0]);
    }
    else if (m === "tetrads") {
      // Sixteen tetrads ringed by shot: each tetrad's 4 bases are its sign, identical signs are joined
      // across the ring.
      var tetrads = A.tetrads(G), R = 3.6, TIE = 0x9a98a8;
      var elCss = function (t) { return t.length > 1 ? "#a8a6b8" : A.BASE_CSS[t[0]]; };
      for (i = 0; i < 128; i++) {
        lc = A.locus(G, i); on = lc.bit === "1";
        var ang = lc.shot / 16 * Math.PI * 2, rr = R + (on ? 0.0 : -0.25);
        main.set(i, [Math.sin(ang) * rr, (3.5 - lc.pos) * 0.46, Math.cos(ang) * rr], on ? A.BASE_HEX[lc.base] : 0x26262e, on ? 0.3 : 0.15, on ? 0.45 : 0);
        if (lc.pos % 2 === 0) edges.push({ a: [main, i], b: [main, i + 1], c: A.BASE_HEX[lc.base], w: 0.55 });   // one base = two loci
        else if (lc.pos < 7) edges.push({ a: [main, i], b: [main, i + 1], c: 0x3a3a46, w: 0.15 });
      }
      var bySign = {};
      for (s = 0; s < 16; s++) {
        var a2 = s / 16 * Math.PI * 2, h = tetrads[s], sign = h.sign.join(""), ruled = h.el.length > 1 ? TIE : A.BASE_HEX[h.el[0]];
        hubs.set(s, [Math.sin(a2) * R, 2.15, Math.cos(a2) * R], ruled, 0.16, 0.9);
        edges.push({ a: [hubs, s], b: [main, s * 8], c: ruled, w: 0.4 });
        (bySign[sign] = bySign[sign] || []).push(s);
      }
      Object.keys(bySign).forEach(function (sg) {
        var hs = bySign[sg]; if (hs.length < 2) return;
        for (var k = 1; k < hs.length; k++) edges.push({ a: [hubs, hs[k - 1]], b: [hubs, hs[k]], c: PHOS, w: 0.9, shot: hs[k], pulse: true });
      });
      for (s = 0; s < 16; s++) {
        var a3 = s / 16 * Math.PI * 2, h3 = tetrads[s], sg3 = h3.sign.join(""), rep = bySign[sg3].length;
        if (!EMBED) L([Math.sin(a3) * 4.75, 2.75, Math.cos(a3) * 4.75], String(s).padStart(2, "0"), "house fade", elCss(h3.el)); /* embed: ring-top numbers crowd the ident band at post size; locus line names shot/tetrad on tap */
        if (!EMBED) L([Math.sin(a3) * 4.75, 2.45, Math.cos(a3) * 4.75], sg3 + (rep > 1 ? " ×" + rep : ""), "big fade", rep > 1 ? "#5cffc8" : "#ecebe4"); /* embed: sign labels mash at post size; locus line names the tetrad on tap */
      }
      setCam(0.2, 1.15, 15, [0, 0, 0]);
    }
    else if (m === "anatomy") {
      // Start as the 16×8 wall, then pull apart into the three decoded regions.
      var zOf = { name: 2.2, ticker: 0, body: -2.2 }, xOf = { name: -1.3, ticker: 0, body: 1.3 }, whole = anatPhase === "whole";
      for (i = 0; i < 128; i++) {
        lc = A.locus(G, i); on = lc.bit === "1";
        var colIn = lc.region === "name" ? lc.shot : lc.region === "ticker" ? lc.shot - 6 : lc.shot - 10;
        var wcount = lc.region === "ticker" ? 4 : 6;
        var pA = whole ? wall(lc.shot, lc.pos) : [(colIn - (wcount - 1) / 2) * SP + xOf[lc.region], (3.5 - lc.pos) * SP, zOf[lc.region]];
        main.set(i, pA, on ? A.REGION_HEX[lc.region] : 0x24242c, on ? 0.33 : 0.13, on ? 0.4 : 0);
      }
      if (whole) L(wall(7.5, -1.4), "one genome · 128 loci · the decoder splits it next", "", "#6e6d68");
      else if (!EMBED) { /* embed: region headers live in the compact overlay below, canvas labels would hit the ident band */
        L([-1.3, 2.1, 2.2], "name → " + G.name, "big", A.REGION_CSS.name);
        L([0, 2.1, 0], "ticker → $" + G.ticker, "big", A.REGION_CSS.ticker);
        L([1.3, 2.1, -2.2], "body → face", "big", A.REGION_CSS.body);
      }
      setCam(0.95, 1.35, 14, [0, -1.1, 0]);
    }
    else if (m === "expression") {
      // the 3D points rest out of sight; the decode is drawn crisp in HTML (expression-lens.js)
      for (i = 0; i < 128; i++) main.set(i, [0, 0, 0], DIMC, 0, 0);
      setCam(0, 1.5708, 10.5, [0, 0.4, 0]);
    }
    else if (m === "process") { layoutProcess(); }
    else if (m === "inherit") {
      var O = other(), cmp = A.compare(G, O);
      for (i = 0; i < 128; i++) {
        lc = A.locus(G, i); on = lc.bit === "1";
        var same = cmp.cells[i];
        main.set(i, wall(lc.shot, lc.pos, 2.4), on ? (same ? INK : RED) : (same ? 0x34343e : 0x5a1a1a), on ? 0.19 : 0.08, on ? 0.35 : 0.05);
        var on2 = O.g[i] === "1";
        ghost.set(i, wall(lc.shot, lc.pos, -2.4), on2 ? (same ? 0xb9b8b0 : 0xff3d78) : (same ? 0x2a2a35 : 0x4a1630), on2 ? 0.19 : 0.08, on2 ? 0.3 : 0.05);
        if (same && on) {
          edges.push({ a: [main, i], b: [ghost, i], c: PHOS, w: 0.2, flowLocus:i });
          flows.push(G.id === "g0" ? { locus:i, from: [main, i], to: [ghost, i] } : { locus:i, from: [ghost, i], to: [main, i] });
        }
      }
      var gIsParent = G.id === "g0";
      L(wall(7.5, -1.4, 2.4), G.name + " / " + G.ticker + (gIsParent ? " · parent" : " · descendant"), "", "#ecebe4");
      L(wall(7.5, 8.6, -2.4), O.name + " / " + O.ticker + (gIsParent ? " · descendant" : " · parent"), "", "#ff9ccb");
      L(wall(-1.6, 3.5, 0), "matching loci →", "", "#5cffc8");
      setCam(0.95, 1.18, 12.5, [0, 0, 0]);
    }
    else if (m === "provenance") {
      for (i = 0; i < 128; i++) {
        lc = A.locus(G, i); on = lc.bit === "1";
        main.set(i, [(lc.shot - 7.5) * 0.2, (3.5 - lc.pos) * 0.2 - 1.1, 0], on ? INK : DIMC, on ? 0.13 : 0.05, on ? 0.25 : 0);
      }
      setCam(0, 1.5708, 16, [0, 0, 0]);
    }

    if (!RM && booted) {
      var now0 = performance.now();
      main.stagger(now0, function (i) { return ((i >> 3) + (i & 7) * 0.35) / 19 * 0.45; });
      ghost.stagger(now0, function (i) { return 0.12 + ((i >> 3) + (i & 7) * 0.35) / 19 * 0.45; });
    }
    fitCam();
    buildEdges();
    renderChain();
    renderExpr();
    renderAnat();
    updateCaption();
    if (RM) { main.snap(); ghost.snap(); hubs.snap(); }
  }

  /* ── process acts ── */
  var order = null, colOf = null;
  function layoutProcess() {
    var G = gen();
    order = A.illustrativeOrder(G); colOf = [];
    order.forEach(function (sorted, c) { colOf[sorted] = c; });
    var act = state.act;
    chip.visible = act === 0;
    bloch.visible = act === 1 || act === 2;
    for (var q = 0; q < 8; q++) {
      var p = act === 1 ? sphereRowPos(q) : sphereColPos(q), sc = act === 1 ? 0.7 : 0.19;
      spheres[q].position.set(p[0], p[1], p[2]); spheres[q].scale.setScalar(sc);
    }
    for (var i = 0; i < 128; i++) {
      var lc = A.locus(G, i), on = lc.bit === "1";
      var col = act >= 3 ? lc.shot : colOf[lc.shot];
      if (act <= 1) main.set(i, wall(col, lc.pos), DIMC, 0, 0);
      else if (act === 2) main.set(i, wall(col, lc.pos), on ? INK : 0x3a3a44, on ? 0.3 : 0.13, on ? 0.35 : 0);
      else if (act === 3) main.set(i, wall(col, lc.pos), on ? INK : 0x3a3a44, on ? 0.3 : 0.13, on ? 0.35 : 0);
      else main.set(i, wall(lc.shot, lc.pos), on ? A.REGION_HEX[lc.region] : 0x26262e, on ? 0.32 : 0.13, on ? 0.45 : 0);
    }
    if (act === 0) {
      setCam(0, 1.5708, 13, [0, 0, 0]);
      D.chip.qubits.forEach(function(q){var p=chip.userData.pos[q.id];L([p.x+.4,p.y+.32,p.z],q.label,"", "#b9b8b0");});
      L([0, 4.3, 0], D.chip.device + " · 20 qubits · 30 couplers · calibration " + D.chip.captured_at.slice(0, 10), "", "#b9b8b0");
      L([0, -4.2, 0], G.id === "g0" ? "snapshot taken for Experiment 001 · Dochly's own 2026-10-09 calibration was not recorded" : "qubit placement for this job: not reported by the provider", "", "#ffb020");
    } else if (act === 1) {
      setCam(0.12, 1.45, 15, [0, 0, 0]);
      for (q = 0; q < 8; q++) {
        var pr = A.prepared(G, q), sp = sphereRowPos(q);
        L([sp[0], sp[1] + 1.0, 0], "q" + q, "big", "#ecebe4");
        L([sp[0], sp[1] - 1.0, 0], G.circuit.kind === "H" ? "H" : "K " + G.circuit.K[q], "", "#5cffc8");
        L([sp[0], sp[1] - 1.25, 0], "P(1) " + pr.p1.toFixed(2), "", "#6e6d68");
      }
      L([0, 3.4, 0], "8 prepared states · computed from circuit", "", "#ffb020");
      // The same eight computed states are also inspectable as a circuit grid.

    } else {
      setCam(0.1, 1.5, 12, [-0.6, 0, 0]);
      for (var s = 0; s < 16; s++) {
        var cc = act >= 3 ? s : colOf[s];
        if (act === 4) L(wall(s, -1.2), s < 10 ? (s < 6 ? G.name : G.ticker)[s < 6 ? s : s - 6] : "▦", "big", A.REGION_CSS[A.region(s * 8)]);
      }
      if (act === 2) L(wall(7.5, 8.7), "illustrative order · the provider returns counts, so the real order is unknown", "", "#ffb020");
      if (act === 3) L(wall(7.5, 8.7), "sorted smallest first (origin-decoder-v1) · this is why left columns start with 0", "", "#5cffc8");
      if (act === 4) {
        L(wall(2.5, 8.7), "name", "", A.REGION_CSS.name); L(wall(7.5, 8.7), "ticker", "", A.REGION_CSS.ticker); L(wall(12.5, 8.7), "body · face", "", A.REGION_CSS.body);
      }
    }
  }
  function processOverride(i) {
    if (state.mode !== "process") return null;
    var G = gen(), lc = A.locus(G, i), t = state.actT;
    if (state.act === 2) {
      var c = colOf[lc.shot], f = Math.max(0, Math.min(1, t * 17 - c));
      var from = sphereColPos(lc.qubit), to = wall(c, lc.pos);
      if (f <= 0) return [from[0], from[1], from[2], 0];
      var e = 1 - Math.pow(1 - f, 3);
      return [from[0] + (to[0] - from[0]) * e, from[1] + (to[1] - from[1]) * e + Math.sin(e * Math.PI) * 0.35, from[2] + (to[2] - from[2]) * e, null];
    }
    if (state.act === 3) {
      var c0 = colOf[lc.shot], c1 = lc.shot, k = t * t * (3 - 2 * t);
      var p0 = wall(c0, lc.pos), p1 = wall(c1, lc.pos);
      return [p0[0] + (p1[0] - p0[0]) * k, p0[1], Math.sin(k * Math.PI) * (c1 - c0) * 0.05, null];
    }
    return null;
  }
  function updateBloch(dt) {
    if (!bloch.visible) return;
    var G = gen();
    for (var q = 0; q < 8; q++) {
      var pr = A.prepared(G, q), th = pr.theta * (state.act === 1 ? state.actT : 1);
      var want = new T.Vector3(Math.sin(th), Math.cos(th), 0);
      var u = spheres[q].userData; u.cur.lerp(want, RM ? 1 : Math.min(1, dt * 6));
      var arr = u.arrow.geometry.attributes.position; arr.setXYZ(1, u.cur.x, u.cur.y, u.cur.z); arr.needsUpdate = true;
      u.tip.position.copy(u.cur);
    }
  }

  /* ── edges ── */
  function buildEdges() { eGeo.setDrawRange(0, Math.min(edges.length, MAXE) * 2); }
  var tmpC = new T.Color();
  function updateEdges(time) {
    var pa = eGeo.attributes.position.array, ca = eGeo.attributes.color.array, n = Math.min(edges.length, MAXE);
    var pulseAt = RM || !state.spin ? -10 : (time * 0.0035) % 20 - 2;
    for (var k = 0; k < n; k++) {
      var e = edges[k], a = e.a[0].pos(e.a[1]), b = e.b[0].pos(e.b[1]);
      var vis = e.a[0].sc[e.a[1]] > 0.02 && e.b[0].sc[e.b[1]] > 0.02 ? 1 : 0;
      pa[k * 6] = a.x; pa[k * 6 + 1] = a.y; pa[k * 6 + 2] = a.z; pa[k * 6 + 3] = b.x; pa[k * 6 + 4] = b.y; pa[k * 6 + 5] = b.z;
      var w = e.w;
      if(e.flowLocus != null) {
        var beat=rhythm.sample(e.flowLocus,state.rhythmTime,RM);
        w=RM ? .2 : .012 + beat.intensity*.5;
      }
      if (e.pulse && !RM && state.spin) { var d = Math.abs(e.shot - pulseAt); w = e.w * ((state.mode === "morph" ? 0.8 : 0.45) + Math.max(0, 1.6 - d) * 1.4); }
      if (state.sel != null && (e.a[1] === state.sel || e.b[1] === state.sel)) w = 1.2;
      tmpC.setHex(e.c).multiplyScalar(w * vis);
      ca[k * 6] = ca[k * 6 + 3] = tmpC.r; ca[k * 6 + 1] = ca[k * 6 + 4] = tmpC.g; ca[k * 6 + 2] = ca[k * 6 + 5] = tmpC.b;
    }
    eGeo.attributes.position.needsUpdate = true; eGeo.attributes.color.needsUpdate = true;
  }

  /* ── camera ── */
  function setCam(theta, phi, r, tgt) {
    orbit.want.theta = theta; orbit.want.phi = phi; orbit.want.r = r; orbit.want.tgt.set(tgt[0], tgt[1], tgt[2]);
    if (RM) { orbit.theta = theta; orbit.phi = phi; orbit.r = r; orbit.tgt.copy(orbit.want.tgt); }
  }
  // frame whatever the layout produced, for any aspect ratio
  function fitCam() {
    if (state.mode === "provenance") return;
    var box = new T.Box3(), v = new T.Vector3(), any = false;
    (EMBED ? [main, hubs] : [main, ghost, hubs]).forEach(function (set) { /* embed fits the specimen only */
      for (var i = 0; i < set.n; i++) if (set.tsc[i] > 0.02) { v.set(set.tgt[i * 3], set.tgt[i * 3 + 1], set.tgt[i * 3 + 2]); box.expandByPoint(v); any = true; }
    });
    if (state.mode === "process" && state.act === 0) { box.setFromObject(chip); any = true; }
    if (state.mode === "process" && state.act === 1) { box.set(new T.Vector3(-5.4, -3.1, -0.8), new T.Vector3(5.4, 3.5, 0.8)); any = true; }
    if (state.mode === "process" && state.act >= 2) box.expandByPoint(new T.Vector3(-6, 0, 0));
    if (state.mode === "anatomy" && anatPhase === "apart" && any) box.expandByPoint(new T.Vector3(0, box.min.y - 3.2, 0));   // leave room for the region labels
    if (!any) return;
    var sph = box.getBoundingSphere(new T.Sphere()), asp = Math.max(0.5, canvas.clientWidth / Math.max(1, canvas.clientHeight));
    var fov = camera.fov * Math.PI / 180, hfov = 2 * Math.atan(Math.tan(fov / 2) * asp);
    var r = sph.radius / Math.sin(Math.min(fov, hfov) / 2) * (state.level === "experience" ? 1.0 : 1.12) * (EMBED ? ({ binary: 0.72, sequence: 0.72, pairs: 0.85, tetrads: 0.8, morph: 0.75, anatomy: 0.8 }[state.mode] || 0.85) : 1); /* embed: tighter per-mode fit so the subject fills the square */
    orbit.want.r = Math.max(4, r); orbit.want.tgt.copy(sph.center);
    if (RM) { orbit.r = orbit.want.r; orbit.tgt.copy(orbit.want.tgt); }
  }
  function camStep(dt) {
    var k = RM ? 1 : Math.min(1, dt * 3.2);
    if (state.spin && !drag && (state.mode === "morph" || state.mode === "tetrads" || (EMBED && state.mode !== "expression" && state.mode !== "provenance") || (state.level === "experience" && state.mode !== "process" && state.mode !== "provenance" && state.mode !== "pairs"))) orbit.want.theta += dt * 0.12; /* embed: gentle auto-orbit = motion in every 3D section */
    orbit.theta += (orbit.want.theta - orbit.theta) * k; orbit.phi += (orbit.want.phi - orbit.phi) * k; orbit.r += (orbit.want.r - orbit.r) * k;
    orbit.tgt.lerp(orbit.want.tgt, k);
    var s = Math.sin(orbit.phi);
    camera.position.set(orbit.tgt.x + orbit.r * s * Math.sin(orbit.theta), orbit.tgt.y + orbit.r * Math.cos(orbit.phi), orbit.tgt.z + orbit.r * s * Math.cos(orbit.theta));
    camera.lookAt(orbit.tgt);
  }

  /* ── labels overlay ── */
  var labelsEl = document.getElementById("labels"), labelEls = [];
  function syncLabels() {
    while (labelEls.length < labelSpecs.length) { var d = document.createElement("div"); d.className = "lbl"; labelsEl.appendChild(d); labelEls.push(d); }
    var w = canvas.clientWidth, hh = canvas.clientHeight, v = new T.Vector3();
    labelEls.forEach(function (el, k) {
      var s = labelSpecs[k];
      if (!s) { el.style.display = "none"; return; }
      v.copy(s.p).project(camera);
      if (v.z > 1) { el.style.display = "none"; return; }
      el.style.display = ""; el.className = "lbl " + s.cls; el.textContent = s.text; el.style.color = s.color || "";
      if (/fade/.test(s.cls)) { var d0 = camera.position.distanceTo(orbit.tgt), d1 = camera.position.distanceTo(s.p); el.style.opacity = Math.max(0.12, Math.min(1, 1 - (d1 - d0) / 4.2)).toFixed(2); }
      else el.style.opacity = "";
      el.style.left = ((v.x + 1) / 2 * w) + "px"; el.style.top = ((1 - v.y) / 2 * hh) + "px";
    });
    var xh = document.getElementById("xh");
    if (state.sel != null && main.sc[state.sel] > 0.02 && state.mode !== "provenance") {
      v.copy(main.pos(state.sel)).project(camera);
      xh.style.display = "block"; xh.style.left = ((v.x + 1) / 2 * w) + "px"; xh.style.top = ((1 - v.y) / 2 * hh) + "px";
      var lc = A.locus(gen(), state.sel);
      document.getElementById("xh-label").textContent = "L" + String(state.sel).padStart(3, "0") + " · " + lc.base + " · " + lc.bit;
    } else xh.style.display = "none";
  }

  /* ── Anatomy: the three decoded regions ── */
  var anatPhase = "apart", anatTimer = null;
  function renderAnat() {
    var el = document.getElementById("anat"); if (!el) return;
    var on = state.mode === "anatomy" && anatPhase === "apart";
    el.classList.toggle("on", on); if (!on) return;
    var G = gen(), esc = function (t) { return String(t).replace(/[&<>]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;" }[c]; }); };
    var head = { name: ["name", "loci 0–47 · 6 tetrads", G.name], ticker: ["ticker", "loci 48–79 · 4 tetrads", "$" + G.ticker], body: ["body", "loci 80–127 · 6 tetrads", "8×6 face"] };
    el.innerHTML = '<div class="an-cols">' + Object.keys(head).map(function (rg) { var h = head[rg]; return '<div class="an-col" style="--rc:' + A.REGION_CSS[rg] + '"><div class="an-h">' + h[0] + ' <span>' + h[1] + '</span></div><div class="an-l own">' + esc(h[2]) + "</div></div>"; }).join("") + "</div>";
  }
  function anatReplay() {
    clearTimeout(anatTimer); anatTimer = null;
    if (state.mode !== "anatomy" || RM) { anatPhase = "apart"; return; }
    anatPhase = "whole";
    anatTimer = setTimeout(function () { anatTimer = null; if (state.mode !== "anatomy") return; anatPhase = "apart"; layout(); }, 1100);
  }

  /* ── view 03: a reading head over the 64 bases, and the words that repeat ── */
  var seqTape = null, seqRead = { on: false, t: 0, k: 0 }, SEQ_RATE = 4;   // bases per second
  var seqHead = new T.LineSegments(new T.EdgesGeometry(new T.BoxGeometry(0.44, 0.86, 0.34)), new T.LineBasicMaterial({ color: 0xff3131 }));
  seqHead.visible = false; scene.add(seqHead);
  function seqWords(bs) {
    var s = bs.join(""), marks = [], parts = [];
    function count(w) { var n = 0; for (var i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) n++; return n; }
    function mark(w, c) { for (var i = s.indexOf(w); i >= 0; i = s.indexOf(w, i + 1)) marks.push({ word: w, at: i, c: c }); }
    // the longest stretch that appears more than once
    var best = "";
    for (var L = 3; L <= 32; L++) { var hit = ""; for (var i = 0; i + L <= 64 && !hit; i++) if (count(s.slice(i, i + L)) > 1) hit = s.slice(i, i + L); if (!hit) break; best = hit; }
    // the three-base word seen most often
    var tri = "", tn = 0;
    for (i = 0; i + 3 <= 64; i++) { var w = s.slice(i, i + 3), n = count(w); if (n > tn) { tri = w; tn = n; } }
    if (tri && tn > 1) {
      if (best.indexOf(tri) < 0) { mark(tri, 0xffb020); parts.push("most frequent triplet " + tri + " ×" + tn + " (amber)"); }
      else parts.push("most frequent triplet " + tri + " ×" + tn + " (inside the green)");
    }
    if (best) { mark(best, PHOS); parts.unshift("longest repeat " + best + " ×" + count(best) + " (green)"); }
    var fam = count("AWZF"); if (fam) { mark("AWZF", RED); parts.push("family word AWZF ×" + fam + " (red)"); }
    return { s: s, marks: marks, legend: parts.length ? parts.join(" · ") : "no word repeats" };
  }
  function seqReadButton() {
    var b = document.getElementById("b-read"); if (!b) return;
    b.hidden = state.mode !== "sequence"; b.textContent = seqRead.on ? "❚❚ Pause reading" : "▶ Read";
  }
  function seqStart(on) { seqRead.on = on; if (on && seqRead.k >= 63) { seqRead.k = 0; seqRead.t = 0; } seqReadButton(); }
  function seqStep(dt) {
    var on = state.mode === "sequence";
    seqHead.visible = on;
    if (!on || !seqTape) return;
    if (seqRead.on) {
      seqRead.t += dt * SEQ_RATE;
      seqRead.k = Math.min(63, Math.floor(seqRead.t));
      if (seqRead.t >= 64) { seqRead.on = false; seqRead.k = 63; seqReadButton(); }
    }
    var k = seqRead.k, a = main.pos(k * 2), b = main.pos(k * 2 + 1);
    seqHead.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    var s = A.bases(gen()).join(""), lo = Math.max(0, k - 6), hi = Math.min(64, k + 7);
    seqTape.text = "base " + String(k + 1).padStart(2, "0") + "/64 · shot " + String(k >> 2).padStart(2, "0") + "   " +
      (lo > 0 ? "…" : "") + s.slice(lo, k) + "[" + s[k] + "]" + s.slice(k + 1, hi) + (hi < 64 ? "…" : "");
    seqTape.color = A.BASE_CSS[s[k]];
  }

  /* ── view 02: received → sorted ── */
  var binPhase = "sorted", binTimer = null, binKey = null;
  function binSource(G) {
    var list = null, label;
    if (G.counts) {   // provider counts table, in the order the output file lists it, each bitstring repeated by its count
      list = []; Object.keys(G.counts).forEach(function (b) { for (var k = 0; k < G.counts[b]; k++) list.push(b); });
      label = "provider counts table, as recorded (bitstring → times seen)";
    } else if (G.drawn) { list = G.drawn.slice(); label = "simulated draw order (browser simulation, not a record)"; }
    if (!list || list.length !== 16) return null;
    var used = [], colOf = [], tagOf = [];
    G.shots.forEach(function (b, s) {
      for (var u = 0; u < 16; u++) if (!used[u] && list[u] === b) { used[u] = 1; colOf[s] = u; break; }
      if (G.counts && G.counts[b] > 1 && (s === 0 || G.shots[s - 1] !== b)) tagOf[s] = { text: "seen " + G.counts[b] + "×", span: G.counts[b] };
    });
    return colOf.length === 16 ? { colOf: colOf, tagOf: tagOf, label: label } : null;
  }
  function binReplay(force) {
    clearTimeout(binTimer); binTimer = null;
    var G = gen(), key = state.g;
    if (state.mode !== "binary" || !binSource(G) || RM) { binPhase = "sorted"; binKey = key; return false; }
    if (!force && binKey === key) return false;
    binKey = key; binPhase = "received";
    binTimer = setTimeout(function () { binTimer = null; if (state.mode !== "binary") return; binPhase = "sorted"; layout(); updateCaption(); }, 2600);
    return true;
  }

  /* ── view 06: the origin pixel lens, replayed (HTML, crisp) ── */
  var exprKey = null;
  function renderExpr() {
    var el = document.getElementById("expr"), X = window.AWZFExpressionLens, on = state.mode === "expression";
    if (!el || !X) return;
    el.classList.toggle("on", on);
    if (!on) { X.clear(); exprKey = null; return; }
    var key = state.g; if (key === exprKey) return;   // replay only when the mode or the genome changes
    exprKey = key;
    X.render(el, gen(), { sel: state.sel, animate: true, forceAnimate: EMBED, onSelect: function (i) { select(i); } }); /* embed: decode animation always plays (reduced-motion otherwise skips it entirely) */
  }

  /* ── provenance chain (HTML, crisp) ── */
  function renderChain() {
    var el = document.getElementById("chain"), G = gen();
    el.classList.toggle("on", state.mode === "provenance");
    if (state.mode !== "provenance") return;
    var nodes;
    if (G.simulated) nodes = [
      ["Parent", "GENESIS " + A.short(D.genomes.g0.commitment), "record", "ok"],
      ["Circuit", "Experiment 001 odds · K=" + G.circuit.K.join(","), "reused", "ok"],
      ["Execution", "Browser simulation · seed " + G.sim_label, "SIMULATED", "na"],
      ["Decode", G.name + " / " + G.ticker, "origin-decoder-v1", "ok"],
      ["Record", "None. Not anchored, not a Descendant.", "—", "na"],
    ];
    else if (G.id === "g0") nodes = [
      ["Job", G.job_id, G.backend + " · " + G.experiment_utc, "ok"],
      ["Circuit", "8 × H · 16 shots", "origin circuit", "ok"],
      ["Result", "16 sorted shots", "Published shots · replay record", "documented"],
      ["Decode", G.name + " / " + G.ticker, G.decoder, "ok"],
      ["Genesis root", A.short(G.commitment, 10), "awzf-genesis-manifest/1", "ok"],
      ["Anchor", A.short(G.anchor.signature, 8), "solana:mainnet", "ok"],
      ["Bitcoin timestamp", '<a href="https://mempool.space/tx/001a6d119ed3cdc926da18bfacb0ca34410bfbf2d4e35dab4f91d7eb5221d9df" target="_blank" rel="noopener noreferrer">Block 979,643 · 001a6d11…</a>', "2026-12-11 · genesis root existed by this block", "ok"],
    ];
    else nodes = [
      ["Parent", "GENESIS " + A.short(G.parents[0]), "genesis root", "ok"],
      ["Request", G.request_id + " · " + A.short(G.request_commitment), "offline-verified", "ok"],
      ["Trigger", A.short(G.trigger.signature, 8) + " · slot " + G.trigger.slot, "solana:mainnet", "ok"],
      ["Circuit", "RY · K=" + G.circuit.K.join(","), "re-derived", "ok"],
      ["Job", A.short(G.job_id, 8), "Provider statement · documented", "documented"],
      ["Counts", Object.keys(G.counts).length + " distinct strings", "provider output", "ok"],
      ["Child", G.name + " / " + G.ticker + " · " + A.short(G.commitment), G.decoder, "ok"],
      ["Lineage anchor", A.short(G.anchor.signature, 8), "solana:mainnet", "ok"],
    ];
    el.innerHTML = nodes.map(function (n, k) {
      return '<div class="node ' + n[3] + '"><span class="t-label">' + String(k + 1).padStart(2, "0") + " · " + n[0] + '</span><div class="v">' + n[1] + '</div><div class="b2">' + n[2] + "</div></div>";
    }).join("");
    if (EMBED) provApply(0); /* embed: click-through carousel, one step fills the frame (nav + counter live in #view) */
  }
  var provIdx = 0;
  function provApply(i) {
    var el = document.getElementById("chain"); if (!el) return;
    var nodes = el.querySelectorAll(".node"); if (!nodes.length) return;
    provIdx = Math.max(0, Math.min(nodes.length - 1, i));
    nodes.forEach(function (n, k) { n.classList.toggle("active", k === provIdx); });
    var c = document.getElementById("chain-count"); if (c) c.textContent = (provIdx + 1) + " / " + nodes.length;
  }
  function provStep(d) { provApply(provIdx + d); if (window.AWZFAudio) window.AWZFAudio.play("view"); }

  /* ── caption & identity ── */
  var CAPS = {
    morph: [["art", "artistic interpretation"], "Every node is one locus; nothing is added or dropped. Tetrads become rings on a spine; 1-bits push outward; same-base neighbours carry signal. Rule awzf-morph/0.1 is deterministic: same genome, same body."],
    binary: [["canon", "canonical"], "The 128 measured bits as published: 16 shots across, 8 qubits down, sorted ascending by the decoder, which is why the left columns start with 0s and repeats sit side by side. Right edge: how often each qubit read 1. Bottom: 1s per shot. Where an unsorted result exists, the view first shows the shots as received, then sorts them."],
    sequence: [["derived", "derived · awzf4-v1"], "Each vertical pair becomes one base; depth separates the four letters. The red head reads the 64 bases in order, down each shot and on to the next, with the passage it is reading at the top. Green links join the longest stretch that occurs twice; amber, the three-base word seen most often (named only when it sits inside the green)."],
    pairs: [["derived", "derived · awzf4-v1"], "64 base pairs: each colored unit joins two canonical bits. A 00 · W 01 · Z 10 · F 11. Four pairs down one shot form a tetrad; larger squares are 1-bits. Both bits remain individually selectable."],
    tetrads: [["derived", "derived · 16 tetrads"], "Sixteen tetrads, one per shot: each column is 4 bases (two loci each), ringed by shot. Identical tetrads are joined across the ring. The four rows are the four base positions within the shot."],
    anatomy: [["derived", "derived · origin-decoder-v1"], "The decoder splits the genome into three regions: 6 tetrads for the name, 4 for the ticker, 6 for the 8×6 face."],
    expression: [["canon", "canonical decode"], "The original pixel lens, replayed: each of the first ten shots is 8 bits, a number, mod 26, a letter (name, then ticker); the last six shots draw the 8×6 face, 1 = ink. Click any bit to inspect its locus."],
    process: [["derived", "derived from records"], ""],
    inherit: [["derived", "comparison"], ""],
    provenance: [["canon", "records"], "Each step links to a record in the repository. Filled = verified offline or on chain. Open = provider-reported or unavailable."],
  };
  var ACT_CAPS = [
    "Act 1 · the chip. IQM Garnet's 20 qubits and 30 couplers from the calibration snapshot. Colour = readout fidelity (nodes) and CZ fidelity (links). The provider did not report which 8 qubits ran this job.",
    "Act 2 · preparation. Each sphere's arrow is the state the circuit prepares, worked out from circuit.qasm. It is never measured and cannot be recovered from the bits. Top pole = 0, bottom = 1.",
    "Act 3 · 16 measurements. Every shot re-prepares the qubits and reads each one as 0 or 1. Shown in an illustrative order: the provider returns counts, so the real order is lost.",
    "Act 4 · sort. The decoder sorts the 16 shots smallest first. That is why the left columns start with 0s and the face's left edge fills with 1s, in every genome.",
    "Act 5 · decode. Bytes 0–5 → name, 6–9 → ticker (byte mod 26), 10–15 → the 8×6 face.",
  ];
  function updateCaption() {
    var G = gen(), c = CAPS[state.mode], text = c[1], tags = '<span class="tag ' + c[0][0] + '">' + c[0][1] + "</span>";
    if (state.mode === "morph" && study !== "original") text = Studies.names[study] + " · " + morphRule() + ". 128 addressable loci in sixteen tetrad modules. Outlined cells and connecting filaments are artistic geometry, not additional measurements. Same genome and study version, same form.";
    document.getElementById("study-note").textContent = study === "original" ? "Original morphology preserved. Choose a study to compare the same genome." : "Artistic study · " + morphRule() + ". Decorative geometry follows 128 canonical loci.";
    if (state.mode === "process") text = ACT_CAPS[state.act] + (state.act === 0 && G.id !== "g1" ? " This snapshot was captured for Experiment 001, not for this genome's run." : "");
    if (state.mode === "binary" && binPhase === "received") text = "As received: " + (G.counts ? "the provider returned a counts table (each bitstring and how many times it was seen), not an ordered list. It is laid out here as the output file lists it, repeats side by side. " : "the order this browser simulation drew its shots. ") + "Next, the decoder sorts them ascending into the published order.";
    seqReadButton();
    var br = document.getElementById("b-binreplay"); if (br) br.hidden = !(state.mode === "binary" && binSource(G) && !RM);
    var seqButton=document.getElementById("b-sequence");
    seqButton.hidden=state.mode !== "inherit";
    seqButton.disabled=RM;
    seqButton.textContent=RM ? "Sequence · still" : state.rhythmPlaying ? "Ⅱ Sequence" : "▶ Sequence";
    seqButton.setAttribute("aria-pressed",String(state.rhythmPlaying && !RM));
    seqButton.title=RM ? "Static comparison. Enable Motion in the header to animate." : "Pause or resume the visual connection sequence independently of Orbit.";
    if (state.mode === "inherit") {
      var O = other(), cmp = A.compare(G, O);
      text = G.name + " vs " + O.name + ": " + cmp.sameBits + "/128 loci and " + cmp.sameBases + "/64 bases match (coin flips average 64 and 16). Matching lit loci play in tetrad order, with small offsets within each beat. Arrows travel parent (Dochly) → descendant. This is artistic sequencing, not original measurement timing. Red = differs. Shared bits are a comparison, not a claim of physical inheritance: each genome comes from its own run.";
    }
    if (G.simulated) tags += ' <span class="tag sim">simulated · not a record</span>';
    document.getElementById("cap-tags").innerHTML = tags;
    document.getElementById("cap-text").textContent = text;
    document.getElementById("id-desig").textContent = G.designation + " · G" + G.generation + (G.simulated ? " · SIMULATED" : "");
    document.getElementById("id-name").textContent = G.name;
    document.getElementById("id-ticker").textContent = "$" + G.ticker;
    document.getElementById("id-commit").textContent = G.commitment ? A.short(G.commitment, 8) : "no commitment";
    document.getElementById("acts").classList.toggle("on", state.mode === "process");
  }

  /* ── inspector ── */
  function inspector() {
    var el = document.getElementById("insp"), G = gen(), html = "";
    var cnt = A.baseCounts(G), ones = A.qubitOnes(G);
    if (state.sel == null) {
      html += window.AWZFInspector.summaryHTML(G);
    } else {
      var i = state.sel, lc = A.locus(G, i), pr = A.prepared(G, lc.qubit);
      html += '<div class="head"><span class="t-label">Locus</span><button class="t-label" id="desel">clear ✕</button></div>';
      html += '<span class="t-big">' + String(i).padStart(3, "0") + '</span> <span class="b ' + lc.base + '">' + lc.base + "</span>";
      html += '<div class="pane" style="margin-top:12px"><h3>Address <span class="idx">canonical</span></h3><dl class="kv">' +
        "<dt>bit</dt><dd>" + lc.bit + "</dd><dt>shot</dt><dd>" + lc.shot + " of 16 (sorted)</dd><dt>qubit</dt><dd>q" + lc.qubit + " · position " + lc.pos + " in shot</dd>" +
        "<dt>region</dt><dd style='color:" + A.REGION_CSS[lc.region] + "'>" + lc.region + (lc.letter ? " · letter " + lc.letter : " · face row " + lc.faceRow) + "</dd></dl></div>";
      html += '<div class="pane"><h3>Readings <span class="idx">derived</span></h3><dl class="kv">' +
        "<dt>pair</dt><dd>" + lc.pairBits + " → " + lc.base + " (base " + lc.baseIndex + ")</dd><dt>tetrad</dt><dd>" + lc.tetrad + " · " + lc.tetradBases + "</dd>" +
        "<dt>q" + lc.qubit + " ones</dt><dd>" + ones[lc.qubit] + " / 16</dd></dl></div>";
      html += '<div class="pane"><h3>Prepared state <span class="idx">from circuit</span></h3><dl class="kv"><dt>gate</dt><dd>' + pr.gate + "</dd><dt>P(1)</dt><dd>" + pr.p1.toFixed(3) + "</dd><dt>arrow</dt><dd>θ " + (pr.theta * 180 / Math.PI).toFixed(1) + "° from |0⟩</dd></dl><p class='dm' style='font-size:10px;margin:6px 0 0'>Worked out from the circuit. Never measured.</p></div>";
      if (G.id !== "g0") html += '<div class="pane"><h3>vs Dochly</h3><span>' + (A.genomes.g0.g[i] === lc.bit ? "same bit" : "differs (Dochly " + A.genomes.g0.g[i] + ")") + "</span></div>";
      // Grid/Loci inspector buttons removed until those pages launch (curation audit §6).
    }
    // verify level
    html += '<div class="verify-only">';
    html += '<div class="pane"><h3>Records <span class="idx">verify</span></h3><dl class="kv">';
    if (G.simulated) html += "<dt>status</dt><dd class='rd'>SIMULATED · no record</dd><dt>seed</dt><dd>" + G.sim_label + "</dd>";
    else {
      html += "<dt>commit</dt><dd class='t-hash'>" + G.commitment + "</dd>";
      if (G.parents.length) html += "<dt>parent</dt><dd class='t-hash'>" + G.parents[0] + "</dd>";
      html += "<dt>job</dt><dd class='t-hash'>" + G.job_id + "</dd><dt>backend</dt><dd>" + G.backend + "</dd><dt>class</dt><dd>" + G.execution_class + "</dd>";
      html += "<dt>anchor</dt><dd><a href='" + G.anchor.explorer + "' target='_blank' rel='noopener'>" + A.short(G.anchor.signature, 8) + " ↗</a></dd>";
      if (G.trigger) html += "<dt>trigger</dt><dd><a href='" + G.trigger.explorer + "' target='_blank' rel='noopener'>" + A.short(G.trigger.signature, 8) + " ↗</a></dd>";
    }
    html += "</dl></div>";
    if (G.checks) html += '<div class="pane"><h3>Checks <span class="idx">report.json</span></h3><div class="checks">' + G.checks.map(function (c) {
      var st=window.AWZFInspector.evidenceStatus(G,c);
      return '<div title="'+st.detail+' · canonical status: '+c.status+'"><span class="s '+st.kind+'"></span><span>'+st.label+'</span><span class="basis">'+c.basis.replace(/_/g," ")+'</span></div>';
    }).join("") + '</div><p class="dm" style="font-size:10px;margin:8px 0 0">Hardware execution is provider-reported. The provider signature is not checked yet.</p></div>';
    html += '<div class="pane"><h3>Sources <span class="idx">sha-256</span></h3><dl class="kv">' + Object.keys(D.sources).map(function (k) {
      return "<dt>" + k.replace(/_/g, " ") + "</dt><dd class='t-hash' title='" + D.sources[k].path + "'>" + A.short(D.sources[k].sha2_256, 6) + "</dd>";
    }).join("") + "</dl></div></div>";
    var panels=window.AWZFInspector;
    var content=state.tab === "overview" ? html : panels.render(state.tab,G,{sel:state.sel,study:study});
    el.innerHTML='<button class="btn inspector-close" data-inspector-close>Close ×</button>'+panels.tabs(state.tab)+'<section id="inspector-content" role="tabpanel" aria-labelledby="tab-'+state.tab+'">'+content+'</section>';
    var ds = document.getElementById("desel"); if (ds) ds.onclick = function () { select(null); };
    document.getElementById("st-sel").innerHTML = state.sel == null ? "" : "SEL <b>L" + String(state.sel).padStart(3, "0") + "</b>";
    document.getElementById("coord").innerHTML = state.sel == null ? "" :
      "LOCUS " + String(state.sel).padStart(3, "0") + "<br>SHOT " + A.locus(G, state.sel).shot + " · Q" + A.locus(G, state.sel).qubit + "<br>" + state.mode.toUpperCase();
  }

  /* ── interaction ── */
  function embedInfo(i) { /* embed: one compact locus line in the caption band (no tooltip, no side panel) */
    if (!EMBED) return;
    var el = document.getElementById("embed-locus"); if (!el) return;
    if (i == null) { el.textContent = ""; return; }
    var lc = A.locus(gen(), i);
    el.textContent = "L" + String(i).padStart(3, "0") + " · " + lc.base + " · bit " + lc.bit + " · shot " + lc.shot + " · q" + lc.qubit + " · " + lc.region + (lc.letter ? " · " + lc.letter : " · row " + lc.faceRow) + " · " + lc.pairBits + "→" + lc.base;
  }
  var MODE_TITLES = { binary: "01 · Binary", sequence: "02 · Sequence", pairs: "03 · Base pairs", tetrads: "04 · Tetrads", morph: "05 · Morphology", anatomy: "06 · Anatomy", expression: "07 · Expression", provenance: "08 · Provenance" };
  function closeInfo() { var p = document.getElementById("embed-info-pop"); if (p) p.hidden = true; }
  if (EMBED) { var infoBtn = document.getElementById("embed-info-btn"); if (infoBtn) infoBtn.onclick = function (e) { e.stopPropagation(); var p = document.getElementById("embed-info-pop"); if (!p) return; p.hidden = !p.hidden; if (!p.hidden) { document.getElementById("embed-info-title").textContent = MODE_TITLES[state.mode] || state.mode; document.getElementById("embed-info-text").textContent = document.getElementById("cap-text").textContent; document.getElementById("embed-info-tags").innerHTML = document.getElementById("cap-tags").innerHTML; /* keep the colored classification chips */ } }; }
  function select(i) { if (i != null && window.AWZFAudio) window.AWZFAudio.play("select"); state.sel = i; main.hl = i == null ? -1 : i; ping.t = RM ? 9 : 0; if (EMBED) embedInfo(i); if (state.mode === "expression" && window.AWZFExpressionLens) window.AWZFExpressionLens.mark(document.getElementById("expr"), i); inspector(); sync(); }
  function setMode(m) {
    if(m === "inherit" && state.mode !== m) state.rhythmTime=0;
    state.mode = m;
    if (m === "binary") { binKey = null; binReplay(); } else { clearTimeout(binTimer); binPhase = "sorted"; }
    if (m === "sequence") { seqRead.k = 0; seqRead.t = 0; seqStart(!RM); } else seqStart(false);
    if (m === "anatomy") anatReplay(); else { clearTimeout(anatTimer); anatPhase = "apart"; }
    [].forEach.call(document.querySelectorAll("#modes button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.mode === m)); });
    layout(); inspector(); sync(); if (EMBED) embedInfo(state.sel);
  }
  function setGenome(g) {
    g = "g0"; // production build: Genesis genome only
    state.g = g;
    state.rhythmTime=0;
    var gp = document.getElementById("genome-picker"); if (gp) gp.value = g;
    if (state.mode === "binary") binReplay();
    if (state.mode === "sequence") { seqRead.k = 0; seqRead.t = 0; seqStart(!RM); }
    if (state.mode === "anatomy") anatReplay();
    layout(); inspector(); sync();
  }
  function setLevel(l) {
    state.level = l; document.getElementById("app").dataset.level = l;
    if(l === "verify" && booted)state.tab="evidence";
    try { localStorage.setItem("awzf-depth", l); } catch (e) {}
    fitCam();
    [].forEach.call(document.querySelectorAll("#level-seg button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.level === l)); });
    inspector(); sync();
  }
  function setAct(a, t) {
    state.act = Math.max(0, Math.min(4, a)); state.actT = t == null ? (RM ? 1 : 0) : t;
    [].forEach.call(document.querySelectorAll("#steps button"), function (b) {
      var k = +b.dataset.act; b.setAttribute("aria-pressed", String(k === state.act)); b.classList.toggle("done", k < state.act);
    });
    document.getElementById("scrub").value = Math.round(state.actT * 1000);
    if (state.mode === "process") { layout(); sync(); }
  }
  function sync() { A.writeHash({ g: state.g, m: state.mode, v: state.level, l: state.sel, a: state.mode === "process" ? state.act : null, t:state.tab, p:state.traitsOpen ? "1" : null, s: study === "original" ? null : study }); var eo = document.getElementById("embed-open"); if (eo) eo.href = "index.html" + location.hash; /* full-explorer deep link follows the in-post state */ }

  document.querySelectorAll("#modes button").forEach(function (b) { b.onclick = function () { setMode(b.dataset.mode); }; });
  var gpEl = document.getElementById("genome-picker"); if (gpEl) gpEl.onchange = function () { setGenome(this.value); };
  document.querySelectorAll("#level-seg button").forEach(function (b) { b.onclick = function () { setLevel(b.dataset.level); }; });
  document.querySelectorAll("#steps button").forEach(function (b) { b.onclick = function () { state.playing = false; setAct(+b.dataset.act); }; });
  document.getElementById("scrub").oninput = function (e) { state.playing = false; state.actT = e.target.value / 1000; };
  document.getElementById("b-play").onclick = function () {
    state.playing = !state.playing;
    this.textContent = state.playing ? "❚❚ Pause" : "▶ Play";
    if (state.playing && state.act === 4 && state.actT >= 1) setAct(0, 0);
  };
  function showTraits(open){
    state.traitsOpen=open;document.getElementById("app").dataset.traitsOpen=String(open);
    document.getElementById("b-traits").setAttribute("aria-pressed",String(open));
    sync();
  }
  document.getElementById("b-traits").onclick=function(){showTraits(!state.traitsOpen);inspector();};
  document.getElementById("insp").addEventListener("click",function(e){
    var b=e.target.closest("button");if(!b)return;
    if(b.hasAttribute("data-inspector-close")){showTraits(false);return;}
    if(b.dataset.inspector){state.tab=b.dataset.inspector;inspector();sync();document.getElementById("tab-"+state.tab).focus();}
    else if(b.dataset.panelLocus!=null){select(+b.dataset.panelLocus);}
    else if(b.dataset.panelMode){setMode(b.dataset.panelMode);}
    else if(b.dataset.panelAct!=null){setMode("process");setAct(+b.dataset.panelAct,1);inspector();}
    else if(b.dataset.panelStudy){study=b.dataset.panelStudy;setMode("morph");}
    if(window.AWZFAudio)window.AWZFAudio.play("select");
  });
  document.getElementById("insp").addEventListener("keydown",function(e){
    var b=e.target.closest("[data-inspector]");if(!b || !["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
    e.preventDefault();var keys=Object.keys(window.AWZFInspector.names),i=keys.indexOf(state.tab);
    state.tab=keys[e.key==="Home"?0:e.key==="End"?keys.length-1:(i+(e.key==="ArrowRight"?1:keys.length-1))%keys.length];
    inspector();sync();document.getElementById("tab-"+state.tab).focus();
  });
  document.getElementById("b-read").onclick = function () { seqStart(!seqRead.on); };
  document.getElementById("b-binreplay").onclick = function () { if (binReplay(true)) { layout(); updateCaption(); } };
  document.getElementById("b-sequence").onclick=function(){
    state.rhythmPlaying=!state.rhythmPlaying; updateCaption();
    if(window.AWZFAudio) window.AWZFAudio.play("toggle");
  };
  document.getElementById("b-spin").onclick = function () { state.spin = !state.spin; this.setAttribute("aria-pressed", String(state.spin)); };
  document.getElementById("b-reset").onclick = function () { layout(); };
  document.getElementById("b-link").onclick = function () {
    sync(); var btn = this;
    (navigator.clipboard ? navigator.clipboard.writeText(location.href) : Promise.reject()).then(function () { btn.textContent = "✓ Copied"; }, function () { btn.textContent = "⧉ In URL"; });
    setTimeout(function () { btn.textContent = "⧉ Link"; }, 1600);
  };
  document.getElementById("b-cap").onclick = capture;
  document.getElementById("study-select").onchange = function () {
    study = this.value; if (window.AWZFAudio) window.AWZFAudio.play("view"); layout(); inspector(); sync();
  };

  var drag = null, ray = new T.Raycaster(), ptr = new T.Vector2(), ptrs = new Map(), pinchD = 0;
  function ptrDist() { var p = Array.from(ptrs.values()); return Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y); }
  canvas.addEventListener("pointerdown", function (e) {
    try { canvas.focus({ preventScroll: true }); } catch (err) {} /* embed: keys must land here, not scroll the timeline */
    closeInfo();
    ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 1) { drag = { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY, moved: false }; try { canvas.setPointerCapture(e.pointerId); } catch (err) {} }
    else if (ptrs.size === 2) { drag = null; pinchD = ptrDist(); } /* second finger: pinch replaces orbit+tap */
  });
  canvas.addEventListener("pointermove", function (e) {
    if (ptrs.has(e.pointerId)) ptrs.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (ptrs.size === 2) { var d = ptrDist(); if (pinchD > 0 && d > 0) orbit.want.r = Math.max(5, Math.min(30, orbit.want.r * pinchD / d)); pinchD = d; return; }
    if (!drag) { hoverPend = { x: e.clientX, y: e.clientY }; return; }
    var dx = e.clientX - drag.x, dy = e.clientY - drag.y;
    if (Math.abs(e.clientX - drag.sx) + Math.abs(e.clientY - drag.sy) > 4) drag.moved = true;
    orbit.want.theta -= dx * 0.007; orbit.want.phi = Math.max(0.2, Math.min(Math.PI - 0.2, orbit.want.phi - dy * 0.007));
    orbit.theta = orbit.want.theta; orbit.phi = orbit.want.phi;
    drag.x = e.clientX; drag.y = e.clientY;
  });
  function ptrEnd(e) {
    var wasPinch = ptrs.size === 2; ptrs.delete(e.pointerId); pinchD = 0;
    if (ptrs.size === 1) { var q = Array.from(ptrs.values())[0]; drag = { x: q.x, y: q.y, sx: q.x, sy: q.y, moved: true }; return; } /* resume orbit without a tap */
    var moved = drag && drag.moved; drag = null;
    if (wasPinch || moved || e.type === "pointercancel") return;
    var r = canvas.getBoundingClientRect();
    ptr.x = (e.clientX - r.left) / r.width * 2 - 1; ptr.y = -(e.clientY - r.top) / r.height * 2 + 1;
    ray.setFromCamera(ptr, camera);
    var hit = ray.intersectObject(main.mesh, false).filter(function (x) { return main.sc[x.instanceId] > 0.02; })[0];
    select(hit ? hit.instanceId : null);
  }
  canvas.addEventListener("pointerup", ptrEnd);
  canvas.addEventListener("pointercancel", ptrEnd);
  canvas.addEventListener("pointerleave", function () { hoverPend = null; setHover(null); });
  function setHover(i) {
    if (state.hover === i) return;
    state.hover = i; main.hv = i == null ? -1 : i; canvas.style.cursor = i == null ? "" : "pointer";
    if (hvEl) hvEl.style.display = i == null ? "none" : "block";
    if (EMBED && state.sel == null) embedInfo(i); /* hover previews the same bottom info line; selection wins */
  }
  function pickHover() {
    if (!hoverPend || drag) return;
    var r = canvas.getBoundingClientRect();
    ptr.x = (hoverPend.x - r.left) / r.width * 2 - 1; ptr.y = -(hoverPend.y - r.top) / r.height * 2 + 1;
    ray.setFromCamera(ptr, camera);
    var hit = ray.intersectObject(main.mesh, false).filter(function (x) { return main.rs[x.instanceId] > 0.02; })[0];
    setHover(hit ? hit.instanceId : null); hoverPend = null;
  }
  var tmpV = new T.Vector3(), tmpB = new T.Box3(), tmpS = new T.Vector3(), m4f = new T.Matrix4(), qf = new T.Quaternion(), one = new T.Vector3(1, 1, 1);
  function updateHighlights(now, dt) {
    var i = state.sel, ok = i != null && main.rs[i] > 0.02 && state.mode !== "provenance";
    selCage.visible = ok; pingCage.visible = ok && ping.t < 1; sibCage.visible = ok && state.mode !== "process";
    if (ok) {
      var p = main.rpos(i), sz = Math.max(main.rs[i] * 1.32, 0.15), pulse = RM ? 1 : 1 + 0.05 * Math.sin(now * 0.006);
      selCage.position.copy(p); selCage.scale.setScalar(sz * pulse);
      if (ping.t < 1) { ping.t += dt / 0.65; pingCage.position.copy(p); pingCage.scale.setScalar(sz * (1 + ping.t * 1.8)); pingCage.material.opacity = Math.max(0, 1 - ping.t); }
      // tetrad bracket: the 8 loci of the selected shot
      var sh = i >> 3; tmpB.makeEmpty();
      for (var j = 0; j < 8; j++) if (main.rs[sh * 8 + j] > 0.02) tmpB.expandByPoint(main.rpos(sh * 8 + j));
      tmpB.getCenter(sibCage.position); tmpB.getSize(tmpS);
      sibCage.scale.set(tmpS.x + 0.32, tmpS.y + 0.32, tmpS.z + 0.32);
    }
    var h = state.hover, hok = h != null && h !== i && main.rs[h] > 0.02;
    hovCage.visible = hok;
    if (hok) { hovCage.position.copy(main.rpos(h)); hovCage.scale.setScalar(Math.max(main.rs[h] * 1.28, 0.13)); }
    if (hvEl && h != null && main.rs[h] > 0.02) {
      tmpV.copy(main.rpos(h)).project(camera);
      var lc = A.locus(gen(), h);
      hvEl.style.left = ((tmpV.x + 1) / 2 * canvas.clientWidth) + "px"; hvEl.style.top = ((1 - tmpV.y) / 2 * canvas.clientHeight) + "px";
      hvEl.innerHTML = "L" + String(h).padStart(3, "0") + ' · <span class="b ' + lc.base + '">' + lc.base + "</span> · " + lc.bit + " · " + lc.region;
    }
  }
  function updateFlow() {
    var n=Math.min(flows.length,FLOWMAX),pa=fGeo.attributes.position.array,colors=fGeo.attributes.color.array;
    cones.count=n;
    for(var k=0;k<n;k++){
      var f=flows[k],a=f.from[0].rpos(f.from[1]),b=f.to[0].rpos(f.to[1]);
      var beat=rhythm.sample(f.locus,state.rhythmTime,RM);
      tmpV.subVectors(b,a);var len=tmpV.length();
      if(len<1e-4 || !beat.active){
        m4f.makeScale(0,0,0);cones.setMatrixAt(k,m4f);
      }else{
        tmpV.divideScalar(len);qf.setFromUnitVectors(UP,tmpV);
        var progress=RM ? Math.max(0,1-.24/len) : .06+beat.progress*.88;
        var tip=a.clone().lerp(b,progress),size=RM ? 1 : Math.max(.001,beat.intensity);
        tmpS.setScalar(size);m4f.compose(tip,qf,tmpS);cones.setMatrixAt(k,m4f);
      }
      // Three soft points trail each active arrow, then disappear between beats.
      for(var j=0;j<3;j++){
        var p=Math.max(0,.06+beat.progress*.88-(j+1)*.065),q=a.clone().lerp(b,p);
        var offset=(k*3+j)*3,light=!RM && beat.active ? beat.intensity*(1-j*.28) : 0;
        pa[offset]=q.x;pa[offset+1]=q.y;pa[offset+2]=q.z;
        colors[offset]=colors[offset+1]=colors[offset+2]=light;
      }
    }
    cones.instanceMatrix.needsUpdate=true;
    fGeo.setDrawRange(0,RM ? 0 : n*3);
    fGeo.attributes.position.needsUpdate=true;fGeo.attributes.color.needsUpdate=true;
  }
  canvas.addEventListener("wheel", function (e) { e.preventDefault(); orbit.want.r = Math.max(5, Math.min(30, orbit.want.r * (1 + e.deltaY * 0.001))); }, { passive: false });
  window.addEventListener("keydown", function (e) {
    if (/^(INPUT|SELECT|TEXTAREA|BUTTON|A)$/.test(e.target.tagName) || e.target.isContentEditable) return;
    var n = parseInt(e.key, 10);
    if (n >= 1 && n <= MODES.length) { setMode(MODES[n - 1]); return; }
    if (e.key === "Escape") { closeInfo(); select(null); return; }
    if (EMBED && state.mode === "provenance" && (e.key === "ArrowRight" || e.key === "ArrowLeft")) { e.preventDefault(); provStep(e.key === "ArrowRight" ? 1 : -1); return; } /* carousel steps, not loci */
    if (state.mode === "process" && (e.key === "[" || e.key === "]")) { setAct(state.act + (e.key === "]" ? 1 : -1)); return; }
    var s = state.sel == null ? 0 : state.sel, shot = (s / 8) | 0, pos = s % 8, moved = true;
    if (e.key === "ArrowRight") shot = (shot + 1) % 16;
    else if (e.key === "ArrowLeft") shot = (shot + 15) % 16;
    else if (e.key === "ArrowDown") pos = (pos + 1) % 8;
    else if (e.key === "ArrowUp") pos = (pos + 7) % 8;
    else moved = false;
    if (moved) { e.preventDefault(); select(shot * 8 + pos); }
  });

  /* ── capture: PNG with provenance stamp ── */
  function capture() {
    if (!renderer) return; /* no WebGL context to capture from (see renderer guard above) */
    if (window.AWZFAudio) window.AWZFAudio.play("capture");
    var G = gen(), w = canvas.width, hh = canvas.height;
    updateStudyCells();
    renderer.render(scene, camera);
    var out = document.createElement("canvas"); out.width = w; out.height = hh;
    var x = out.getContext("2d"), dpr = renderer.getPixelRatio();
    x.fillStyle = "#040405"; x.fillRect(0, 0, w, hh);
    var grad = x.createRadialGradient(w / 2, hh * 0.45, 0, w / 2, hh * 0.45, Math.max(w, hh) * 0.7);
    grad.addColorStop(0, "#0b0b12"); grad.addColorStop(1, "#040405"); x.fillStyle = grad; x.fillRect(0, 0, w, hh);
    x.drawImage(canvas, 0, 0);
    x.scale(dpr, dpr);
    var W = w / dpr, H = hh / dpr;
    x.strokeStyle = "#4b63ff"; x.lineWidth = 1;
    [[14, 14, 1, 1], [W - 14, 14, -1, 1], [14, H - 14, 1, -1], [W - 14, H - 14, -1, -1]].forEach(function (c) {
      x.beginPath(); x.moveTo(c[0] + 10 * c[2], c[1]); x.lineTo(c[0], c[1]); x.lineTo(c[0], c[1] + 10 * c[3]); x.stroke();
    });
    x.fillStyle = "#ecebe4"; x.font = "28px Silkscreen, monospace"; x.fillText(G.name, 26, 52);
    x.fillStyle = "#ff3131"; x.font = "13px Silkscreen, monospace"; x.fillText("$" + G.ticker, 28, 72);
    x.fillStyle = "#6e6d68"; x.font = "10px 'IBM Plex Mono', monospace";
    var line = "AWZF · " + G.designation + " · G" + G.generation + " · " + state.mode.toUpperCase() + (state.mode === "morph" ? " · " + morphRule() + " · ARTISTIC INTERPRETATION" : "");
    x.fillText(line, 26, H - 54, W - 52);
    x.fillText("SOURCE /explorer/index.html" + location.hash, 26, H - 40, W - 52);
    x.fillText(G.simulated ? "SIMULATED · NOT A RECORD" : (G.commitment_label + " " + G.commitment), 26, H - 26, W - 52);
    var a = document.createElement("a");
    a.download = "awzf-" + G.name.toLowerCase() + "-" + state.mode + (state.mode === "morph" ? "-" + study : "") + ".png"; a.href = out.toDataURL("image/png"); a.click();
  }

  /* ── loop ── */
  function resize() {
    if (!renderer) return;
    var w = canvas.clientWidth, hh = canvas.clientHeight;
    if (!w || !hh) return;
    var pr = renderer.getPixelRatio();
    if (canvas.width !== Math.floor(w * pr) || canvas.height !== Math.floor(hh * pr)) { renderer.setSize(w, hh, false); camera.aspect = w / hh; camera.updateProjectionMatrix(); fitCam(); }
  }
  var last = performance.now();
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    if (document.hidden) { requestAnimationFrame(frame); return; }
    resize();
    if(state.mode === "inherit" && state.rhythmPlaying && !RM) state.rhythmTime+=dt;
    if (state.mode === "process" && state.playing) {
      var dur = [2.5, 3, 5, 2.5, 3][state.act];
      state.actT = Math.min(1, state.actT + dt / dur);
      document.getElementById("scrub").value = Math.round(state.actT * 1000);
      if (state.actT >= 1) {
        if (state.act < 4) setAct(state.act + 1, 0);
        else { state.playing = false; document.getElementById("b-play").textContent = "▶ Play"; }
      }
    }
    var k = RM ? 1 : Math.min(1, dt * 5);
    main.step(k, processOverride, now); ghost.step(k, null, now); hubs.step(k, null, now);
    pickHover();
    updateHighlights(now, dt);
    updateFlow(now);
    seqStep(dt);
    // selection emphasis
    updateBloch(dt);
    updateEdges(now);
    updateStudyCells();
    camStep(dt);
    if (renderer) renderer.render(scene, camera);
    syncLabels();
    requestAnimationFrame(frame);
  }

  // boot
  var gpBoot = document.getElementById("genome-picker"); if (gpBoot) gpBoot.value = state.g;
  if (EMBED) { state.level = "explore"; var hintEl = document.querySelector(".interact-hint"); if (hintEl) hintEl.textContent = "DRAG TO ORBIT · PINCH TO ZOOM · TAP A LOCUS"; }
  showTraits(state.traitsOpen);
  setLevel(state.level);
  [].forEach.call(document.querySelectorAll("#modes button"), function (b) { b.setAttribute("aria-pressed", String(b.dataset.mode === state.mode)); });
  setAct(state.act, 1);
  binReplay(); if (state.mode === "anatomy") anatReplay(); if (state.mode === "sequence") seqStart(!RM); seqReadButton(); layout(); main.snap(); ghost.snap(); hubs.snap(); main.hl = state.sel == null ? -1 : state.sel; inspector(); if (EMBED) { embedInfo(state.sel); var viewEl2 = document.getElementById("view"); if (viewEl2) { var mkBtn = function (cls, label, step) { var b = document.createElement("button"); b.type = "button"; b.className = "chain-nav " + cls; b.textContent = label; b.setAttribute("aria-label", step < 0 ? "Previous step" : "Next step"); b.onclick = function (e) { e.stopPropagation(); provStep(step); b.blur(); }; viewEl2.appendChild(b); }; mkBtn("chain-prev", "‹", -1); mkBtn("chain-next", "›", 1); var cnt = document.createElement("div"); cnt.className = "chain-count"; cnt.id = "chain-count"; viewEl2.appendChild(cnt); provApply(provIdx); } } booted = true;
  orbit.theta = orbit.want.theta; orbit.phi = orbit.want.phi; orbit.r = orbit.want.r; orbit.tgt.copy(orbit.want.tgt);
  requestAnimationFrame(frame);
  requestAnimationFrame(releasePage);
})();
