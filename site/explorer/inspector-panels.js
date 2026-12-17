/* Explorer readings and evidence presentation. Does not change verification results. */
(function(root){
 "use strict";
 var A=root.AWZF;
 function esc(s){return String(s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
 var TABS={overview:"Locus",art:"Art traits",genome:"Genome",circuit:"Circuit",evidence:"Evidence"};
 function tabs(active){return '<div class="inspector-tabs" role="tablist" aria-label="Specimen readings">'+Object.keys(TABS).map(function(k){return '<button role="tab" id="tab-'+k+'" aria-controls="inspector-content" aria-selected="'+(active===k)+'" tabindex="'+(active===k?'0':'-1')+'" data-inspector="'+k+'">'+TABS[k]+'</button>';}).join('')+'</div>';}
 function traitRows(rows){return '<dl class="explorer-traits">'+rows.map(function(r){return '<div><dt>'+esc(r[0])+'</dt><dd>'+esc(r[1])+'</dd></div>';}).join('')+'</dl>';}
 function artTraits(g,study){
  var kind=root.AWZFStudies && root.AWZFStudies.names[study]?study:'original';
  var M=kind==='original'?A.morphology(g):root.AWZFStudies.build(g,kind),c=A.baseCounts(g);
  var dominant=Object.keys(c).sort(function(a,b){return c[b]-c[a]||a.localeCompare(b);})[0];
  var rows=[['Form',kind==='original'?'Tetrad spine':root.AWZFStudies.names[kind]],['Mapping',M.params.rule],['Material',kind==='original'?'Signal pixels / filaments':'Outlined cells / filaments'],['Palette lead',dominant+' · '+c[dominant]+'/64 bases'],['Modules','16 tetrads']];
  if(kind==='loom')rows.push(['Composition','Four interwoven pair strands']);
  if(kind==='radial')rows.push(['Composition','Sixteen concentric tetrad turns']);
  if(kind==='original')rows.push(['Spine twist',(M.params.twist*180/Math.PI).toFixed(1)+'° / tetrad'],['Bend',M.params.bend.toFixed(2)],['Body swell',M.params.swell.toFixed(2)]);
  return rows;
 }
 function art(g,S){return '<span class="t-label">Expression / '+esc(g.name)+'</span><h2 class="panel-title">Art traits</h2><p class="panel-copy">The form and material of this expression. Changing the study changes its artistic reading.</p>'+traitRows(artTraits(g,S.study))+'<button class="btn panel-wide" data-panel-mode="morph">◇ View morphology</button><div class="pane"><h3>Compare expressions</h3><div class="panel-studies">'+Object.keys(root.AWZFStudies.names).map(function(k){return '<button class="btn" data-panel-study="'+k+'" aria-pressed="'+(k===S.study)+'">'+esc(root.AWZFStudies.names[k])+'</button>';}).join('')+'</div></div><p class="panel-copy">Artistic traits describe this rendering. Collection rarity has not been defined.</p>';}
 function genome(g,S){
  var bs=A.bases(g),selected=S.sel==null?-1:S.sel>>1;
  return '<span class="t-label">Canonical → derived</span><h2 class="panel-title">64 base pairs</h2><div class="unit-ladder"><span>128 bits</span><b>→</b><span>64 bases</span><b>→</b><span>16 tetrads</span></div><p class="panel-copy">Two low/high bits make one AWZF-4 base. Four bases make one tetrad (one 8-bit shot).</p><div class="base-key">'+['00','01','10','11'].map(function(bits){var b=A.BASE[bits];return '<span style="color:'+A.BASE_CSS[b]+'">'+bits+' → '+b+'</span>';}).join('')+'</div><div class="base-pair-grid" aria-label="64 AWZF-4 bases in canonical address order">'+bs.map(function(b,i){return '<button class="pair-cell '+(i===selected?'selected':'')+'" style="--base:'+A.BASE_CSS[b]+'" data-panel-locus="'+(i*2)+'" aria-label="Base '+i+': '+g.g.substr(i*2,2)+' '+b+', tetrad '+(i>>2)+'"><b>'+b+'</b><small>'+g.g.substr(i*2,2)+'</small></button>';}).join('')+'</div><p class="panel-copy">Each row is one tetrad. Select a pair to carry its canonical address into the artwork.</p><div class="panel-studies"><button class="btn" data-panel-mode="pairs">Base pairs</button><button class="btn" data-panel-mode="sequence">Sequence</button><button class="btn" data-panel-mode="tetrads">Tetrads</button></div><details><summary>Record metadata</summary>'+traitRows([['Name',g.name],['Generation','G'+g.generation],['Backend',g.simulated?'Browser simulation':g.backend],['Decoder',g.decoder],['Status',g.execution_class]])+'</details>';
 }
 function circuitRows(g){return Array.from({length:8},function(_,q){var p=A.prepared(g,q);return {q:q,gate:p.gate,theta:p.theta,p1:p.p1,ones:A.qubitOnes(g)[q]};});}
 function circuit(g,S){
  var rows=circuitRows(g),qSel=S.sel==null?-1:A.locus(g,S.sel).qubit;
  return '<span class="t-label">Circuit / computed preparation</span><h2 class="panel-title">Eight signal paths</h2><p class="panel-copy">|0⟩ → gate → measurement → c[q]. Gate angles and arrows come from the circuit; bars count the specimen’s shots.</p><div class="circuit-score">'+rows.map(function(r){return '<button class="circuit-track '+(r.q===qSel?'selected':'')+'" data-panel-locus="'+(7-r.q)+'" aria-label="q'+r.q+' '+esc(r.gate)+' prepared probability '+r.p1.toFixed(3)+'"><span>q'+r.q+'</span><span class="zero">0</span><i></i><b>'+ (g.circuit.kind==='H'?'H':'RY')+'</b><i></i><span class="measure">M</span><i></i><span>c'+r.q+'</span></button>';}).join('')+'</div><div class="state-dial-grid">'+rows.map(function(r){var x=32+Math.sin(r.theta)*22,y=32-Math.cos(r.theta)*22;return '<button class="state-dial '+(r.q===qSel?'selected':'')+'" data-panel-locus="'+(7-r.q)+'" aria-label="q'+r.q+' prepared angle '+(r.theta*180/Math.PI).toFixed(1)+' degrees"><span class="dial-label">q'+r.q+' · '+esc(r.gate)+'</span><svg viewBox="0 0 64 64" role="img" aria-label="Computed state arrow"><circle cx="32" cy="32" r="24"/><path d="M32 6V58M6 32H58" class="axis"/><path d="M32 32L'+x.toFixed(2)+' '+y.toFixed(2)+'" class="state-arrow"/><circle cx="'+x.toFixed(2)+'" cy="'+y.toFixed(2)+'" r="3" class="state-tip"/><text x="35" y="8">0</text><text x="35" y="62">1</text></svg><span class="dial-prob">P(1) '+(r.p1*100).toFixed(1)+'%</span><span class="shot-meter"><i style="width:'+(r.ones/16*100)+'%"></i><u style="left:'+(r.p1*100)+'%"></u></span><small>'+r.ones+'/16 '+(g.simulated?'simulated':g.id==='g0'?'published':'observed')+' ones</small></button>';}).join('')+'</div><p class="panel-copy">Arrow = computed preparation, not a measured quantum state. Bar = '+(g.simulated?'simulated':'published')+' sample. Tick = prepared P(1).</p>';
 }
 function evidenceStatus(g,c){
  if(c.check==='hardware' && c.status==='unavailable' && c.basis==='PROVIDER_REPORTED' && g.execution_class==='QPU_PROVIDER_REPORTED')return {kind:'documented',label:'Provider statement',detail:'Statement archived for this job, circuit and output. Signature verification pending; physical execution remains provider-reported.'};
  return {kind:c.status,label:c.check,detail:c.basis.replace(/_/g,' ')};
 }
 function evidence(g){
  if(g.simulated)return '<h2 class="panel-title">Simulation</h2><span class="tag sim">SIMULATED · NO RECORD</span><p class="panel-copy">No hardware execution, provider receipt or chain anchor exists for this preview.</p>';
  var g0=g.id==='g0';
  var intro=g0?'Video-demonstrated replay':'Provider-reported hardware';
  var detail=g0?'Published sorted shots, replay and decoded identity are documented in the genesis evidence. The original provider result JSON is unavailable.':'The archived provider statement names the job, submitted circuit and output. Its signature has not been checked because a verification key is not published.';
  return '<span class="t-label">Evidence / '+esc(g.name)+'</span><h2 class="panel-title">Source record</h2><p class="source-summary">'+(g0?'Published origin record · deterministic replay':'Experiment 001 · provider statement archived')+'</p><details class="source-details"><summary>Evidence details</summary><p class="panel-copy"><b>'+intro+'</b></p><p class="panel-copy">'+detail+'</p></details>'+(g.checks?'<div class="evidence-rows">'+g.checks.map(function(c){var st=evidenceStatus(g,c);return '<div class="evidence-row '+st.kind+'" title="Raw status: '+esc(c.status)+' · '+esc(st.detail)+'"><span>'+(st.kind==='verified'?'■':st.kind==='documented'?'◇':'□')+'</span><b>'+esc(st.label)+'</b><small>'+(st.kind==='documented'?'Documented · details above':esc(st.detail))+'</small></div>';}).join('')+'</div>':'')+'<a class="btn panel-wide" href="'+esc(g.anchor.explorer)+'" target="_blank" rel="noopener">Open chain anchor ↗</a><a class="btn panel-wide" href="https://awzfcto.fun/provenance.html">Evidence & verification ↗</a><details><summary>Canonical status</summary>'+traitRows([['Execution class',g.execution_class],['Commitment',g.commitment]])+'</details>';

 }
 function render(tab,g,S){return tab==='art'?art(g,S):tab==='genome'?genome(g,S):tab==='circuit'?circuit(g,S):tab==='evidence'?evidence(g):'';}
  function explorerSummaryHTML(g) {
    var cnt = A.baseCounts(g), ones = A.qubitOnes(g), html = "";
    html += '<div class="head"><span class="t-label">Genome</span><span class="t-label">' + (g.simulated ? '<span class="tag sim">sim</span>' : '<span class="tag canon">record</span>') + "</span></div>";
    html += '<span class="t-big">' + g.name + '</span> <span class="t-pixel rd">' + g.ticker + "</span>";
    html += '<div class="pane" style="margin-top:12px"><h3>Base mix <span class="idx">awzf4-v1</span></h3><div class="legend">' +
      ["A", "W", "Z", "F"].map(function (b) { return '<span><i style="background:' + A.BASE_CSS[b] + '"></i>' + b + " " + cnt[b] + "</span>"; }).join("") +
      '</div><div class="meter" title="A+F share"><i style="width:' + (A.afShare(g) * 100).toFixed(1) + '%"></i><u style="left:50%"></u></div><p class="dm" style="font-size:10px;margin:6px 0 0">A+F share ' + (A.afShare(g) * 100).toFixed(1) + "% · coin-flip expectation 50% (red tick)</p></div>";
    html += '<div class="pane"><h3>Qubits <span class="idx">ones / 16 · prepared P(1)</span></h3>' + ones.map(function (n, q) {
      var pr = A.prepared(g, q);
      return '<div style="display:grid;grid-template-columns:26px 1fr 64px;gap:8px;align-items:center;font-size:10px;margin:3px 0"><span class="dm">q' + q + '</span><div class="meter"><i style="width:' + (n / 16 * 100) + '%"></i><u style="left:' + (pr.p1 * 100) + '%"></u></div><span>' + String(n).padStart(2, " ") + " · " + pr.p1.toFixed(2) + "</span></div>";
    }).join("") + '<p class="dm" style="font-size:10px;margin:6px 0 0">Bar = measured share. Red tick = odds the circuit prepared.</p></div>';
    html += '<div class="pane"><h3>Select a locus</h3><p class="dm" style="margin:0;font-size:11px">Click any node, or use the arrow keys. Every view keeps canonical addresses 0–127.</p></div>';
    return html;
  }
 root.AWZFInspector={tabs:tabs,names:TABS,render:render,summaryHTML:explorerSummaryHTML,artTraits:artTraits,circuitRows:circuitRows,evidenceStatus:evidenceStatus};
})(window);
