/* Derived layout only: 64 AWZF-4 units, two canonical bit addresses each. */
(function(root){
 "use strict";
 function layout(g){
  var A=root.AWZF;
  return A.bases(g).map(function(base,j){
   var shot=j>>2,row=j%4,c=[(shot-7.5)*.68,(1.5-row)*.95,0];
   return {base:base,bits:g.g.substr(j*2,2),index:j,shot:shot,center:c,loci:[j*2,j*2+1],positions:[[c[0]-.115,c[1],0],[c[0]+.115,c[1],0]]};
  });
 }
 root.AWZFBasePairs={version:'awzf-base-pairs/0.1',layout:layout};
})(window);
