// Detect sustained gaps between voiced 10 ms frames, with times in seconds.
export function detect(samples,rate,{gap=1.2,db=-40,pad=.1}={}){
  if(!(gap>0&&pad>=0&&db<0&&rate>0))throw Error('Check pause, threshold and padding.');
  const size=Math.max(1,Math.round(rate/100)),power=10**(db/10),ranges=[];
  let last;
  for(let i=0;i<samples.length;i+=size){
    let sum=0;
    const end=Math.min(samples.length,i+size);
    for(let j=i;j<end;j++)sum+=samples[j]**2;
    if(sum<(end-i)*power)continue;
    if(!last||i-last.end>=Math.round(rate*gap)){
      last={start:i,end};ranges.push(last);
    }else last.end=end;
  }
  const margin=Math.min(gap/2,pad);
  return ranges.map(({start,end})=>({start:Math.max(0,start-Math.floor(margin*rate))/rate,end:Math.min(samples.length,end+Math.floor(margin*rate))/rate}));
}
export function validate(parts,duration,count){
  if(parts.length!==count)throw Error('Expected '+count+' segments. Correct the count before saving.');
  const seen=new Set();
  for(const [i,p] of parts.entries()){
    if(!(p.start>=0&&p.end<=(p.length??duration)&&p.end-p.start>=.03&&(!i||p.file||p.start>=parts[i-1].end)))throw Error('Check boundaries at segment '+(i+1)+'. Avoid overlap and empty segments.');
    if(!Number.isInteger(p.entry)||p.entry<0||p.entry>=count||seen.has(p.entry))throw Error('Assign every entry exactly once.');
    seen.add(p.entry);
  }
}
