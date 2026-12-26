import {collection,recordingJobs} from '../recording-plan.js';
import {getCatalog} from '../catalog.js';

const group=collection(getCatalog('ml'),'ml','phonetics');
export const jobs=recordingJobs(group);
