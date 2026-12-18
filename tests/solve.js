export function deduce(clues){
 const answers=[]
 for(let i=0;i<216;i++){
  const guess=[i%6,Math.floor(i/6)%6,Math.floor(i/36)]
  if(clues.every(c=>{
    if(c.kind==='exclude')return !c.vals.includes(guess[c.k])
    const [a,b]=c.options.map(([k,v])=>guess[k]===v)
    if(c.kind==='same')return a===b
    if(c.kind==='implies')return !a||b
    if(c.kind==='conflict')return !a||!b
    throw Error('Invalid clue type')
  }))answers.push(guess)
 }
 return answers
}
