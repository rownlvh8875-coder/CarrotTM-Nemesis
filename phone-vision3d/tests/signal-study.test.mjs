
import test from 'node:test';
import assert from 'node:assert/strict';
import {gzipSync} from 'node:zlib';
import {candidate} from '../www/assets/signal-study.mjs';
import {review} from '../www/assets/signal-review.mjs';
function check(...spots){
  const pixels=new Uint8ClampedArray(320*100*4);
  for(const [x,y,...rgb] of spots)for(let i=0;i<4;i++) for(let j=0;j<4;j++)
    pixels.set(rgb,4*((y+i)*320+x+j));
  return candidate(pixels,320,100);
}
const red=[225,81,55], amber=[245,214,21],green=[45,220,162];
test("aligned pairs produce a colour candidate",()=>{
  for(const [rgb,name] of [[red,"red"],[amber,"amber"],[green,"green"]])
    assert.equal(check([135,35,...rgb],[181,36,...rgb]),name);
});
test("isolated, white, vertical and conflicting lights are inconclusive",()=>{
  for(const list of [[],[[130,30,...red]],[[130,30,...red],[130,74,...red]],
    [[125,44,...red],[167,44,...green]],[[125,44,240,240,240],[167,44,250,250,250]],
    [[125,44,...red],[167,44,...red],[125,76,...green],[167,76,...green]]])
    assert.equal(check(...list),null);
});
test("local review counts only signal photos, uncompressed and gzipped",async()=>{
  const s=[{service:'other'},...['red','amber',null,'green'].map(decoded=>({service:"signalPicture",decoded}))].map(x=>JSON.stringify(x)).join("\n");
  for(const raw of [s,gzipSync(s)])
    assert.deepEqual(await review(new Blob([raw]),v=>v),{red:1,amber:1,green:1,unknown:1,photos:4});
});
test("bad gzip and excess photo counts are rejected",async()=>{
  await assert.rejects(review(new Blob([new Uint8Array([31,139,5])])));
  await assert.rejects(review(new Blob(['{"service":"signalPicture"}\n'.repeat(501)]),()=>null));
});

test("amber with a red component 51 levels stronger is retained",()=>{
  assert.equal(check([133,44,255,204,0],[169,44,255,204,0]),"amber");
});
