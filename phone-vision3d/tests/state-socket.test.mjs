import test from "node:test";
import assert from "node:assert/strict";
import {openState,connectionProblem} from "../www/assets/state-socket.mjs";

const b64=value=>Buffer.from(value).toString("base64");
const listen=socket=>{
  const seen=[];
  socket.onopen=()=>seen.push("open");
  socket.onmessage=e=>seen.push(typeof e.data==="string"?e.data:[...new Uint8Array(e.data)].join());
  socket.onclose=e=>seen.push(`close ${e.reason}`);
  return seen;
};

test("설치된 앱은 웹 소켓 대신 안드로이드 연결로 주행 데이터를 받는다",()=>{
  const calls=[];
  globalThis.CarrotNative={
    stateOpen(...args){ calls.push(["open",...args]); return true; },
    stateClose(id){ calls.push(["close",id]); },
  };
  const first=openState("192.168.0.10",7000,["carState","modelV2"]), a=listen(first);
  const second=openState("192.168.0.10",7000,["carState"]), b=listen(second);
  const [id,other]=calls.map(c=>c[1]);
  assert.notEqual(id,other);
  assert.match(id,/^[a-z0-9-]{4,40}$/);
  assert.deepEqual(calls[0].slice(2),["192.168.0.10","carState,modelV2"]);
  assert.equal(first.readyState,0);

  __cvState(id,[["open"],["text",b64('{"mode":"당근"}')],["frame",b64([1,2,255])]]);
  assert.equal(first.readyState,1);
  assert.deepEqual(a,["open",'{"mode":"당근"}',"1,2,255"]);
  assert.deepEqual(b,[]);

  __cvState(id,[["close","closed"],["frame",b64([9])]]);
  __cvState(id,[["close","closed"]]);
  assert.deepEqual(a.slice(3),["close closed"]);
  assert.equal(first.readyState,3);

  second.close();
  second.close();
  __cvState(other,[["open"],["frame",b64([1])]]);
  assert.deepEqual(b,[]);
  assert.deepEqual(calls.slice(2),[["close",other]]);
  delete globalThis.CarrotNative;
});

test("손상된 데이터 하나가 뒤의 데이터를 막지 않는다",()=>{
  const error=console.error;
  console.error=()=>{};
  globalThis.CarrotNative={stateOpen:()=>true,stateClose(){}};
  const socket=openState("192.168.0.10",7000,["carState"]), seen=listen(socket);
  __cvState(socket.id,[["open"],["frame","%%%"],["frame",b64([3])]]);
  assert.deepEqual(seen,["open","3"]);
  socket.close();
  delete globalThis.CarrotNative;
  console.error=error;
});

test("연결을 시작하지 못하면 다시 시도할 수 있게 닫힘을 알린다",async()=>{
  for (const stateOpen of [()=>false,()=>{ throw Error("bridge"); }]) {
    globalThis.CarrotNative={stateOpen,stateClose(){}};
    const seen=listen(openState("192.168.0.10",7000,["carState"]));
    assert.deepEqual(seen,[]);
    await new Promise(resolve=>setTimeout(resolve,5));
    assert.deepEqual(seen,["close closed"]);
  }
  delete globalThis.CarrotNative;
});

test("브라우저와 이전 앱에서는 기존 웹 소켓 주소를 그대로 쓴다",()=>{
  const before=globalThis.WebSocket;
  globalThis.WebSocket=class { constructor(url){ this.url=url; } };
  assert.equal(openState("192.168.0.10",7000,["carState","modelV2"]).url,
    "ws://192.168.0.10:7000/ws/compact_state?services=carState%2CmodelV2");
  globalThis.WebSocket=before;
});

test("연결 실패 이유를 사용자가 할 일로 알린다",()=>{
  assert.match(connectionProblem("unreachable"),/핫스팟/);
  assert.match(connectionProblem("refused"),/당근웹이 꺼져/);
  assert.match(connectionProblem("http-403"),/화면에 나온 IP/);
  assert.match(connectionProblem("http-503"),/503/);
  assert.match(connectionProblem("protocol"),/IP를 확인/);
  for (const reason of ["closed","",undefined]) assert.equal(connectionProblem(reason),"");
});
