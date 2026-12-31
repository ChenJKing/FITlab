import {readFileSync,writeFileSync} from 'node:fs';
const src=name=>readFileSync(new URL('./src/'+name,import.meta.url),'utf8');
const html=src('index.html').replace('/*CSS*/',()=>src('style.css')).replace('/*ENGINE*/',()=>src('fit.js')).replace('/*UI*/',()=>src('ui.js'));
writeFileSync(new URL('./FITlab.html',import.meta.url),html);
