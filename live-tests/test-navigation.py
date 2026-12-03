"""Run after compiling NavParserTest.java with the production live parser classes."""
from pathlib import Path
import struct
import subprocess
import tempfile
from nav_fixture import nav_record

root = Path(__file__).resolve().parent
p = lambda fmt, *args: struct.pack('<'+fmt,*args)
def nav(gen, ms, **values):
    return nav_record(generation=gen, published=(1000+ms)*1000000, **values)
def bundle(record):
    return b'CVB1'+p('H',1)+p('I',len(record))+record
def points(lat):
    return p('3H',2,152,1152)+p('Hhh',2,lat,lat)+p('Hhh',2,0,0)
def model(frame):
    data = p('II',frame,frame)+points(0)+p('HB',0,0)+p('HB',0,2)
    return b'CVS1'+p('BBH',9,0,1)+data+points(-4000)+points(4000)+p('Hff',2,.1,.25)
with tempfile.TemporaryDirectory() as folder:
    first = nav(2,0)
    fresh = nav(6,3000)
    bad_bool=bytearray(fresh)
    bad_bool[8+2+8+2+len('local')+8]=2
    bad_text=bytearray(fresh)
    bad_text[18:20]=p('H',50000)
    fixtures=dict(first=first,heartbeat=nav(2,900),next=nav(3,2500,lamps=(0,0,1,0,0),lane=(1,0),current_lane=False),
        oldGeneration=nav(2,2550),oldTimestamp=nav(5,2400),trailing=fresh+b'x',wrongSchema=nav(6,2600,version=2),
        malformedBatch=bundle(fresh)+b'x',wrongBool=bad_bool,badText=bad_text,
        offRoute=bundle(nav(5,3000,off_route=True)),unknown=nav(6,4950,lamps=(None,)*5,latitude=0,longitude=0),
        contradiction=nav(7,5250,lamps=(1,0,1,0,0)),offline=nav(8,5450,connected=False),
        newSession=nav(1,5700,session='new'),delayed=nav(2,5800,session='new'),
        offHeartbeat=nav(5,3900,off_route=True),
        partial=nav(2,250,session='restart',lane_distance=0,turn_distance=-1,signal_distance=0),invalidLane=nav(1,0,session='restart',lane=(1,5)),rebootReplay=nav(10,9300,session='new'),edges=model(10),newEdges=model(11))
    fixtures.update(noGeneration=nav(0, 0), sameAfterReconnect=nav(0, 200),
                    changedAfterReconnect=nav(0, 400, turn_code=13, turn_distance=70),
                    repeatedAfterChange=nav(0, 1200, turn_code=13, turn_distance=70))
    for name, gen, ms, lat, lon, hdg, speed in [
            ('poseZero',3,800,37.60,127.10,0,40), ('poseNorth',4,1800,37.60015,127.10,0,48),
            ('poseParked',5,2000,37.60015,127.10,45,0), ('poseMissing',6,2600,0,127.10,125,30),
            ('poseEast',7,3200,37.61,127.11,90,30), ('poseJump',8,3600,37.68,127.90,0,30)]:
        fixtures[name] = nav(gen, ms, session='restart', latitude=lat, longitude=lon, heading=hdg, speed=speed)
    fixtures.update(routePayloadMissing=nav(9,5400,session='restart',route_present=False),
        routeStatusMissing=nav(10,5500,session='restart',route_status=False),
        routeInactive=nav(11,5600,session='restart',active=False),
        routeTimeOnly=nav(12,5700,session='restart',remaining_m=-1,remaining_sec=12345),
        routeDistanceOnly=nav(13,5800,session='restart',remaining_m=12_400,remaining_sec=0))
    details=dict(turn_point=(True, 37.572, 126.983), following=(True, 406, 13, ''),
                 polyline=[(37.57, 126.98), (.001, .002), (.002, .003)])
    cases=[
        ('detailed', {}),
        ('routeMismatch', dict(route_status=False)),
        ('offDetail', dict(off_route=True)),
        ('inactiveDetail', dict(active=False)),
        ('invalidDetail', dict(turn_point=(True, float('nan'), 126.), following=(True, 50, 42, ''),
                               road_limit=(True, 999), primary_sdi=(True,-1,120,50),
                               polyline=[(37.,126.), (float('nan'), 0.)])),
        ('duplicates', dict(turn_point=(False,37.,126.), road_limit=(False,80),
                            primary_sdi=(False,1,999,100), secondary_sdi=(True,20,70,0),
                            polyline=[(37.,126.), (0.,0.)])),
        ('standardDeltas', dict(polyline=[(89.,127.), (.75,0.), (.8,0.)])),
        ('publishedExample', dict(turn_code=117, turn_distance=131, main='', following=(True,3339,104,''),
                                  primary_sdi=(True,1,420,60))),
        ('destinationApproach', dict(turn_code=201, turn_distance=240, main='')),
    ]
    for i,(name,overrides) in enumerate(cases):
        fixtures[name]=nav(20+i,6000+100*i,session='restart',**dict(details, **overrides))
    section_cases = [
        ('sectionActive', (True, True, 40, False, False)),
        ('sectionSuspended', (True, True, 40, True, False)),
        ('sectionOffRoute', (True, True, 40, False, True)),
        ('sectionPending', (True, False, 40, False, False)),
        ('sectionAbsent', (False, True, 40, False, False)),
        ('sectionInvalidLimit', (True, True, 255, False, False)),
        ('sectionRouteLost', (True, True, 40, False, False)),
    ]
    for i, (name, section) in enumerate(section_cases):
        fixtures[name] = nav(40+i, 9000+i*100, session='restart', section=section,
                             primary_sdi=(True, 1, 800, 30), off_route=name == 'sectionRouteLost')
    for name, data in fixtures.items(): (Path(folder)/name).write_bytes(data)
    subprocess.run(['java','-cp',str(root/'classes'),'kr.carrot.tmwidget.NavParserTest',folder],check=True)
