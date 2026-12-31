// An optional local build replaces the empty selection with existing catalog IDs.
export const selection={};
export function pilotWords(language,words,paths=selection){
  const pool=new Map(words.map(w=>[w.id,w]));
  const ids=paths[language]??[...pool.keys()].slice(0,50);
  if(!Array.isArray(ids)||ids.length!==50||new Set(ids).size!==50||ids.some(id=>!pool.has(id)))
    throw Error('The guided pilot requires 50 distinct words from this course.');
  return ids.map(id=>pool.get(id));
}
export function guidedScreen({words,progress,esc,ml,playButton}){
  const index=Math.max(0,words.findIndex(w=>w.id===progress.guide?.id));
  const item=words[index],unit=Math.floor(index/5);
  const button=(action,label)=>`<button class="button secondary" data-guide="${action}">${label}</button>`;
  const covered=words.filter(w=>progress.items[w.id]).length;
  const due=words.filter(w=>progress.items[w.id]?.due<=Date.now());
  const reveal=progress.guide?.id===item.id&&progress.guide.reveal;
  return `<div class="page-heading"><div><p class="eyebrow">GUIDED PRACTICE · PILOT</p>
    <h1>Five words at a time</h1><p>${covered} of 50 practised · ${due.length} due for review</p>
    <a href="#learn">Pause and explore</a></div></div>
    <section class="panel guide">
      <label>Jump to unit <select id="guide-unit">${Array.from({length:10},(_,i)=>
        `<option value="${5*i}" ${unit===i?'selected':''}>${i+1} · ${esc(words[5*i].ml)}</option>`).join('')}</select></label>
      ${due.length&&!progress.guide?.resume?button('due','Review one due word'):''}
      <p>Unit ${unit+1} of 10 · Word ${index%5+1} of 5</p>
      <progress max="50" value="${covered}" aria-label="Words practised"></progress>
      <h2>${ml(item.ml)}</h2>${playButton(item)}
      ${reveal?`<p>${esc(item.roman)}</p><h3>${esc(item.meaning)}</h3>
      <p>Did you recall the meaning before revealing it?</p>
      <div class="button-row">${button('miss','Practise again')}${button('hit','I remembered')}</div>`:
       `<p>Try to recall the meaning, then check your answer.</p>${button('show','Show meaning')}`}
      <div class="button-row">${index?button('back','Back'):''}${index<49?button('skip','Skip'):''}
      <a href="#item/${item.id}">Explore word</a></div>
      <p>Rating saves your answer and advances to the next word. Skipping leaves your score unchanged.</p>
    </section>`;
}
