export function initialDemoChoice(saved:string|null,returning=false){
 return saved==="true"?true:saved==="false"?false:!returning;
}
