import{r}from"./chunk-g2pz8hqq.js";import{o}from"./chunk-sst2295b.js";var y=o.dice;function P(e){let t=e.reduce((i,n)=>i+n,0);if(t>y)throw new r(`the roll asks for ${t} dice across its pools and repeats, over the maximum of ${y}`,{path:"quantity",value:t})}function W(e,t){if(!Number.isInteger(e))throw new r(`${t} must be an integer, received: ${e}`,{path:t,value:e})}function V(e,t,i,n){if(e<t||e>i)throw new r(`${n} must be between ${t} and ${i}, received: ${e}`,{path:n,value:e})}function U(e,t){if(e<0)throw new r(`${t} must be non-negative, received: ${e}`,{path:t,value:e})}function H(e,t){if(!Number.isFinite(e))throw new r(`${t} must be a finite number, received: ${e}`,{path:t,value:e})}
export{y,P,W,V,U,H};

//# debugId=81D75AC42609FE4164756E2164756E21
