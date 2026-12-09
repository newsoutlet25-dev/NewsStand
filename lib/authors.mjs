import {absoluteUrl} from './site.js';
import {sections} from './sections.js';

export const authors = [
  {slug:'rashed-alabdullah', name:'راشد العبدالله', categories:['local']},
  {slug:'mansour-alomari', name:'منصور العمري', categories:['politics']},
  {slug:'bassam-alruwaili', name:'بسام الرويلي', categories:['sport']},
  {slug:'layla', name:'ليلى', categories:['economy','culture','entertainment']},
  {slug:'dana', name:'دانة', categories:['variety','travel']}
].map(writer => ({
  ...writer,
  path: '/authors/' + writer.slug,
  topics: writer.categories.map(category => sections[category])
}));

export function authorFor(category) {
  return authors.find(writer => writer.categories.includes(category));
}

export function authorProfile(writer) {
  const url = absoluteUrl(writer.path);
  return {'@type':'Person','@id':url+'#person',name:writer.name,url,knowsAbout:writer.topics};
}
