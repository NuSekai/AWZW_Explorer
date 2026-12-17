/* awzf-inheritance-motion/0.1: visual sequencing, not measurement timing.
   Canonical locus address determines tetrad beat and intra-beat offset.
   Pure sampling: pause by holding the scene's own clock, not wall time. */
(function(root) {
  "use strict";
  var STEP=.32, CYCLE=16*STEP, DURATION=.46;
  function sample(locus, seconds, reduced) {
    if(reduced) return {active:true,progress:1,intensity:1};
    var onset=(locus>>3)*STEP+(locus&7)*.018;
    var age=((seconds-onset)%CYCLE+CYCLE)%CYCLE;
    if(age>=DURATION) return {active:false,progress:0,intensity:0};
    var p=age/DURATION;
    return {active:true,progress:p,intensity:Math.sin(Math.PI*p)};
  }
  root.AWZFInheritanceMotion={version:"awzf-inheritance-motion/0.1",step:STEP,cycle:CYCLE,sample:sample};
})(typeof window!=="undefined"?window:globalThis);
