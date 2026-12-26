import{n}from"./chunk-jx0hbkp3.js";import{o}from"./chunk-01hx3e19.js";var y=o.dice;function P(e){let t=e.reduce((r,i)=>r+i,0);if(t>y)throw new n(`the roll asks for ${t} dice across its pools and repeats, over the maximum of ${y}`,{path:"quantity",value:t})}function z(e,t){if(!Number.isInteger(e))throw new n(`${t} must be an integer, received: ${e}`,{path:t,value:e})}function V(e,t,r,i){if(e<t||e>r)throw new n(`${i} must be between ${t} and ${r}, received: ${e}`,{path:i,value:e})}function U(e,t){if(e<0)throw new n(`${t} must be non-negative, received: ${e}`,{path:t,value:e})}function H(e,t){if(!Number.isFinite(e))throw new n(`${t} must be a finite number, received: ${e}`,{path:t,value:e})}
export{y,P,z,V,U,H};

//# debugId=7C7CE888A425589464756E2164756E21
