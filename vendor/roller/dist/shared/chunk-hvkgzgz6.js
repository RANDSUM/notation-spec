import{r}from"./chunk-wxppkykx.js";import{n}from"./chunk-a3bw5ber.js";var m=n.dice;function I(e){let t=e.reduce((i,o)=>i+o,0);if(t>m)throw new r(`the roll asks for ${t} dice across its pools and repeats, over the maximum of ${m}`,{path:"quantity",value:t})}function W(e,t){if(!Number.isInteger(e))throw new r(`${t} must be an integer, received: ${e}`,{path:t,value:e})}function z(e,t,i,o){if(e<t||e>i)throw new r(`${o} must be between ${t} and ${i}, received: ${e}`,{path:o,value:e})}function V(e,t){if(e<0)throw new r(`${t} must be non-negative, received: ${e}`,{path:t,value:e})}function G(e,t){if(!Number.isFinite(e))throw new r(`${t} must be a finite number, received: ${e}`,{path:t,value:e})}
export{m,I,W,z,V,G};

//# debugId=8DE43BCC87B824F964756E2164756E21
