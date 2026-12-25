import {getCatalog} from '../catalog.js';
import {numberPlaylist,sectionPairs,rangePlaylist} from '../numbers.js';
const plans={numbers:numberPlaylist(1,100)};
for(const lang of ['ml','fr']){
 const c=getCatalog(lang);
 const sections={script:c.scriptItems,phonetics:c.soundTopics.flatMap(t=>t.examples.map(x=>c.allItems.find(i=>i.kind==='word'&&i.ml===x))),words:[...c.words,...c.phrases],grammar:c.grammarItems,constructions:c.constructionItems};
 for(const [name,items] of Object.entries(sections))plans[lang+'-'+name]=rangePlaylist(sectionPairs(items),1,items.length);
}
console.log(JSON.stringify(plans))
