import asyncio
import pathlib
import struct
import sys
from urllib.parse import parse_qs, urlsplit

from websockets.asyncio.server import serve
from websockets.exceptions import ConnectionClosed
from nav_fixture import nav_record

ROOT = pathlib.Path(__file__).resolve().parents[1]
p = lambda fmt, *v: struct.pack('<'+fmt, *v)
def vec(fmt, v): return p('H',len(v))+p(fmt*len(v),*v)
def xyz(y): return vec('H',[152,1152])+vec('h',y)+vec('h',[0,0])
def rec(service, data): return b'CVS1'+p('BBH',service,0,1)+data
def packet(model, kph=None, radar=False, limit=None):
    frames=[rec(9,model)]
    if kph is not None: frames.append(rec(1,p('fff',kph/3.6,0,kph/3.6)))
    if limit is not None: frames.append(rec(5,p('ii',1,limit)))
    if radar: frames.append(rec(13,p('10fBB',37.,-1.25,0,0,0,0,0,0,0,0,0,1)))
    return b'CVB1'+p('H',len(frames))+b''.join(p('I',len(f))+f for f in frames)

def model(y, frame=1):
    return (p('II',frame,frame)+xyz(y)+vec('h',[1400])+p('B',2)+xyz([-1750,-1750])+xyz([1750,1750])
        +vec('f',[.9,.9])+p('B',0)+vec('f',[])+p('Bf',1,.85)+vec('H',[3152])+vec('f',[.75])+vec('f',[10]))

BASE = {'modelV2', 'carState', 'radarState', 'carrotMan'}
SURVEY = {'selfdriveState', 'gpsLocationExternal', 'longitudinalPlan', 'livePose'}

async def run(nav_supported, legacy=False):
    refusals = 0
    def negotiate(connection, request):
        nonlocal refusals
        services = set(parse_qs(urlsplit(request.path).query)['services'][0].split(','))
        if legacy and services == BASE | SURVEY:
            refusals += 1
            return connection.respond(404, 'unknown compact state services: livePose')
    session=0
    nav_sessions=0
    async def handler(ws):
        nonlocal session, nav_sessions
        addr=urlsplit(ws.request.path)
        assert addr.path=='/ws/compact_state'
        services=set(parse_qs(addr.query)['services'][0].split(','))
        if services=={'carrotNavi'}:
            nav_sessions+=1
            if nav_supported:
                await ws.send(nav_record())
                await ws.wait_closed()
            else:
                await ws.close(code=1008,reason='unknown optional service')
            return
        assert services == (BASE if legacy else BASE | SURVEY)
        session+=1
        await ws.send('{"hello":"compact-state"}')
        if session==1:
            # The recorder also retains an original batch that the parser must reject.
            await ws.send(b"CVB1" + p("HI",1,0xffffffff))
            await ws.send(packet(model([-1000,1000]),54,True,80))
            await asyncio.sleep(2.4)
            await ws.send(rec(9,model([1500,1000])))
            await asyncio.sleep(.4)
            await ws.close()
        else:
            await ws.send(packet(model([-200,300]),72))
            await asyncio.sleep(.12)
            for frame_id in range(2, 6):
                await ws.send(packet(model([-200,300], frame_id), 0))
                await asyncio.sleep(.12)
            # A distinct speed marks arrival of all the repeated stopped frames before teardown.
            await ws.send(packet(model([-200,300], 6), 1))
            await ws.wait_closed()
    async with serve(handler,'127.0.0.1',0,process_request=negotiate) as server:
        port=server.sockets[0].getsockname()[1]
        cp=str(ROOT/'live-tests/classes')+':'+str(ROOT/'app/libs/*')
        proc=await asyncio.create_subprocess_exec('java','-cp',cp,'kr.carrot.tmwidget.LiveTest',str(port),str(int(nav_supported)),cwd=ROOT)
        try: rc=await asyncio.wait_for(proc.wait(),17)
        except asyncio.TimeoutError:
            proc.kill()
            await proc.wait()
            raise
        if rc!=0 or session!=2 or nav_sessions<1 or refusals != int(legacy):
            raise SystemExit(f'client={rc}, sessions={session}, optional nav sessions={nav_sessions}')

async def survey_watchdog():
    sessions = 0
    samples = dict(line.split() for line in (ROOT/'survey-tests/encoder-fixtures.txt').read_text().splitlines() if line and not line.startswith('#'))
    gps = bytes.fromhex(samples['gps-fix'])
    async def handler(ws):
        nonlocal sessions
        services = parse_qs(urlsplit(ws.request.path).query)['services'][0]
        if services == 'carrotNavi':
            await ws.wait_closed()
            return
        sessions += 1
        if sessions == 1:
            try:
                while True:
                    await ws.send(gps)
                    await asyncio.sleep(.25)
            except ConnectionClosed:
                return
        await ws.send(packet(model([-1000,1000]),54))
        await ws.wait_closed()
    async with serve(handler,'127.0.0.1',0) as server:
        port = server.sockets[0].getsockname()[1]
        cp = str(ROOT/'live-tests/classes')+':'+str(ROOT/'app/libs/*')
        proc = await asyncio.create_subprocess_exec('java','-cp',cp,'kr.carrot.tmwidget.SurveyLivenessTest',str(port))
        try:
            code = await asyncio.wait_for(proc.wait(), 18)
        finally:
            if proc.returncode is None:
                proc.kill()
                await proc.wait()
        if code or sessions != 2:
            raise SystemExit(f'survey-only recovery: client={code}, primary sessions={sessions}')

if __name__ == '__main__':
    asyncio.run(run(True))
    asyncio.run(run(False))
    asyncio.run(run(True, legacy=True))
    asyncio.run(survey_watchdog())
