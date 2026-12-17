/* Artistic studies only. Canonical readings and awzf-morph/0.1 stay untouched.
   128 addressable loci, 16 tetrad modules. Decoration is rendering geometry,
   never additional measured data. No random or time-dependent shape inputs.
   Production subset: original + lattice + organism (later studies unpublished). */
(function (root) {
  "use strict";
  var A = root.AWZF;
  var VERSION = "awzf-study/0.1";
  var names = { original: "Original", lattice: "Spectral lattice", organism: "Computational organism" };
  function build(gen, kind) {
    if (!names[kind] || kind === "original") return A.morphology(gen);
    var bytes = gen.shots.map(function(s) { return parseInt(s, 2); });
    var bases = A.bases(gen), nodes = [], centers = [], edges = [];
    var phase = bytes[0] / 255 * Math.PI * 2;
    for (var t = 0; t < 16; t++) {
      var u = t / 15, density = gen.shots[t].split("1").length - 1;
      var bend = Math.sin(u * Math.PI * 1.4 + phase);
      var cx = (t - 7.5) * .58, cy = bend * .7, cz = Math.cos(u * Math.PI + phase) * .45;
      if (kind === "organism") { cx = Math.sin(u * Math.PI * 1.3 + phase) * .65; cy = (u - .5) * 9; cz = bend * .6; }
      centers.push([cx, cy, cz]);
      for (var b = 0; b < 8; b++) {
        var i = t * 8 + b, lc = A.locus(gen, i), base = "AWZF".indexOf(bases[i >> 1]);
        var angle = b / 8 * Math.PI * 2 + t * (.13 + bytes[7] / 255 * .18);
        var radius = .65 + density / 8 * .6 + base * .09;
        var p;
        if (kind === "lattice") p = [cx + (b % 2 ? .18 : -.18), cy + Math.cos(angle) * radius, cz + Math.sin(angle) * radius];
        if (kind === "organism") {
          radius *= .4 + Math.pow(Math.sin(u * Math.PI), 1.3) * 1.9;
          p = [cx + Math.cos(angle) * radius, cy + Math.sin(angle * 2) * .23, cz + Math.sin(angle) * radius * .65];
        }
        nodes.push({i:i, p:p, bit:lc.bit === "1", shot:t, region:lc.region, base:lc.base});
        edges.push([i, t * 8 + (b + 1) % 8, "ring"]);
        edges.push([i, -1 - t, "spoke"]);
        if (t < 15) edges.push([i, i + 8, "signal"]);
      }
    }
    return {params:{rule:VERSION + "/" + kind}, nodes:nodes, centers:centers, edges:edges};
  }
  root.AWZFStudies = {version:VERSION, names:names, build:build};
})(window);
