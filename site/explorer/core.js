/* AWZF explorer core: canonical readings, derived readings and the versioned
   artistic morphology rule shared by the 3D explorer, the 2D grid, the loci
   index and the passports. No network calls, no new entropy.

   Layers (kept apart on purpose):
     CANONICAL  bits, shots, decoded name/ticker/face, commitments, records
     DERIVED    AWZF-4 bases, tetrads, regions, per-qubit counts, prepared state
     ARTISTIC   morphology rule awzf-morph/0.1 (deterministic, versioned)
*/
(function (root) {
  "use strict";
  var D = root.AWZF_EXPLORER_DATA;
  if (!D) throw new Error("genome-data.js missing");

  var BASE = { "00": "A", "01": "W", "10": "Z", "11": "F" };
  var BASE_HEX = { A: 0x5b6cff, W: 0x26e0c8, Z: 0xffb020, F: 0xff3d78 };
  var BASE_CSS = { A: "#5b6cff", W: "#26e0c8", Z: "#ffb020", F: "#ff3d78" };
  var REGION_CSS = { name: "#26e0c8", ticker: "#ffb020", body: "#a77bff" };
  var REGION_HEX = { name: 0x26e0c8, ticker: 0xffb020, body: 0xa77bff };
  var MORPH_RULE = "awzf-morph/0.1";

  /* ── small deterministic PRNG (labelled, never used for canonical data) ── */
  function hash32(str) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function rng(seed) {
    var a = hash32(String(seed));
    return function () {
      a |= 0; a = (a + 0x6d2b79f5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /* ── CANONICAL: decoder (origin-decoder-v1 shape) ── */
  function decode(shots) {
    // Parity with the Python decoder + genesis-verify.js (audit P1-6):
    // exactly 16 shots of 8 bits; never silently decode a malformed record.
    if (!Array.isArray(shots) || shots.length !== 16) throw new Error("origin-decoder-v1 needs exactly 16 shots");
    shots.forEach(function (s) { if (!/^[01]{8}$/.test(s)) throw new Error("bad shot " + s); });
    var sorted = shots.slice().sort();
    var letter = function (s) { return String.fromCharCode(65 + (parseInt(s, 2) % 26)); };
    return {
      g: sorted.join(""),
      shots: sorted,
      name: sorted.slice(0, 6).map(letter).join(""),
      ticker: sorted.slice(6, 10).map(letter).join(""),
      face_rows: sorted.slice(10, 16),
    };
  }

  /* ── DERIVED readings ── */
  function region(i) { var s = (i / 8) | 0; return s < 6 ? "name" : s < 10 ? "ticker" : "body"; }
  function locus(gen, i) {
    var shot = (i / 8) | 0, pos = i % 8, pair = (i / 2) | 0;
    return {
      index: i, bit: gen.g[i], shot: shot, pos: pos,
      qubit: 7 - pos,                       // published orientation: c7..c0 left to right
      region: region(i),
      base: BASE[gen.g.substr(pair * 2, 2)], baseIndex: pair, pairBits: gen.g.substr(pair * 2, 2),
      tetrad: shot, tetradBases: bases(gen).slice(shot * 4, shot * 4 + 4).join(""),
      letter: shot < 10 ? (shot < 6 ? gen.name : gen.ticker)[shot < 6 ? shot : shot - 6] : null,
      faceRow: shot >= 10 ? shot - 10 : null,
    };
  }
  function bases(gen) {
    if (gen._bases) return gen._bases;
    var out = [];
    for (var i = 0; i < 128; i += 2) out.push(BASE[gen.g.substr(i, 2)]);
    return (gen._bases = out);
  }

  function tetrads(gen) {
    var sequence = bases(gen), groups = [];
    for (var i = 0; i < sequence.length; i += 4) {
      var sign = sequence.slice(i, i + 4), counts = { A: 0, W: 0, Z: 0, F: 0 };
      sign.forEach(function (base) { counts[base]++; });
      var max = Math.max(counts.A, counts.W, counts.Z, counts.F);
      groups.push({ sign: sign, el: Object.keys(counts).filter(function (base) { return counts[base] === max; }) });
    }
    return groups;
  }
  function baseCounts(gen) {
    var c = { A: 0, W: 0, Z: 0, F: 0 };
    bases(gen).forEach(function (b) { c[b]++; });
    return c;
  }
  // ones per qubit across the 16 shots (order-free, so identical for counts and sorted shots)
  function qubitOnes(gen) {
    var out = [0, 0, 0, 0, 0, 0, 0, 0];
    gen.shots.forEach(function (s) { for (var b = 0; b < 8; b++) out[7 - b] += +s[b]; });
    return out;
  }
  // PREPARED state from the circuit. Never measured; cannot be recovered from bits.
  function prepared(gen, q) {
    var c = gen.circuit;
    if (c.kind === "H") return { theta: Math.PI / 2, phi: 0, p1: 0.5, gate: "H", note: "Hadamard: arrow on the equator (+X). Each shot is a fair coin." };
    if (c.kind === "RY") {
      var th = Math.PI * c.K[q] / 64;
      return { theta: th, phi: 0, p1: Math.pow(Math.sin(th / 2), 2), gate: "RY(π·" + c.K[q] + "/64)", note: "RY tilt of " + c.K[q] + "·π/64 from the 0 pole." };
    }
    return { theta: 0, phi: 0, p1: 0, gate: "?", note: "Circuit not modelled." };
  }
  // Order is not in the provider result. This is an ILLUSTRATIVE pre-sort order.
  function illustrativeOrder(gen) {
    var r = rng("awzf-illustrative-order|" + gen.g), idx = [];
    for (var i = 0; i < 16; i++) idx.push(i);
    for (var j = 15; j > 0; j--) { var k = (r() * (j + 1)) | 0, t = idx[j]; idx[j] = idx[k]; idx[k] = t; }
    return idx; // idx[displayColumn] = sortedShotIndex
  }
  function compare(a, b) {
    var same = 0, cells = [];
    for (var i = 0; i < 128; i++) { var s = a.g[i] === b.g[i]; cells.push(s); if (s) same++; }
    var sb = 0, ba = bases(a), bb = bases(b);
    for (var j = 0; j < 64; j++) if (ba[j] === bb[j]) sb++;
    return { sameBits: same, sameBases: sb, cells: cells };
  }
  function afShare(gen) { var c = baseCounts(gen); return (c.A + c.F) / 64; }

  /* ── SIMULATED specimen (preview only, clearly labelled) ── */
  function simulate(label, K) {
    var r = rng("awzf-sim|" + label), shots = [];
    for (var s = 0; s < 16; s++) {
      var str = "";
      for (var b = 0; b < 8; b++) { var q = 7 - b, p = Math.pow(Math.sin(Math.PI * K[q] / 128), 2); str += r() < p ? "1" : "0"; }
      shots.push(str);
    }
    var d = decode(shots);
    return {
      id: "sim-" + label.toLowerCase(), designation: "SIMULATED SPECIMEN", simulated: true, generation: 1,
      name: d.name, ticker: d.ticker, g: d.g, shots: d.shots, face_rows: d.face_rows, decoder: "origin-decoder-v1",
      circuit: { kind: "RY", K: K, qasm_summary: "ry(pi*K/64) q[i] (simulated, ideal, no noise)" },
      counts: null, counts_note: "SIMULATED in the browser from Experiment 001's prepared odds. Not a record.",
      parents: [D.genomes.g0.commitment], execution_class: "SIMULATED", commitment: null,
      sim_label: label, drawn: shots.slice(),   // the order the simulation drew its shots, before the decoder sorts them
    };
  }

  /* ── ARTISTIC: morphology rule awzf-morph/0.1 ──
     Deterministic from the 128 bits only. Each locus is one node; nothing is
     invented or dropped. Tetrads (shots) become rings strung along a spine.
       twist   ← ticker bytes        bend ← name bytes
       ring radius ← tetrad density   spikes ← 1-bits pushed outward
       body tetrads swell into a head; name tetrads taper into a tail
     Edges: ring (adjacent 1s), hairline (other ring/spoke links), spoke (centre to 1s), spine (tetrad to tetrad) and
     signal (same base at the same position in consecutive tetrads).        */
  function morphology(gen) {
    if (gen._morph) return gen._morph;
    var sh = gen.shots, bytes = sh.map(function (s) { return parseInt(s, 2); });
    var tick = bytes[6] + bytes[7] + bytes[8] + bytes[9];
    var nameSum = bytes.slice(0, 6).reduce(function (a, b) { return a + b; }, 0);
    var params = {
      rule: MORPH_RULE,
      twist: (3 + (tick % 7)) * Math.PI / 24,
      bend: 0.6 + (nameSum % 9) / 9 * 1.4,
      phase: (bytes[0] / 255) * Math.PI * 2,
      spacing: 0.62,
      swell: 1 + (sh.slice(10).join("").split("1").length - 1) / 48 * 0.9,
    };
    var nodes = [], centers = [];
    for (var t = 0; t < 16; t++) {
      var u = t / 15, dens = (sh[t].split("1").length - 1) / 8;
      var reg = t < 6 ? "name" : t < 10 ? "ticker" : "body";
      var envelope = reg === "body" ? params.swell * (1.25 + Math.sin((t - 10) / 5 * Math.PI) * 0.75)
                   : reg === "ticker" ? 1.0 : 0.45 + u * 1.2;
      var cx = (t - 7.5) * params.spacing;
      var cy = Math.sin(u * Math.PI * params.bend + params.phase) * 0.9;
      var cz = Math.cos(u * Math.PI * params.bend * 0.7 + params.phase) * 0.9;
      centers.push([cx, cy, cz]);
      var ringR = (0.42 + dens * 0.55) * envelope;
      for (var b = 0; b < 8; b++) {
        var i = t * 8 + b, bit = sh[t][b] === "1";
        var a = t * params.twist + b / 8 * Math.PI * 2;
        var r = ringR * (bit ? 1.28 : 0.62);
        var lift = bit ? Math.sin(a * 3 + t) * 0.08 : 0;
        nodes.push({ i: i, p: [cx + lift, cy + Math.cos(a) * r, cz + Math.sin(a) * r], bit: bit, shot: t, region: reg, base: BASE[gen.g.substr((i >> 1) * 2, 2)] });
      }
    }
    var edges = [];
    for (t = 0; t < 16; t++) {
      for (b = 0; b < 8; b++) {
        var i0 = t * 8 + b, i1 = t * 8 + ((b + 1) % 8);
        edges.push([i0, i1, nodes[i0].bit && nodes[i1].bit ? "ring" : "hair"]);
        edges.push([i0, -1 - t, nodes[i0].bit ? "spoke" : "hair"]);
        if (t < 15 && b % 2 === 0) {
          var j = (t + 1) * 8 + b;
          if (nodes[i0].base === nodes[j].base) edges.push([i0, j, "signal"]);
        }
      }
    }
    return (gen._morph = { params: params, nodes: nodes, edges: edges, centers: centers });
  }

  /* ── URL state ── */
  function readHash() {
    var o = {};
    location.hash.replace(/^#/, "").split("&").forEach(function (kv) { if (!kv) return; var p = kv.split("="); o[p[0]] = decodeURIComponent(p[1] || ""); });
    return o;
  }
  function writeHash(o) {
    var s = Object.keys(o).filter(function (k) { return o[k] !== undefined && o[k] !== null && o[k] !== ""; })
      .map(function (k) { return k + "=" + encodeURIComponent(o[k]); }).join("&");
    history.replaceState(null, "", "#" + s);
  }

  var genomes = { g0: D.genomes.g0 };
  if (D.genomes.g1) { genomes.g1 = D.genomes.g1; genomes.sim = simulate("PREVIEW-01", D.genomes.g1.circuit.K); } // absent in production-trimmed data

  function short(h, n) { n = n || 6; return h ? h.slice(0, n) + "…" + h.slice(-n) : "—"; }
  /* motion: "auto" follows the system setting; "on"/"off" is the visitor's override, remembered in localStorage */
  var MOTION_KEY = "awzf-motion";
  function systemReduced() { return !!(root.matchMedia && root.matchMedia("(prefers-reduced-motion: reduce)").matches); }
  function motionPref() { try { var v = root.localStorage && root.localStorage.getItem(MOTION_KEY); return v === "on" || v === "off" ? v : "auto"; } catch (e) { return "auto"; } }
  function reducedMotion() { var p = motionPref(); return p === "on" ? false : p === "off" ? true : systemReduced(); }
  function applyMotionClass() {
    var d = root.document && root.document.documentElement; if (!d || !d.classList) return;
    var p = motionPref(); d.classList.toggle("motion-on", p === "on"); d.classList.toggle("motion-off", p === "off");
  }
  // Production build: headers carry the About (info) button only. The settings gear is dev-build only.
  function gearSVG() {
    var d = "", n = 8, R = 10.5, r = 7.6, w = 0.36;
    for (var k = 0; k < n; k++) {
      var a = k * 2 * Math.PI / n, pts = [[R, a - w / 2], [R, a + w / 2], [r, a + w * 1.15], [r, a + 2 * Math.PI / n - w * 1.15]];
      pts.forEach(function (p, j) { d += (k === 0 && j === 0 ? "M" : "L") + (12 + p[0] * Math.cos(p[1])).toFixed(2) + " " + (12 + p[0] * Math.sin(p[1])).toFixed(2); });
    }
    return '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path d="' + d + 'Z" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/><circle cx="12" cy="12" r="3.2" fill="none" stroke="currentColor" stroke-width="1.5"/></svg>';
  }
  function mountHeaderTools() {
    var doc = root.document; if (!doc || !doc.querySelector) return;
    var bar = doc.querySelector(".bar"); if (!bar || bar.querySelector(".header-tools")) return;
    var here = (root.location && root.location.pathname.split("/").pop()) || "index.html";
    var info = doc.createElement("a"); info.className = "about-info";
    var current = readHash().g, specimen = genomes[current] ? current : "g0";
    info.href = "about.html" + (here === "about.html" ? "" : "?from=" + encodeURIComponent(here + (root.location.hash || ""))) + "#g=" + specimen;
    info.title = "About AWZF"; info.setAttribute("aria-label", "About AWZF");
    if (here === "about.html") info.setAttribute("aria-current", "page");
    info.innerHTML = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.5"/><path d="M12 10.5v6M12 7.5v.2" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></svg>';
    var tools = doc.createElement("div"); tools.className = "header-tools"; tools.appendChild(info);
    var sp = bar.querySelector(".spacer");
    if (sp && sp.nextSibling) bar.insertBefore(tools, sp.nextSibling); else bar.appendChild(tools);
  }
  applyMotionClass(); mountHeaderTools();

  root.AWZF = {
    data: D, genomes: genomes, BASE: BASE, BASE_HEX: BASE_HEX, BASE_CSS: BASE_CSS,
    REGION_CSS: REGION_CSS, REGION_HEX: REGION_HEX, MORPH_RULE: MORPH_RULE,
    decode: decode, region: region, locus: locus, bases: bases, tetrads: tetrads, baseCounts: baseCounts, qubitOnes: qubitOnes,
    prepared: prepared, illustrativeOrder: illustrativeOrder, compare: compare, afShare: afShare,
    simulate: simulate, morphology: morphology, lensAnchors: function () { return null; }, rng: rng,
    readHash: readHash, writeHash: writeHash, short: short, reducedMotion: reducedMotion, motionPref: motionPref, systemReduced: systemReduced, applyMotionClass: applyMotionClass, MOTION_KEY: MOTION_KEY,
  };
  if (root.AWZFCoreExtensions) Object.assign(root.AWZF, root.AWZFCoreExtensions);
})(window);
