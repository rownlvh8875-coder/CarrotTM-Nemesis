"""Regenerate fixture bytes using a local copy of the pinned upstream compact_state.py."""
import copy
import hashlib
import importlib.util
from pathlib import Path
import sys
from types import SimpleNamespace as N

path = Path(sys.argv[1])
if hashlib.sha256(path.read_bytes()).hexdigest() != "5dcbe5c732e5d273042a499e1885c2e4eed28d059dafac671a4ce32d50c1b38e":
    raise SystemExit("Expected compact_state.py from dee6cc5dc86fd98b9d8fe76fdba9d154c2ecc056")
spec = importlib.util.spec_from_file_location("pinned_compact_state", path)
sender = importlib.util.module_from_spec(spec)
spec.loader.exec_module(sender)
sensitive = "동네집/PRIVATE-POINT"
point = N(latitude=37.537109375, longitude=126.986328125)
meta = N(present=True)
group = N(meta=meta, count=3, distanceM=70, visible=True, available=[0, 1, 1])
turn = N(meta=meta, distanceM=150, timeSec=25, turnType=12, roadName=sensitive + "road",
         mainText=sensitive + "junction", pointValid=True, latitude=37.8, longitude=126.9)
speed = N(roadLimitValid=True, roadLimitKph=80, sdiPresent=True, sdiType=1,
          sdiDistanceM=280, sdiSpeedLimitKph=60, sectionPresent=True, sectionActive=True,
          sectionSpeedLimitKph=70, sectionProgress=.5)
nav = N(schemaVersion=1, generation=7, publishMonoTimeNanos=1234567890000,
        sessionId="192.168.42.77", connected=True,
        vehicle=N(meta=meta, roadName=sensitive, headingDeg=130.25, speedKph=56, **vars(point)),
        guidanceCurrent=turn, guidanceNext=copy.copy(turn), laneCurrent=group, laneAhead=[group],
        speed=speed, trafficSignal=N(visible=True, distanceM=83, redValid=True, redOn=True),
        crossroad=N(visible=True, distanceM=300, imageCode=7),
        route=N(meta=meta, remainingDistanceM=8100, remainingTimeSec=960, movedDistanceM=110,
                totalDistanceM=8210, polyline=[point, N(latitude=37.6, longitude=126.94),
                                             N(latitude=37.7, longitude=126.934)]),
        navigationStatus=N(guidanceActive=True, offRoute=False, routePresent=True))
man = N(activeCarrot=2, nRoadLimitSpeed=80, xSpdType=1, xSpdLimit=50, xSpdDist=100, xTurnInfo=1,
        xDistToTurn=150, desiredSpeed=60, xPosLat=point.latitude, xPosLon=point.longitude,
        xPosAngle=124.75, xPosSpeed=59, nGoPosDist=8000, nGoPosTime=950, vehicleNaviAvailable=True,
        vehicleNaviActive=True, vehicleNaviSpeed=59, vehicleNaviCurveCurrentSpeed=37.5,
        vehicleNaviJunctionSide=1, vehicleNaviJunctionDistance=95)
man_texts = "atcType szPosRoadName szTBTMainText szSdiDescr naviPaths desiredSource".split()
for k in man_texts:
    setattr(man, k, sensitive + k)
man.naviPaths = "37.537109,126.986328,100;37.6,126.94,200"
xyz = N(x=[0, 5.4, 12.35], y=[0, -.11, -.92], z=[0, -.01, .02])
lead = N(prob=.9, x=[8.5, 9.8], y=[-.3], v=[1.4])
model = N(frameId=7, position=xyz, velocity=N(x=[2.4]), laneLines=[xyz, xyz], laneLineProbs=[.9, .75],
          roadEdges=[xyz], roadEdgeStds=[.1], leadsV3=[lead, lead], laneLineStds=[.2, .3],
          frameAge=2, frameDropPerc=.01, modelExecutionTime=.012)
target = N(dRel=15.5, yRel=.25, vRel=-3.3, radarTrackId=3, status=True, fcw=True, radar=True)
radar = N(leadOne=target, leadsLeft2=[target], leadsCutIn=[target])
car = N(vEgo=15.5, vEgoCluster=15.5, brakeLights=True, leftBlindspot=True, rightBlinker=True)
selfdrive = N(enabled=True, personality="relaxed", alertStatus="userPrompt", alertSize="mid",
              alertType=sensitive + "/alerts", alertText1=sensitive + "주행", alertText2=sensitive + "경로")
clean_selfdrive = copy.copy(selfdrive)
clean_selfdrive.alertType = clean_selfdrive.alertText1 = clean_selfdrive.alertText2 = ""
gps = N(latitude=point.latitude, longitude=point.longitude, altitude=413.75, speed=12.25,
        bearingDeg=243.5, bearingAccuracyDeg=1.75, speedAccuracy=.5, hasFix=True,
        horizontalAccuracy=3.25, verticalAccuracy=4.75, unixTimestampMillis=1700000000123)
clean_gps = copy.copy(gps)
clean_gps.latitude = clean_gps.longitude = clean_gps.altitude = clean_gps.bearingDeg = 0
plan = N(accels=[-.75], speeds=[12.25], jerks=[], tFollow=1.5, desiredDistance=23.5,
         myDrivingMode=1, xState=3, trafficState=2, longitudinalPlanSource="lead1", cruiseTarget=55)
pose = N(orientationNED=N(x=.125, y=-.25, z=1.75, xStd=.01, yStd=.02, zStd=.03, valid=True),
         velocityDevice=N(x=10, y=.5, z=-.25, xStd=.1, valid=True),
         accelerationDevice=N(x=-1, y=.25, z=.1, yStd=.2, valid=True),
         angularVelocityDevice=N(x=.01, y=-.2, z=.3, zStd=.3, valid=True),
         inputsOK=True, posenetOK=False, sensorsOK=True, timestamp=1001234567890)
clean_pose = copy.deepcopy(pose)
clean_pose.orientationNED.x = clean_pose.orientationNED.y = clean_pose.orientationNED.z = 0
clean_nav = copy.deepcopy(nav)
clean_nav.sessionId = "1"
clean_nav.vehicle.latitude = clean_nav.vehicle.longitude = clean_nav.vehicle.headingDeg = 0
clean_nav.vehicle.roadName = ""
for guide in [clean_nav.guidanceCurrent, clean_nav.guidanceNext]:
    guide.latitude = guide.longitude = 0
    guide.roadName = guide.mainText = ""
legacy_nav = copy.deepcopy(clean_nav)
legacy_nav.route.polyline = [N(latitude=0., longitude=0.) for p in nav.route.polyline]
clean_nav.route.polyline = []
clean_man = copy.deepcopy(man)
clean_man.xPosLat = clean_man.xPosLon = clean_man.xPosAngle = 0
for k in man_texts:
    setattr(clean_man, k, "")
cases = {"car": ("carState", car), "radar": ("radarState", radar), "model": ("modelV2", model),
         "man": ("carrotMan", man), "nav": ("carrotNavi", nav),
         "legacy_man": ("carrotMan", clean_man), "legacy_nav": ("carrotNavi", legacy_nav),
         "clean_man": ("carrotMan", clean_man), "clean_nav": ("carrotNavi", clean_nav),
         "selfdrive": ("selfdriveState", selfdrive), "clean_selfdrive": ("selfdriveState", clean_selfdrive),
         "gps": ("gpsLocationExternal", gps), "clean_gps": ("gpsLocationExternal", clean_gps),
         "plan": ("longitudinalPlan", plan), "pose": ("livePose", pose), "clean_pose": ("livePose", clean_pose)}
output = Path(__file__).with_name("encoder-fixtures.txt")
with output.open("w") as output_file:
    for name, (service, obj) in cases.items():
        frame = bytearray(sender.encode_carrot_state_frame(service, obj, 0x1234))
        if name in ("clean_man", "clean_nav"):
            frame[2] = ord("R")
            frame[5] = 2 if name == "clean_man" else 3
        output_file.write(name + " " + frame.hex() + "\n")
