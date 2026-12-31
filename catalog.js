import {LANGUAGES,getCatalog as builtin} from './builtin-catalog.js';
import {activeCourse} from './course-state.js';
export {LANGUAGES};
export function getCatalog(language){
  if(!Object.hasOwn(LANGUAGES,language))throw Error('Unknown learning language');
  return activeCourse?.courses[language]??builtin(language);
}
export function selectedLanguage(){try{const value=localStorage.getItem('bhaasa.language');return Object.hasOwn(LANGUAGES,value)?value:'ml';}catch{return 'ml';}}
export const language=selectedLanguage(),catalog=getCatalog(language),languageInfo=LANGUAGES[language];
