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

// Lesson + item disambiguates words reused in more than one lesson.
export function courseSteps(lessons){
  return lessons.flatMap((lesson,unit)=>lesson.items.map((item,offset)=>({lesson,unit,item,offset})));
}
export function stepIndex(steps,position){
  return steps.findIndex(s=>s.lesson.id===position?.lesson&&s.item.id===position.id);
}
export function bookmark(step,reveal=false,resume){
  return {lesson:step.lesson.id,id:step.item.id,reveal,...(resume?{resume:bookmark(resume)}:{})};
}
export function pathScreen({steps,lessons,index,progress,due,card,clips,esc,ml,playButton}){
  const {lesson,item,unit,offset}=steps[index];
  const state=progress.path;
  const review=stepIndex(steps,state?.resume)>=0;
  const show=state?.id===item.id&&state.reveal;
  const button=(key,text)=>`<button class="button secondary" data-path="${key}">${text}</button>`;
  const covered=lesson.items.filter(i=>progress.items[i.id]).length;
  return `<div class="page-heading"><div><p class="eyebrow">GUIDED COURSE · ${review?'REVIEW':'LESSON '+(unit+1)+' OF '+lessons.length}</p>
    <h1>${esc(lesson.title)}</h1><a href="#learn">Pause and explore</a></div></div>
    <section class="panel guide">
    ${review?'':checkpointPanel(lessons,progress,esc)}
    <label>Go to lesson <select id="path-lesson">${lessons.map((l,i)=>
      `<option value="${i}" ${unit===i?'selected':''}>${i+1} · ${esc(l.title)}</option>`).join('')}</select></label>
    <p>Card ${offset+1} of ${lesson.items.length} · ${covered} practised</p>
    <progress max="${lesson.items.length}" value="${covered}" aria-label="Cards practised in lesson"></progress>
    ${review?'<p>After this review, continue with '+esc(state.resume.lesson===lesson.id?'this lesson':steps[stepIndex(steps,state.resume)].lesson.title)+'.</p>':''}
    ${review?button('resume','Return to course'):due.length?button('due','Review one · '+due.length+' due'):''}
    <h2>${card?esc(card.question):ml(item.ml)}</h2>
    ${!card||show?playButton(item)+clips.map((c,i)=>button('clip-'+i,'Course audio · '+esc(c.gender))).join(''):''}
    ${show?`<h3>${card?ml(item.ml)+' · ':''}${esc(item.meaning)}</h3><p>${esc(item.roman||'')}</p>
      ${card?'<p>'+esc(card.hint)+'</p>':''}
      <div class="button-row">${button('miss','Practise again')}${button('hit','I remembered')}</div>`:
      `<p>${card?'Recall the answer.':'Recall the sound or meaning.'}</p>${button('show','Show answer')}`}
    <details><summary>Due reviews · ${state?.manual?'Manual':'Automatic'}</summary>
    <p>Automatic mode adds one overdue card after at least three ratings. You can return to the course without rating it. Manual mode leaves reviews to you.</p>
    ${button('mode',state?.manual?'Turn on automatic reviews':'Switch to manual reviews')}</details>
    <p>Rating saves your recall and advances automatically. Missed cards are due now. Successful reviews spread out over 1, 3, 7, 14 and 30 days.</p>
    <div class="button-row">${!review&&index?button('back','Back'):''}${!review&&index+1<steps.length?button('skip','Skip without rating'):''}
    <button class="text-button" data-checkpoint="${esc(lesson.id)}">Quiz this lesson</button>
    <a href="#lesson/${esc(lesson.id)}">Explore lesson</a></div>
    </section>`;
}

// Count rated course cards only. A review never triggers another review.
export function nextPath(steps,index,progress,now=Date.now()){
  const {manual=false,count=0,resume}=progress.path||{};
  const returning=steps[stepIndex(steps,resume)];
  const next=returning||steps[index+1];
  if(!next)return null;
  if(manual||returning)return {...bookmark(next),manual,count:0};
  const rated=Math.min(count+1,3);
  if(rated===3){
    const avoid=new Set([...progress.recent.slice(-2),next.item.id]);
    let oldest;
    for(const step of steps){
      const {id}=step.item;
      const due=progress.items[id]?.due;
      if(!avoid.has(id)&&due<=now&&(!oldest||due<progress.items[oldest.item.id].due))oldest=step;
    }
    if(oldest)return {...bookmark(oldest,false,next),count:0};
  }
  return {...bookmark(next),count:rated};
}

export function checkpointPanel(lessons,progress,esc){
  const lesson=lessons.find(l=>l.id===progress.checkpoint);
  if(!lesson)return '';
  const best=progress.lessons[lesson.id];
  const covered=lesson.items.filter(i=>progress.items[i.id]).length;
  const status=best===undefined?'Quiz available':(best>=.8?'Passed':'Try again')+' · Best '+Math.floor(best*100)+'%';
  return `<aside class="checkpoint" aria-label="Lesson checkpoint">
    <strong>Checkpoint · ${esc(lesson.title)}</strong>
    <p>${covered} of ${lesson.items.length} practised · ${status}</p>
    <p>Score 80% to complete the lesson. You can also keep going and take the quiz later.</p>
    <div class="button-row"><button class="button secondary" data-checkpoint="${esc(lesson.id)}">${best===undefined?'Take':'Retake'} quiz · ${Math.min(8,lesson.items.length)} questions</button>
    <button class="text-button" data-path="dismiss">Dismiss</button></div></aside>`;
}

// One schedule per item, even when a vocabulary lesson reuses a course word.
export function courseReview(steps,progress,now=Date.now()){
  const unique=new Map(steps.map(({item})=>[item.id,item]));
  const scheduled=[...unique.values()].filter(i=>progress.items[i.id])
    .sort((a,b)=>progress.items[a.id].due-progress.items[b.id].due);
  const due=scheduled.filter(i=>progress.items[i.id].due<=now);
  return {due,batch:due.slice(0,8),next:progress.items[scheduled[due.length]?.id]?.due};
}

export function missedCards(quiz){
  return quiz?.done?quiz.items.filter((item,index)=>quiz.history[index]?.id===item.id&&
    quiz.history[index].correct===false):[];
}
