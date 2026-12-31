import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
const src=name=>readFileSync(new URL('./src/'+name,import.meta.url),'utf8');
const html=src('index.html').replace('/*CSS*/',()=>src('style.css')).replace('/*ENGINE*/',()=>src('fit.js')).replace('/*LANG*/',()=>src('i18n.js')).replace('/*UI*/',()=>src('ui.js'));
writeFileSync(new URL('./FITlab.html',import.meta.url),html);
const docs=new URL('./docs/',import.meta.url);
mkdirSync(docs,{recursive:true});
writeFileSync(new URL('index.html',docs),html);
writeFileSync(new URL('.nojekyll',docs),'');
