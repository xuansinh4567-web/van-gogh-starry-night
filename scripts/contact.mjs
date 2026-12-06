import sharp from 'sharp'; import fs from 'node:fs';
const dir='source/commons'; const files=fs.readdirSync(dir);
const tiles=await Promise.all(files.map(async f=>({input:await sharp(`${dir}/${f}`).resize(300,220,{fit:'contain',background:'#000'}).toBuffer()})));
const cols=4; await sharp({create:{width:300*cols,height:220*Math.ceil(files.length/cols),channels:3,background:'#111'}})
 .composite(tiles.map((t,i)=>({...t,left:(i%cols)*300,top:Math.floor(i/cols)*220}))).jpeg().toFile(process.argv[2]);
console.log(files.join(', '));
