package kr.carrot.tmwidget;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.LinearGradient;
import android.graphics.Matrix;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.PorterDuff;
import android.graphics.PorterDuffColorFilter;
import android.graphics.RectF;
import android.graphics.Shader;
import android.os.SystemClock;

/** All geometry shares the observation axes: X forward, Y left, Z up, in metres. */
public final class OrbitRenderer implements NavHud.Projection, SceneryRenderer.Camera, CacheFootprint.Renderer {
    static final float MIN_ZOOM = .28f;
    static final float DEFAULT_PITCH = AutoCamera.DEFAULT_PITCH;
    static final float DEFAULT_ZOOM = AutoCamera.DEFAULT_ZOOM;
    final RenderPerformance.Stages stages = new RenderPerformance.Stages();
    private SceneryRenderer sceneryRenderer;
    private final SceneryRenderer.Credit sceneryCredit=new SceneryRenderer.Credit();
    private final NavHud navHud = new NavHud();
    private static final float NEAR = .65f;
    private static final float TARGET_Z = .72f;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private Path path = new Path();
    private final Path passageFace = new Path();
    private Scenery.Passage passage;
    private float egoDepth, sceneryAlpha;
    private String passageLabel="";
    private Scenery.PassageInfo labelInfo;
    private int labelKind, labelMetres;
    private boolean labelEstimated, labelHeld, labelRecovering;
    private final Path pavementPath = new Path(), trackPath = new Path(), centerPath = new Path();
    private final Path trackEdgePath = new Path();
    private final RoadPattern routeBands = new RoadPattern();
    private final Path cuePath = new Path();
    private final ReflectorPosts reflectorPosts = new ReflectorPosts();
    private final Paint postPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private static final float[] POST_RADII = {.6f, 1.15f, 2.1f, 3.6f};
    private final float[][] postLines = new float[POST_RADII.length][4 * ReflectorPosts.MAX_POSTS];
    private final float[][] postHeads = new float[POST_RADII.length][2 * ReflectorPosts.MAX_POSTS];
    private final int[] postCount = new int[POST_RADII.length];
    private final Path laneCueBand = new Path(), laneCueArrow = new Path();
    private final AdjacentLaneCue adjacentLane = new AdjacentLaneCue();
    private int laneCueDirection, laneCueEnd;
    private static final float[] ARROW_ALONG = {-2.8f, 1f, 1f, 2.8f, 1f, 1f, -2.8f};
    private static final float[] ARROW_ACROSS = {-.22f, -.22f, -.72f, 0f, .72f, .22f, .22f};
    private final RectF sensorBox = new RectF();
    private final Paint sensorPaint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private static final int UNKNOWN_ANGLE = Integer.MIN_VALUE;
    private int steeringAngle=UNKNOWN_ANGLE, pressureTenths=-1;
    private String angleLabel="", pressureLabel="";
    private static final class LanePath {
        final Path projected = new Path();
        final RoadPattern pattern = new RoadPattern();
        boolean dashed;
    }
    private LanePath[] lanePaths = new LanePath[4];
    private double lastDashOffset = Double.NaN;
    private float stripHalf, stripZ, stripOffset;
    private final RoadPattern.Strip roadStrip = new RoadPattern.Strip() {
        public void segment(float x0,float y0,float x1,float y1) {
            if (stripOffset != 0) { y0 += stripOffset; y1 += stripOffset; }
            quad(x0,y0+stripHalf,y0-stripHalf,x1,y1+stripHalf,y1-stripHalf,stripZ);
        }
        public void end() { finishBand(); }
    };
    private final HdLaneClip[] cameraLaneClips = new HdLaneClip[4];
    private HdLaneMatch.Result hdLanes;
    private boolean hdChanged, hdDashes;
    private static final class MarkPath {
        final Path first = new Path(), second = new Path();
        final RoadPattern pattern = new RoadPattern();
    }
    private MarkPath[] markPaths = new MarkPath[0];
    private final Path[] egoShadows = {new Path(), new Path(), new Path()};
    private final Path[] leadShadows = {new Path(), new Path(), new Path()};
    private float shadowX=Float.NaN, shadowY=Float.NaN;
    private float leadX = Float.NaN, leadY = Float.NaN;
    private long leadLostAt = -1;
    private RoadFrame roadFrame;
    private boolean leadRoadside;
    private final boolean[] otherRoadside = new boolean[RadarTargets.MAX];
    // A neutral faceted marker, in metres. Share the mesh between every roadside observation.
    private static final float[] MARKER_XYZ = {
            0,0,.07f, .62f,0,.7f, 0,.62f,.7f, -.62f,0,.7f, 0,-.62f,.7f, 0,0,1.38f
    };
    private static final int[] MARKER_FACES = {0,2,1, 0,3,2, 0,4,3, 0,1,4, 5,1,2, 5,2,3, 5,3,4, 5,4,1};
    private static final int[] MARKER_COLORS = {
            0xff616161,0xff777777,0xff858585,0xff686868,0xffababab,0xffd4d4d4,0xffbcbcbc,0xff989898
    };
    // One edge is emitted forward into the path; the other must be replayed in reverse.
    private float[] backX=new float[96],backY=new float[96];
    private int edgeCount;
    private float endX,endLeft,endRight;
    private final float[] px = new float[40], py = new float[40], pz = new float[40];
    private final LeadCollisionCue collision = new LeadCollisionCue();
    private final PorterDuffColorFilter approachYellow = new PorterDuffColorFilter(0xc9ffcb24, PorterDuff.Mode.SRC_ATOP);
    private final PorterDuffColorFilter approachRed = new PorterDuffColorFilter(0xd8fb3433, PorterDuff.Mode.SRC_ATOP);
    private final EgoLights egoLights = new EgoLights();
    private final EgoBodyMotion bodyMotion = new EgoBodyMotion();
    private final EgoBodyMesh bodyMesh = new EgoBodyMesh();
    private final OrbitVehicleLayer ego = new OrbitVehicleLayer(352,320);
    private final OrbitVehicleLayer lead = new OrbitVehicleLayer(192,160,true);
    private final OrbitVehicleLayer.Generic generic = new OrbitVehicleLayer.Generic();
    private final int[] themedLeadColors = new int[generic.colors.length];
    private final int[] themedOtherColors = new int[generic.colors.length];
    private final PorterDuffColorFilter blindTint = new PorterDuffColorFilter(BlindSpotCue.NORMAL, PorterDuff.Mode.SRC_ATOP);
    private final PorterDuffColorFilter signalingTint = new PorterDuffColorFilter(BlindSpotCue.SIGNALING, PorterDuff.Mode.SRC_ATOP);
    private final OrbitVehicleLayer[] otherLayers = new OrbitVehicleLayer[RadarTargets.MAX];
    private final Path[][] otherShadows = new Path[RadarTargets.MAX][];
    private final float[] otherShadowX = new float[RadarTargets.MAX], otherShadowY = new float[RadarTargets.MAX];
    // Painter's order for the ego, lead and other vehicles; reused every frame.
    private final float[] drawDepth = new float[RadarTargets.MAX + 2];
    private final int[] drawItem = new int[RadarTargets.MAX + 2];
    private static final int DRAW_EGO = -1, DRAW_LEAD = -2;
    private float width, height, cx, cy, focal, distance;
    private float cosYaw, sinYaw, cosPitch, sinPitch;
    private float lastYaw=Float.NaN, lastPitch=Float.NaN, lastZoom=Float.NaN;
    private Resources loadedFrom;
    private VehicleMesh vehicle, movingVehicle;
    private boolean moving;
    private SceneTheme theme = SceneTheme.CLASSIC;
    private LinearGradient sky;
    private LinearGradient pavement, pavementEdge, track, lane, routeLight;
    private final LinearGradient trackEdge = groundGradient(0x0040b6aa, 0x7740b6aa);
    private final LinearGradient centerLine = groundGradient(0x00acffe9, 0xdbacffe9);
    private final Matrix materialMatrix = new Matrix();
    private final float[] materialValues = {1,0,0,0,1,0,0,0,1};
    private boolean carDirty;
    private int previousW, previousH;

    public OrbitRenderer() {
        postPaint.setStrokeCap(Paint.Cap.ROUND);
        for (int i = 0; i < otherLayers.length; i++) {
            otherLayers[i] = new OrbitVehicleLayer(192,160,true);
            otherShadows[i] = new Path[]{new Path(), new Path(), new Path()};
            otherShadowX[i] = otherShadowY[i] = Float.NaN;
        }
        updatePalette();
        CacheFootprint.register(this);
    }

    @Override public void measure(CacheFootprint.RenderBuffers out) {
        if (sceneryRenderer != null) sceneryRenderer.measure(out);
        ego.measure(out);
        lead.measure(out);
        for (OrbitVehicleLayer layer : otherLayers) layer.measure(out);
    }

    void setTheme(SceneTheme next) {
        if (theme == next) return;
        theme = next;
        navHud.setTheme(next);
        updatePalette();
        sky = null;
    }

    private void updatePalette() {
        routeLight = groundGradient(theme.routeLight & 0x00ffffff, theme.routeLight);
        for (int i=0; i<themedLeadColors.length; i++) themedLeadColors[i]=theme.leadColor(generic.colors[i]);
        for (int i=0; i<themedOtherColors.length; i++) themedOtherColors[i]=theme.otherColor(generic.colors[i]);
        if (theme == SceneTheme.DAY) {
            pavement = groundGradient(0x00848e94,0xff858f96);
            pavementEdge = groundGradient(0x00566068,0xb759686f);
            track = groundGradient(0x001671ad,0xea1975b6);
            lane = groundGradient(0x00ffffff,0xffffffff);
            return;
        }
        boolean minimal = theme == SceneTheme.MINIMAL;
        pavement = minimal ? groundGradient(0x003c3c3c, 0xff3c3c3c) : groundGradient(0x00323640, 0xff343b46);
        pavementEdge = minimal ? groundGradient(0x005c5c5c, 0x995c5c5c) : groundGradient(0x00495660, 0x99495660);
        track = minimal ? groundGradient(0x004398ed, 0xd03d93ee) : groundGradient(0x00218b81, 0xca218b81);
        lane = minimal ? groundGradient(0x00e5e5e5, 0xf2e5e5e5) : groundGradient(0x00dbe3ec, 0xf2dbe3ec);
    }

    /** Use the smaller vehicle mesh and raster tiles during manual drag or pinch. */
    public void setCameraInMotion(boolean moving) {
        if (this.moving == moving) return;
        this.moving = moving;
        ego.setMotion(moving);
        lead.setMotion(moving);
        for (OrbitVehicleLayer other : otherLayers) other.setMotion(moving);
    }

    private final TravelDistance motionClock = new TravelDistance();
    private int motionMask;
    private Object motionSource;

    boolean setHdLanes(HdLaneMatch.Result result) {
        HdLaneMatch.Result next = result != null && result.matched ? result : null;
        if (next == hdLanes) return false;
        hdLanes = next;
        hdChanged = true;
        hdDashes = false;
        for (HdLaneClip clip : cameraLaneClips) if (clip != null) clip.clear();
        if (next != null) {
            for (HdLaneMatch.Mark mark : next.marks) {
                int i = mark.cameraLane;
                if (cameraLaneClips[i] == null) cameraLaneClips[i] = new HdLaneClip(roadStrip);
                cameraLaneClips[i].cover(mark.x[0], mark.x[mark.x.length - 1]);
                hdDashes |= mark.type % 10 != 1;
            }
        }
        return true;
    }

    void setMotionMask(int mask) {
        if (mask != motionMask) {
            motionMask = mask;
            roadFrame = null;
        }
    }

    boolean sampleMotion(RoadFrame frame, Object source) {
        if (source != motionSource) {
            resetTransitions();
            motionSource = source;
        }
        if (motionMask == 0) return updateBodyMotion(null, displayTime(), true);
        long time = displayTime();
        boolean advanced = motionClock.sample(time, frame == null ? Float.NaN : frame.motionSpeedMps,
                frame == null ? 0 : frame.motionEpoch);
        boolean bodyChanged = updateBodyMotion(frame, time, motionClock.reanchored());
        return bodyChanged || advanced && ((motionMask & MotionOption.DASHES.bit) != 0 && (hdDashes || LaneDashes.hasDashes(frame))
                || (motionMask & MotionOption.POSTS.bit) != 0 && ReflectorPosts.eligible(frame)
                || (motionMask & MotionOption.FLOW.bit) != 0 && PathFlow.visible(frame));
    }

    private long replayTime = -1, lastReplayDraw = -1;
    private long replayWallTime = -1;

    void setReplayWallTime(long utcMillis) { replayWallTime = utcMillis; }

    void setReplayTime(long elapsed) {
        if ((replayTime >= 0) != (elapsed >= 0) || (elapsed >= 0 && elapsed < replayTime)) resetTransitions();
        replayTime = elapsed;
    }

    private long displayTime() { return replayTime >= 0 ? replayTime : SystemClock.uptimeMillis(); }

    void trimCaches() {
        sceneryRenderer = null; // its cached Paths, projected features and fades
        roadFrame = null;
        markPaths = new MarkPath[0];
        hdChanged = true;
        ego.trimCache();
        bodyMesh.clear();
        lead.trimCache();
        for (OrbitVehicleLayer other : otherLayers) other.trimCache();
    }

    boolean animating() {
        if (replayTime >= 0 && replayTime == lastReplayDraw) return false;
        long now = displayTime();
        return leadLostAt >= 0 || egoLights.needsRedraw(now) || collision.needsRedraw(now)
                || (sceneryRenderer != null && sceneryRenderer.animating());
    }

    void resetTransitions() {
        motionClock.reset();
        reflectorPosts.resetDaylight();
        egoLights.sample(0, 0);
        collision.sample(null, 0);
        leadX = leadY = Float.NaN;
        setVehicleVisuals(Float.NaN, Float.NaN);
        leadLostAt = -1;
        if (sceneryRenderer != null) sceneryRenderer.reset();
    }

    boolean updateBodyMotion(RoadFrame frame, long time, boolean discontinuity) {
        RoadFrame bodyFrame = (motionMask & MotionOption.BODY.bit) != 0 ? frame : null;
        float speed = bodyFrame == null ? Float.NaN : bodyFrame.motionSpeedMps;
        if (!bodyMotion.sample(bodyFrame, speed, time, discontinuity)) return false;
        ego.invalidate();
        return true;
    }

    /** HMG reports steering in degrees (left negative) and cylinder pressure in raw units. */
    boolean setVehicleVisuals(float steeringDegrees,float brakePressure) {
        int angle=steeringDegrees>=-720 && steeringDegrees<=720 ? Math.round(steeringDegrees) : UNKNOWN_ANGLE;
        int pressure=finite(brakePressure) && brakePressure>=0 ? Math.round(Math.min(1000,brakePressure)*10) : -1;
        if(angle==steeringAngle && pressure==pressureTenths)return false;
        if(angle!=steeringAngle) {
            steeringAngle=angle;
            angleLabel=angle==UNKNOWN_ANGLE ? "" : "조향각 "+angle+"°";
        }
        if(pressure!=pressureTenths) {
            pressureTenths=pressure;
            if(pressure<0)pressureLabel="";
            else if(pressure>=10000)pressureLabel="제동압 1000+";
            else pressureLabel="제동압 "+(pressure/10)+(pressure%10==0 ? "" : "."+(pressure%10));
        }
        return true;
    }

    private int updateLead(RoadFrame frame, long now) {
        if (frame != null && frame.visibleLead()) {
            boolean roadside = RoadsideTarget.outside(frame, frame.leadX, frame.leadY);
            if (roadside != leadRoadside) shadowX = Float.NaN;
            leadRoadside = roadside;
            leadX = frame.leadX;
            leadY = frame.leadY;
            leadLostAt = -1;
        } else if (finite(leadX) && leadLostAt < 0) {
            leadLostAt = now;
        }
        if (!finite(leadX)) return 0;
        int alpha = VisualFade.alpha(leadLostAt, now);
        if (alpha == 0) {
            leadX = leadY = Float.NaN;
            leadLostAt = -1;
        }
        return alpha;
    }

    private static LinearGradient groundGradient(int start,int end) {
        return new LinearGradient(0,0,1,0,start,end,Shader.TileMode.CLAMP);
    }

    /** Yaw 0 looks forward over the rear bumper; 90 looks from the left side. */
    public void draw(Canvas canvas, int w, int h, RoadFrame frame, float yawDegrees,
                     float pitchDegrees, float zoom, Resources resources) {
        if (w<=0 || h<=0) return;
        float yaw=finite(yawDegrees)?yawDegrees%360:0;
        float pitch=clamp(pitchDegrees,10,82,DEFAULT_PITCH);
        float scale=clamp(zoom,MIN_ZOOM,2.2f,DEFAULT_ZOOM);
        boolean viewportChanged = w!=previousW || h!=previousH;
        boolean redrawSky = viewportChanged || sky == null;
        Scenery scenery = frame == null ? Scenery.EMPTY : frame.scenery;
        Scenery.Passage nextPassage = scenery.passage;
        boolean gradeChanged = (passage != nextPassage || sceneryAlpha != scenery.alpha)
                && ((passage != null && passage.kind != Scenery.TUNNEL)
                    || (nextPassage != null && nextPassage.kind != Scenery.TUNNEL));
        passage = nextPassage;
        sceneryAlpha = scenery.alpha;
        egoDepth = passage == null ? 0 : sceneryAlpha*passage.depthAt(0);
        carDirty = gradeChanged || redrawSky || yaw!=lastYaw || pitch!=lastPitch || scale!=lastZoom;
        if (viewportChanged) {
            labelInfo=null;
            previousW=w; previousH=h;
            width=w; height=h;
            focal=Math.min(h*1.16f,w*1.08f); cx=w*.5f;
        }
        if (redrawSky) {
            int[] colors = theme == SceneTheme.DAY ? new int[]{0xffeaf0f3,0xffdde4e8,0xffcdd6db,0xffbcc7ce}
                    : theme == SceneTheme.MINIMAL ? new int[]{0xff3b3b3b,0xff2e2e2e,0xff222222,0xff191919}
                    : new int[]{0xff2b4050,0xff202f3a,0xff17242d,0xff101920};
            sky=new LinearGradient(0,0,0,h,colors,
                    new float[]{0,.34f,.73f,1},Shader.TileMode.CLAMP);
        }
        if (carDirty) {
            double y=Math.toRadians(yaw), p=Math.toRadians(pitch);
            cosYaw=(float)Math.cos(y); sinYaw=(float)Math.sin(y);
            cosPitch=(float)Math.cos(p); sinPitch=(float)Math.sin(p);
            distance=8.4f/scale;
            bodyMotion.setProjection(focal, distance);
            // Close zoom and overhead views pull the pivot back toward screen center.
            float close = clamp((scale-DEFAULT_ZOOM)/.30f,0,1,0);
            float overhead = clamp((pitch-DEFAULT_PITCH)/(72f-DEFAULT_PITCH),0,1,0);
            cy=h*(.74f-.13f*Math.max(close,overhead));
            lastYaw=yaw; lastPitch=pitch; lastZoom=scale;
            roadMaterials();
        }
        if (loadedFrom!=resources) {
            loadedFrom=resources;
            vehicle=resources==null?null:VehicleMesh.get(resources);
            // Read both tiny meshes together so the first drag has no asset I/O.
            movingVehicle=resources==null?null:VehicleMesh.moving(resources);
            carDirty=true;
        }
        fill(0xffffffff,sky);
        canvas.drawRect(0,0,w,h,paint);
        long now = displayTime();
        lastReplayDraw = replayTime;
        long sceneryStart = System.nanoTime();
        if (sceneryRenderer == null && scenery.items.length != 0) sceneryRenderer = new SceneryRenderer();
        if (sceneryRenderer != null) sceneryRenderer.draw(canvas, scenery, this, w, h, carDirty, now, theme);
        if (passage != null) drawPassage(canvas,frame);
        long roadStart = System.nanoTime();
        if (frame != null) road(canvas, frame);
        else if (carDirty) roadFrame = null;
        int cue = collision.sample(frame, now);
        if (cue == RoadFrame.LEAD_FCW) collisionGround(canvas, frame);
        long roadEnd = System.nanoTime();
        lead.setTint(cue == RoadFrame.LEAD_YELLOW ? approachYellow : cue == 0 ? null : approachRed);
        long markerStart = System.nanoTime();
        navHud.markers(canvas,frame,this,width,height,Math.min(width/280f,height/330f));

        long markerNanos = System.nanoTime() - markerStart;
        int leadAlpha = updateLead(frame, now);
        if (leadAlpha == 0 && carDirty) { lead.invalidate(); shadowX = Float.NaN; }
        shadow(canvas, egoShadows, carDirty, 0, 0, 2.55f, 1.03f, 255);
        if (leadAlpha > 0) {
            boolean changed = carDirty || shadowX != leadX || shadowY != leadY;
            shadow(canvas, leadShadows, changed, leadX, leadY, leadRoadside ? .62f : 2.19f, leadRoadside ? .62f : .88f, leadAlpha);
            shadowX = leadX;
            shadowY = leadY;
        }
        float[] targets = frame == null ? RadarTargets.NONE : frame.others;
        int otherCount = Math.min(otherLayers.length, targets.length / 2);
        for (int i = 0; i < otherCount; i++) {
            float x = targets[2*i], y = targets[2*i+1];
            boolean roadside = RoadsideTarget.outside(frame, x, y);
            boolean changed = carDirty || x != otherShadowX[i] || y != otherShadowY[i] || roadside != otherRoadside[i];
            otherRoadside[i] = roadside;
            shadow(canvas, otherShadows[i], changed, x, y, roadside ? .62f : 2.19f, roadside ? .62f : .88f, 255);
            otherShadowX[i] = x;
            otherShadowY[i] = y;
        }
        for (int i = otherCount; i < otherLayers.length; i++) otherShadowX[i] = otherShadowY[i] = Float.NaN;
        // Sort whole objects front-to-back in reverse drawing order; each mesh
        // then uses a per-pixel depth buffer for wheels, glass and body panels.
        int items = 0;
        items = queue(items, DRAW_EGO, 0, 0);
        if (leadAlpha > 0) items = queue(items, DRAW_LEAD, leadX, leadY);
        for (int i = 0; i < otherCount; i++) items = queue(items, i, targets[2*i], targets[2*i+1]);
        VehicleMesh detail = moving && movingVehicle!=null ? movingVehicle : vehicle;
        int lit = egoLights.sample(detail == null || frame == null ? 0 : frame.carSignals, now);
        ego.setLamps(detail == null ? null : detail.lampFaces, lit);
        float[] xyz=detail==null?generic.xyz:detail.xyz;
        int[] indices=detail==null?generic.indices:detail.indices;
        int[] colors=detail==null?generic.colors:detail.colors;
        int[] otherColors = theme == SceneTheme.CLASSIC ? generic.colors : themedOtherColors;
        // Every ego, lead and other mesh passes through this raster/composite loop in painter's order.
        long rasterStart = System.nanoTime();
        for (int k = 0; k < items; k++) {
            int item = drawItem[k];
            if (item == DRAW_EGO) {
                float[] body = bodyMesh.vertices(xyz, indices, bodyMotion.pitch, bodyMotion.roll);
                ego.draw(canvas,this,body,indices,colors,0,0,carDirty,255);
            } else if (item == DRAW_LEAD) {
                int[] leadColors = theme == SceneTheme.CLASSIC ? generic.colors : themedLeadColors;
                drawTarget(canvas, lead, leadRoadside, leadColors, leadX, leadY, leadAlpha);
            }
            else {
                float x = targets[2*item], y = targets[2*item+1];
                int color = BlindSpotCue.vehicleColor(frame, x, y);
                otherLayers[item].setTint(color == 0 ? null : color == BlindSpotCue.SIGNALING ? signalingTint : blindTint);
                drawTarget(canvas, otherLayers[item], otherRoadside[item], otherColors, x, y, 255);
            }
        }
        long hudStart = System.nanoTime();
        boolean chip = width>=320 && height>=160 && passage!=null && passage.entry<=75
                && (passage.exit>0 || passage.estimated || passage.recovering) && sceneryAlpha>0;
        float chipUnit=Math.min(1.45f,Math.min(height/470f,width/540f));
        navHud.draw(canvas,width,height,frame,resources,chip ? 36*chipUnit : 0);
        if (chip) passageCaption(canvas,resources,chipUnit);
        vehicleReadout(canvas,resources);
        sceneryCredit.draw(canvas,width,height,(scenery.osm || sceneryRenderer != null && sceneryRenderer.hasOsm()), resources, theme);
        stages.hud = markerNanos + (System.nanoTime() - hudStart);
        stages.vehicle = hudStart - rasterStart;
        stages.road = roadEnd - roadStart;
        stages.scenery = roadStart - sceneryStart;
    }

    private void passageCaption(Canvas canvas, Resources resources, float u) {
        sensorPaint.setTypeface(UiFont.get(resources));
        sensorPaint.setTextSize(15*u);
        int remaining=Math.max(0,Math.round(passage.exit));
        if (labelInfo!=passage.info || labelKind!=passage.kind || labelMetres!=remaining
                || labelEstimated!=passage.estimated || labelHeld!=passage.held || labelRecovering!=passage.recovering) {
            labelInfo=passage.info;
            labelKind=passage.kind;
            labelMetres=remaining;
            labelEstimated=passage.estimated;
            labelHeld=passage.held;
            labelRecovering=passage.recovering;
            String name=PassageDisplay.name(labelKind,labelInfo.name);
            String detail=PassageDisplay.detail(labelKind,remaining,labelEstimated,labelHeld,labelRecovering);
            float available=width*.54f-20*u-sensorPaint.measureText(detail);
            if (sensorPaint.measureText(name)>available) {
                int count=sensorPaint.breakText(name,true,Math.max(0,available-sensorPaint.measureText("…")),null);
                name=name.substring(0,count)+"…";
            }
            passageLabel=name+detail;
        }
        float half=sensorPaint.measureText(passageLabel)*.5f;
        sensorBox.set(cx-half-10*u,8*u,cx+half+10*u,32*u);
        sensorPaint.setStyle(Paint.Style.FILL);
        // Keep the reason for the dimmed, frozen view legible.
        float chipAlpha=passage.held && !passage.recovering ? 1 : sceneryAlpha;
        sensorPaint.setColor(theme.overlay.panel);
        sensorPaint.setAlpha(Math.round(sensorPaint.getAlpha()*chipAlpha));
        canvas.drawRoundRect(sensorBox,6*u,6*u,sensorPaint);
        sensorPaint.setColor(theme.overlay.text);
        sensorPaint.setAlpha(Math.round(sensorPaint.getAlpha()*chipAlpha));
        canvas.drawText(passageLabel,cx-half,25*u,sensorPaint);
    }

    private void vehicleReadout(Canvas canvas,Resources resources) {
        if(angleLabel.isEmpty() && pressureLabel.isEmpty())return;
        float u=Math.min(1.6f,Math.min(width/410f,height/320f)),row=17*u;
        int rows=angleLabel.isEmpty() || pressureLabel.isEmpty()?1:2;
        sensorPaint.setTypeface(UiFont.get(resources));
        sensorPaint.setTextSize(11.5f*u);
        float textWidth=Math.max(sensorPaint.measureText(angleLabel),sensorPaint.measureText(pressureLabel));
        float right=width-10*u,top=height*.40f,left=right-textWidth-28*u;
        sensorBox.set(left,top,right,top+row*rows+6*u);
        sensorPaint.setStyle(Paint.Style.FILL);sensorPaint.setColor(theme.overlay.panel);
        canvas.drawRoundRect(sensorBox,4*u,4*u,sensorPaint);
        float x=left+10*u,y=top+3*u+row*.5f;
        if(!angleLabel.isEmpty()) {
            int saved=canvas.save();
            canvas.rotate(steeringAngle,x,y);
            sensorPaint.setColor(theme.overlay.muted);sensorPaint.setStyle(Paint.Style.STROKE);
            sensorPaint.setStrokeWidth(1.2f*u);
            canvas.drawCircle(x,y,5*u,sensorPaint);
            canvas.drawLine(x-4*u,y-u,x+4*u,y-u,sensorPaint);
            canvas.drawLine(x,y-u,x,y+4.5f*u,sensorPaint);
            canvas.restoreToCount(saved);
            sensorPaint.setStyle(Paint.Style.FILL);sensorPaint.setColor(theme.overlay.text);
            canvas.drawText(angleLabel,x+10*u,y+4*u,sensorPaint);
            y+=row;
        }
        if(!pressureLabel.isEmpty()) {
            sensorPaint.setColor(pressureTenths>0?theme.overlay.secondaryStatus:theme.overlay.muted);
            canvas.drawCircle(x,y,2.6f*u,sensorPaint);
            sensorPaint.setColor(theme.overlay.text);
            canvas.drawText(pressureLabel,x+10*u,y+4*u,sensorPaint);
        }
    }

    // The model starts at the ego origin. Soften that observed boundary on the
    // ground plane, without extending any lane or plan points behind the car.
    private void roadMaterials() {
        float d0=cameraDepth(0,0,0), dl=cameraDepth(0,.5f,0), d3=cameraDepth(3,0,0);
        float x0=screenX(0,d0),y0=screenY(cameraY(0,0,0),d0);
        float lx=screenX(cameraX(0,.5f),dl)-x0,ly=screenY(cameraY(0,.5f,0),dl)-y0;
        float nx=-ly,ny=lx;
        float len=(float)Math.sqrt(nx*nx+ny*ny);
        if(len>0){nx/=len; ny/=len;}
        float along=(screenX(cameraX(3,0),d3)-x0)*nx + (screenY(cameraY(3,0,0),d3)-y0)*ny;
        // At a low frontal angle the reference can be at/behind the camera.
        if (d3<NEAR) along=(screenX(cameraX(.8f,0),cameraDepth(.8f,0,0))-x0)*nx
                +(screenY(cameraY(.8f,0,0),cameraDepth(.8f,0,0))-y0)*ny;
        if(Math.abs(along)<.01f || !finite(along)) along=.01f;
        float vx=along*nx, vy=along*ny;
        materialValues[0]=vx; materialValues[1]=-vy; materialValues[2]=x0;
        materialValues[3]=vy; materialValues[4]=vx; materialValues[5]=y0;
        materialMatrix.setValues(materialValues);
        pavement.setLocalMatrix(materialMatrix);
        pavementEdge.setLocalMatrix(materialMatrix);
        trackEdge.setLocalMatrix(materialMatrix);
        track.setLocalMatrix(materialMatrix);
        routeLight.setLocalMatrix(materialMatrix);
        lane.setLocalMatrix(materialMatrix); centerLine.setLocalMatrix(materialMatrix);
    }

    /** Insert by camera depth, farthest first; equal depths keep insertion order. */
    private int queue(int count, int item, float x, float y) {
        float depth = cameraDepth(x, y, .70f);
        int at = count;
        while (at > 0 && drawDepth[at-1] < depth) {
            drawDepth[at] = drawDepth[at-1];
            drawItem[at] = drawItem[at-1];
            at--;
        }
        drawDepth[at] = depth;
        drawItem[at] = item;
        return count + 1;
    }

    private void drawTarget(Canvas canvas, OrbitVehicleLayer layer, boolean roadside, int[] carColors,
                            float x, float y, int alpha) {
        if (roadside) layer.draw(canvas,this,MARKER_XYZ,MARKER_FACES,MARKER_COLORS,x,y,carDirty,alpha);
        else layer.draw(canvas,this,generic.xyz,generic.indices,carColors,x,y,carDirty,alpha);
    }

    @Override public void sceneryVertex(float x,float y,float z,float[] out,int i) {
        float ahead=cosYaw*x-sinYaw*y, elevated=z+egoDepth-TARGET_Z;
        float d=distance+cosPitch*ahead-sinPitch*elevated;
        out[i]=cx*d+focal*(-sinYaw*x-cosYaw*y);
        out[i+1]=cy*d-focal*(sinPitch*ahead+cosPitch*elevated);
        out[i+2]=d;
    }
    @Override public float sceneryEyeX(){return -distance*cosPitch*cosYaw;}
    @Override public float sceneryEyeY(){return distance*cosPitch*sinYaw;}
    @Override public float sceneryEyeZ(){return TARGET_Z+distance*sinPitch-egoDepth;}
    @Override public float sceneryFocal(){return focal;}

    @Override public boolean projectEvent(float forward,float left,float[] screen) {
        float z=cameraDepth(forward,left,0);
        if(z<NEAR) return false;
        screen[0]=screenX(cameraX(forward,left),z);
        screen[1]=screenY(cameraY(forward,left,0),z);
        screen[2]=focal/z;
        return true;
    }
    float viewportW() { return width; }
    float viewportH() { return height; }
    static float near() { return NEAR; }
    float cameraX(float x,float y) { return -sinYaw*x-cosYaw*y; }
    private float roadZ(float x) {
        return passage==null || passage.kind==Scenery.TUNNEL ? 0 : egoDepth-sceneryAlpha*passage.depthAt(x);
    }
    float cameraY(float x,float y,float z) { return sinPitch*(cosYaw*x-sinYaw*y)+cosPitch*(z+roadZ(x)-TARGET_Z); }
    float cameraDepth(float x,float y,float z) { return distance+cosPitch*(cosYaw*x-sinYaw*y)-sinPitch*(z+roadZ(x)-TARGET_Z); }
    float screenX(float x,float z) { return cx+focal*x/z; }
    float screenY(float y,float z) { return cy-focal*y/z; }

    private static boolean finite(float n) { return !Float.isNaN(n) && !Float.isInfinite(n); }
    private static float clamp(float v,float min,float max,float fallback) {
        return finite(v)?Math.max(min,Math.min(max,v)):fallback;
    }
    private void fill(int color,Shader shader) {
        paint.setColor(color); paint.setShader(shader); paint.setStyle(Paint.Style.FILL);
    }
    private static boolean valid(float x,float y) {
        return finite(x) && finite(y) && x>=0 && x<=155 && Math.abs(y)<=160;
    }
    private void vertex(int i,float x,float y,float z) {
        float ahead=cosYaw*x-sinYaw*y, elevation=z+roadZ(x)-TARGET_Z;
        px[i]=-sinYaw*x-cosYaw*y;
        py[i]=sinPitch*ahead+cosPitch*elevation;
        pz[i]=distance+cosPitch*ahead-sinPitch*elevation;
    }
    // Clip to camera near plane *before* perspective division. Other clipping is
    // left to Canvas; X/Y are bounded by the input's validated metric range.
    private void addPolygon(int n) {
        int out=0, p=n-1;
        for (int i=0;i<n;i++) {
            boolean in=pz[i]>=NEAR, prevIn=pz[p]>=NEAR;
            if (in!=prevIn) {
                float t=(NEAR-pz[p])/(pz[i]-pz[p]);
                float x=screenX(px[p]+t*(px[i]-px[p]),NEAR);
                float y=screenY(py[p]+t*(py[i]-py[p]),NEAR);
                if (out++==0) path.moveTo(x,y); else path.lineTo(x,y);
            }
            if (in) {
                float x=screenX(px[i],pz[i]), y=screenY(py[i],pz[i]);
                if (out++==0) path.moveTo(x,y); else path.lineTo(x,y);
            }
            p=i;
        }
        if (out>0) path.close();
    }
    private void quad(float x0,float l0,float r0,float x1,float l1,float r1,float z) {
        boolean linked=edgeCount>0 && x0==endX && Math.abs(l0-endLeft)<.0001f && Math.abs(r0-endRight)<.0001f;
        if (!linked) finishBand();
        vertex(1,x1,l1,z); vertex(2,x1,r1,z);
        if (!linked || pz[1]<NEAR || pz[2]<NEAR) {
            vertex(0,x0,l0,z); vertex(3,x0,r0,z);
            if (pz[0]<NEAR || pz[1]<NEAR || pz[2]<NEAR || pz[3]<NEAR) {
                finishBand();
                if (pz[0]>=NEAR || pz[1]>=NEAR || pz[2]>=NEAR || pz[3]>=NEAR) addPolygon(4);
                return;
            }
            path.moveTo(screenX(px[0],pz[0]),screenY(py[0],pz[0]));
            appendBack(screenX(px[3],pz[3]),screenY(py[3],pz[3]));
        }
        path.lineTo(screenX(px[1],pz[1]),screenY(py[1],pz[1]));
        appendBack(screenX(px[2],pz[2]),screenY(py[2],pz[2]));
        endX=x1;endLeft=l1;endRight=r1;
    }

    private void appendBack(float x,float y) {
        if(edgeCount==backX.length) {
            backX=java.util.Arrays.copyOf(backX,edgeCount*2);
            backY=java.util.Arrays.copyOf(backY,edgeCount*2);
        }
        backX[edgeCount]=x; backY[edgeCount++]=y;
    }

    private void finishBand() {
        if(edgeCount==0)return;
        for(int i=edgeCount-1;i>=0;i--) path.lineTo(backX[i],backY[i]);
        path.close();
        edgeCount=0;
    }

    /** Open-top cutaway keeps the observed path, targets and guidance visible from an orbit camera. */
    private float passageCenter(RoadFrame frame,float x) {
        float mapped=passage.centerAt(x);
        if (passage.estimated || passage.recovering || !frame.freshVision || x<=0) return mapped;
        // Keep the cutaway around the same observed bend as the lanes and vehicles.
        // The map supplies the lane offset at the ego and continues beyond camera coverage.
        float path=LaneEstimator.at(frame.pathX,frame.pathY,x,12f);
        float near=LaneEstimator.at(frame.pathX,frame.pathY,0,12f);
        if (!finite(path) || !finite(near)) return mapped;
        return passage.centerAt(0)+path-near;
    }

    private void drawPassage(Canvas c,RoadFrame frame) {
        boolean covered=passage.kind!=Scenery.CUTTING;
        boolean underpass=passage.kind==Scenery.UNDERPASS;
        float approach=underpass ? 32 : 0;
        float first=Math.max(-24,passage.entry-approach), last=Math.min(124,passage.exit+approach);
        if (!passage.estimated && !passage.recovering && frame.freshVision && frame.pathX.length>=2
                && finite(LaneEstimator.at(frame.pathX,frame.pathY,0,12f)))
            last=Math.min(last,frame.pathX[frame.pathX.length-1]);
        if (first>=last) return;
        if (covered) {
            float inside=Math.min(-passage.entry,passage.exit);
            if (inside>0) c.drawColor((int)(Math.min(1,inside/8)*120*sceneryAlpha)<<24 | 0x000f1820);
        }
        // Keep ribs fixed to the entrance as the car moves. Split each end at the actual portal.
        float w=.5f*(covered ? PassageDisplay.width(passage.info,frame) : PassageDisplay.DEFAULT_WIDTH_M);
        float phase=passage.entry%8;
        float end=last;
        while (end>first+.01f) {
            float start=Math.max(first,(float)Math.floor((end-phase-.01f)/8)*8+phase);
            if (passage.exit<end-.01f && passage.exit>start) start=passage.exit;
            if (passage.entry<end-.01f && passage.entry>start) start=passage.entry;
            float y0=passageCenter(frame,start), y1=passageCenter(frame,end);
            boolean interior=covered && (start+end)*.5f>=passage.entry && (start+end)*.5f<=passage.exit;
            float h0=interior ? 4.5f : passage.depthAt(start);
            float h1=interior ? 4.5f : passage.depthAt(end);
            surface(c,interior?0xff384148:0xff485058,start,y0-w,0,start,y0+w,0,end,y1+w,0,end,y1-w,0);
            for (int side=-1;side<=1;side+=2) {
                float a=y0+side*w,b=y1+side*w;
                int wall=interior ? (side>0?0xff454c53:0xff535d65) : (side>0?0xff697075:0xff80898f);
                surface(c,wall,start,a,0,end,b,0,end,b,h1,start,a,h0);
                surface(c,interior?0xffa2a9ad:0xffb8bdbb,start,a,h0,end,b,h1,
                        end,b+side*.38f,h1,start,a+side*.38f,h0);
                if (interior) {
                    float inner=side*(underpass ? w*.70f : w*.57f);
                    float crown=underpass ? h0 : h0+1.10f;
                    surface(c,side>0?0xff3c454f:0xff4a545f,start,a,h0,end,b,h1,
                            end,y1+inner,crown,start,y0+inner,crown);
                    // A narrow reflective strip follows the wall and stays distinct from road markings.
                    surface(c,0xff93978b,start,a,.82f,end,b,.82f,end,b,1.02f,start,a,1.02f);
                    float lampX=(start+end)*.5f, lampY=passageCenter(frame,lampX)+side*(w-.03f);
                    surface(c,0xffffdfa3,lampX,lampY,3.6f,lampX+.68f,lampY,3.6f,
                            lampX+.68f,lampY,3.82f,lampX,lampY,3.82f);
                }
            }
            if (interior && Math.abs(start-first)>.02f && Math.abs(start-passage.entry)>.05f)
                arch(c,start,y0,w,underpass,false);
            end=start;
        }
        if (covered && passage.exit>=first && passage.exit<=last)
            arch(c,passage.exit,passageCenter(frame,passage.exit),w,underpass,true);
        if (covered && passage.entry>=first && passage.entry<=last)
            arch(c,passage.entry,passageCenter(frame,passage.entry),w,underpass,true);
    }

    private void arch(Canvas c,float x,float center,float w,boolean rectangular,boolean portal) {
        float shoulder=rectangular ? w : w*.66f;
        float lintel=rectangular ? 4.55f : 5.65f;
        float thickness=portal ? .55f : .15f;
        int color=portal ? 0xffb8c0c3 : 0xff888f93;
        for (int side=-1;side<=1;side+=2) {
            float foot=center+side*w, corner=center+side*shoulder;
            surface(c,color,x,foot,0,x,foot+side*thickness,0,x,foot+side*thickness,4.5f+thickness,x,foot,4.5f);
            surface(c,color,x,foot,4.5f,x,corner,lintel,x,corner,lintel+thickness,x,foot+side*thickness,4.5f+thickness);
        }
        surface(c,color,x,center-shoulder,lintel,x,center+shoulder,lintel,
                x,center+shoulder,lintel+thickness,x,center-shoulder,lintel+thickness);
    }

    private void surface(Canvas c,int color,float x0,float y0,float z0,float x1,float y1,float z1,
                         float x2,float y2,float z2,float x3,float y3,float z3) {
        path=passageFace;
        path.rewind();
        vertex(0,x0,y0,z0); vertex(1,x1,y1,z1); vertex(2,x2,y2,z2); vertex(3,x3,y3,z3);
        addPolygon(4);
        fill(color,null);
        paint.setAlpha(Math.round(paint.getAlpha()*sceneryAlpha));
        c.drawPath(path,paint);
    }

    private void shadow(Canvas canvas,Path[] layers,boolean changed,float x,float y,float length,float halfWidth,int alpha) {
        for (int layer=0;layer<3;layer++) {
            path=layers[layer];
            if(changed) {
                float size=1.16f-.13f*layer;
                path.rewind();
                for (int i=0;i<CIRCLE_COS.length;i++)
                    vertex(i,x+length*size*CIRCLE_COS[i],y+halfWidth*size*CIRCLE_SIN[i],.009f);
                addPolygon(CIRCLE_COS.length);
            }
            fill(layer==0?0x2005090e:(layer==1?0x3905080c:0x5705080c),null);
            paint.setAlpha(paint.getAlpha() * alpha / 255);
            canvas.drawPath(path,paint);
        }
    }
    private static final float[] CIRCLE_COS=new float[32], CIRCLE_SIN=new float[32];
    static {
        for(int i=0;i<CIRCLE_COS.length;i++){
            double a=i*2*Math.PI/CIRCLE_COS.length;
            CIRCLE_COS[i]=(float)Math.cos(a); CIRCLE_SIN[i]=(float)Math.sin(a);
        }
    }

    private void road(Canvas c,RoadFrame f) {
        boolean classic = theme == SceneTheme.CLASSIC;
        int lanes=f.laneProb==null || f.laneX==null || f.laneY==null?0:
                Math.min(f.laneProb.length,Math.min(f.laneX.length,f.laneY.length));
        boolean geometryChanged = carDirty || roadFrame==null || !RoadFrame.sameGeometry(roadFrame,f);
        if(geometryChanged) {
            path=pavementPath; path.rewind();
            for (int first=0; first<lanes; ) {
                if(!(f.laneProb[first]>=.5f)) { first++; continue; }
                int after=first+1;
                while(after<lanes && f.laneProb[after]>=.5f) after++;
                if(after-first>1 && !alignedPavement(f,first,after)) {
                    for(int i=first+1;i<after;i++) {
                        joinLanes(f.laneX[i-1],f.laneY[i-1],f.laneX[i],f.laneY[i]);
                        finishBand();
                    }
                }
                first=after;
            }
            if (classic) {
                ribbon(trackEdgePath,f.pathX,f.pathY,.69f,.021f);
                ribbon(centerPath,f.pathX,f.pathY,.024f,.032f);
            }
            ribbon(trackPath,f.pathX,f.pathY,theme.routeHalfWidth,.025f);
        }
        boolean dashes = (motionMask & MotionOption.DASHES.bit) != 0;
        boolean lanesChanged = geometryChanged || hdChanged || (dashes && roadFrame.freshVision != f.freshVision);
        double offset = -motionClock.metres();
        boolean phaseChanged = dashes && offset != lastDashOffset;
        if (lanesChanged || phaseChanged) {
            if (lanePaths.length < lanes) lanePaths = java.util.Arrays.copyOf(lanePaths,lanes);
            for (int i=0; i<lanes; i++) {
                if (!(f.laneProb[i]>=.5f)) continue;
                LanePath line = lanePaths[i];
                if (line == null) lanePaths[i] = line = new LanePath();
                if (lanesChanged) line.dashed = dashes && LaneDashes.interior(f,i);
                RoadPattern.Strip strip = i < cameraLaneClips.length && cameraLaneClips[i] != null
                        && !cameraLaneClips[i].empty() ? cameraLaneClips[i] : roadStrip;
                if (line.dashed) {
                    patternRibbon(line.pattern,line.projected,f.laneX[i],f.laneY[i],offset,
                            LaneDashes.LENGTH,LaneDashes.PERIOD,theme.laneHalfWidth,.045f,strip);
                } else if (lanesChanged) {
                    ribbon(line.projected,f.laneX[i],f.laneY[i],theme.laneHalfWidth,.045f,strip);
                }
            }
            lastDashOffset = offset;
        }
        if (hdLanes != null && (carDirty || hdChanged || (hdDashes && phaseChanged) || roadFrame == null)) {
            buildHdMarkings(dashes ? offset : 0);
        }
        hdChanged = false;
        roadFrame = f;
        int direction = AdjacentLaneCue.direction(f);
        int end = direction == 0 ? 0 : Math.min(f.nav.laneM, AdjacentLaneCue.MAX_END_M);
        if (direction != laneCueDirection || end != laneCueEnd || (direction != 0 && geometryChanged)) {
            buildLaneCue(f,direction,end);
        }
        fill(0xffffffff,pavementEdge);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(Math.max(1, height / 340f));
        c.drawPath(pavementPath,paint);
        fill(0xffffffff,pavement); c.drawPath(pavementPath,paint);
        if (direction != 0 && adjacentLane.count > 0) {
            fill(theme == SceneTheme.DAY ? 0x643479ad : 0x614a9feb, null);
            c.drawPath(laneCueBand,paint);
        }
        if ((motionMask & MotionOption.POSTS.bit) != 0) drawReflectorPosts(c, f);
        blindSpotFloor(c, f, true);
        blindSpotFloor(c, f, false);
        if (classic) { fill(0xffffffff,trackEdge); c.drawPath(trackEdgePath,paint); }
        fill(0xffffffff,track); c.drawPath(trackPath,paint);
        if ((motionMask & MotionOption.FLOW.bit) != 0 && PathFlow.visible(f)) drawPathFlow(c, f);
        if(theme==SceneTheme.MINIMAL && f.speedKph>0 && f.decelLevel>0) deceleration(c,f);
        if (classic) { fill(0xffffffff,centerLine); c.drawPath(centerPath,paint); }
        for(int i=0;i<lanes;i++) {
            if(!(f.laneProb[i]>=.5f))continue;
            int alpha=100+Math.round(127*Math.min(1,f.laneProb[i]));
            fill((alpha<<24)|0x00ffffff,lane); c.drawPath(lanePaths[i].projected,paint);
        }
        if (hdLanes != null) {
            for (int i = 0; i < hdLanes.marks.length; i++) {
                HdLaneMatch.Mark mark = hdLanes.marks[i];
                fill(HdLaneStyle.color(mark.type), null);
                c.drawPath(markPaths[i].first, paint);
                if (HdLaneStyle.paired(mark.type)) c.drawPath(markPaths[i].second, paint);
            }
        }
        if (direction != 0 && adjacentLane.count > 0) {
            fill(theme == SceneTheme.DAY ? 0xff123d62 : 0xffc6e6ff, null);
            c.drawPath(laneCueArrow,paint);
        }
    }

    private void buildHdMarkings(double phase) {
        if (markPaths.length < hdLanes.marks.length) markPaths = java.util.Arrays.copyOf(markPaths, hdLanes.marks.length);
        for (int i = 0; i < hdLanes.marks.length; i++) {
            HdLaneMatch.Mark mark = hdLanes.marks[i];
            MarkPath lines = markPaths[i];
            if (lines == null) markPaths[i] = lines = new MarkPath();
            boolean paired = HdLaneStyle.paired(mark.type);
            stripOffset = paired ? .13f : 0;
            hdStroke(lines.first, lines.pattern, mark, true, phase);
            if (paired) {
                stripOffset = -.13f;
                hdStroke(lines.second, lines.pattern, mark, false, phase);
            }
        }
        stripOffset = 0;
    }

    private void hdStroke(Path target, RoadPattern pattern, HdLaneMatch.Mark mark, boolean left, double phase) {
        if (HdLaneStyle.dashed(mark.type, left, mark.reversed)) {
            patternRibbon(pattern, target, mark.x, mark.y, phase, LaneDashes.LENGTH, LaneDashes.PERIOD,
                    theme.laneHalfWidth, .045f);
        } else {
            ribbon(target, mark.x, mark.y, theme.laneHalfWidth, .045f);
        }
    }

    private void drawReflectorPosts(Canvas canvas, RoadFrame frame) {
        reflectorPosts.sample(frame, motionClock.metres());
        if (reflectorPosts.count == 0) return;
        long utc = replayTime >= 0 ? replayWallTime : System.currentTimeMillis();
        boolean night = reflectorPosts.night(frame.nav, utc);
        int body = theme == SceneTheme.DAY ? 0xac666f71 : 0xa8838b8c;
        int cap = night ? 0xe6e6ddbe : theme == SceneTheme.DAY ? 0xb3aab2af : 0xafabb3b1;
        // Group similarly sized strokes. KitKat Canvas can submit all lines or points
        // of one width together, including the subpixel strokes at the horizon.
        java.util.Arrays.fill(postCount, 0);
        for (int i = reflectorPosts.count - 1; i >= 0; i--) {
            float x = reflectorPosts.x[i], y = reflectorPosts.y[i];
            vertex(0, x, y, 0);
            vertex(1, x, y, .78f);
            if (pz[0] < NEAR || pz[1] < NEAR) continue;
            float baseX = screenX(px[0], pz[0]), baseY = screenY(py[0], pz[0]);
            float topX = screenX(px[1], pz[1]), topY = screenY(py[1], pz[1]);
            float radius = focal * .09f / pz[1];
            int band = radius < .875f ? 0 : radius < 1.625f ? 1 : radius < 2.85f ? 2 : 3;
            int n = postCount[band]++;
            float[] lines = postLines[band], heads = postHeads[band];
            lines[4*n] = baseX;
            lines[4*n+1] = baseY;
            lines[4*n+2] = heads[2*n] = topX;
            lines[4*n+3] = heads[2*n+1] = topY;
        }
        postPaint.setColor(body);
        for (int band = 0; band < POST_RADII.length; band++) {
            if (postCount[band] == 0) continue;
            postPaint.setStrokeWidth(1.5f * POST_RADII[band]);
            canvas.drawLines(postLines[band], 0, 4 * postCount[band], postPaint);
        }
        postPaint.setColor(cap);
        for (int band = 0; band < POST_RADII.length; band++) {
            if (postCount[band] == 0) continue;
            postPaint.setStrokeWidth(2 * POST_RADII[band]);
            canvas.drawPoints(postHeads[band], 0, 2 * postCount[band], postPaint);
        }
    }

    private void drawPathFlow(Canvas canvas, RoadFrame frame) {
        // The light shares the ribbon's projection and soft fade at the ego origin.
        // Clip at its exact contour, including segments dropped at the view horizon.
        int saved = canvas.save();
        if (canvas.clipPath(trackPath)) {
            double start = PathFlow.start(motionClock.metres());
            float half = .9f * theme.routeHalfWidth;
            patternRibbon(routeBands, cuePath, frame.pathX, frame.pathY, start,
                    PathFlow.LENGTH, PathFlow.PERIOD, half, .025f);
            fill(0x60ffffff, routeLight);
            canvas.drawPath(cuePath, paint);
            double core = start + (PathFlow.LENGTH - PathFlow.CORE_LENGTH) * .5f;
            patternRibbon(routeBands, cuePath, frame.pathX, frame.pathY, core,
                    PathFlow.CORE_LENGTH, PathFlow.PERIOD, half, .025f);
            fill(0xffffffff, routeLight);
            canvas.drawPath(cuePath, paint);
        }
        canvas.restoreToCount(saved);
    }

    private void blindSpotFloor(Canvas canvas, RoadFrame frame, boolean left) {
        int color = BlindSpotCue.floorColor(frame.carSignals, left);
        if (color == 0) return;
        float l = left ? BlindSpotCue.OUTER : -BlindSpotCue.INNER;
        float r = left ? BlindSpotCue.INNER : -BlindSpotCue.OUTER;
        path = cuePath;
        path.rewind();
        int from = BlindSpotCue.REAR;
        float previousY = 0;
        for (int x = 0; x <= BlindSpotCue.FRONT; x += 2) {
            float y = BlindSpotCue.centerY(frame, x);
            quad(from, previousY+l, previousY+r, x, y+l, y+r, .018f);
            from = x;
            previousY = y;
        }
        finishBand();
        fill(color, null);
        canvas.drawPath(path, paint);
    }

    private void buildLaneCue(RoadFrame frame, int direction, int end) {
        laneCueDirection=direction;
        laneCueEnd=end;
        laneCueBand.rewind();
        laneCueArrow.rewind();
        if (direction == 0 || !adjacentLane.sample(frame,direction,end)) return;

        path=laneCueBand;
        for (int i=1;i<adjacentLane.count;i++) {
            quad(AdjacentLaneCue.distance(i-1), adjacentLane.left[i-1], adjacentLane.right[i-1],
                    AdjacentLaneCue.distance(i), adjacentLane.left[i], adjacentLane.right[i], .015f);
        }
        finishBand();

        path=laneCueArrow;
        for (int i=0;i<ARROW_ALONG.length;i++) {
            float x=11f+.9f*ARROW_ALONG[i]+direction*.44f*ARROW_ACROSS[i];
            float offset=.9f*ARROW_ACROSS[i]-direction*.44f*ARROW_ALONG[i];
            vertex(i,x,adjacentLane.lateralAt(x,offset),.04f);
        }
        addPolygon(ARROW_ALONG.length);
    }

    /** Read only between nearby, valid model samples; never extend the observed path. */
    private static float pathYAt(RoadFrame frame,float at) {
        float[] xs=frame.pathX, ys=frame.pathY;
        if(xs==null || ys==null || xs.length!=ys.length)return Float.NaN;
        for(int i=1;i<xs.length;i++) {
            float from=xs[i-1],to=xs[i];
            if(from<=at && at<=to && to>from && to-from<=12
                    && valid(from,ys[i-1]) && valid(to,ys[i]))
                return ys[i-1]+(ys[i]-ys[i-1])*(at-from)/(to-from);
        }
        return Float.NaN;
    }

    private void deceleration(Canvas canvas,RoadFrame f) {
        path=cuePath;path.rewind();
        int count=f.decelLevel==1?1:3;
        for(int i=0;i<count;i++) {
            float tip=4.8f+2.2f*i, wing=tip+.56f, thickness=.19f;
            float y0=pathYAt(f,tip),y1=pathYAt(f,wing),y2=pathYAt(f,wing+thickness);
            if(!finite(y0) || !finite(y1) || !finite(y2))continue;
            vertex(0,tip,y0,.046f);vertex(1,wing,y1+.58f,.046f);
            vertex(2,wing+thickness,y2+.58f,.046f);
            vertex(3,tip+thickness,y0+(y1-y0)*thickness/.56f,.046f);
            vertex(4,wing+thickness,y2-.58f,.046f);vertex(5,wing,y1-.58f,.046f);
            addPolygon(6);
        }
        fill(count==1?0x9ad7edff:0xb9e0f2ff,null);
        canvas.drawPath(cuePath,paint);
    }

    private void collisionGround(Canvas canvas, RoadFrame frame) {
        collision.ground(frame);
        path = cuePath;
        path.rewind();
        for (int i = 1; i < collision.count; i++) {
            float from = collision.y[i-1], to = collision.y[i];
            quad(collision.x[i-1], from+1.12f, from-1.12f, collision.x[i], to+1.12f, to-1.12f, .05f);
        }
        finishBand();
        fill(0xb3fa3736, null);
        canvas.drawPath(path, paint);
    }

    private void patternRibbon(RoadPattern pattern, Path target, float[] xs, float[] ys,
                               double offset, float length, float period, float half, float z) {
        patternRibbon(pattern,target,xs,ys,offset,length,period,half,z,roadStrip);
    }

    private void patternRibbon(RoadPattern pattern, Path target, float[] xs, float[] ys,
                               double offset, float length, float period, float half, float z, RoadPattern.Strip strip) {
        path = target;
        path.rewind();
        stripHalf = half;
        stripZ = z;
        pattern.set(xs,ys);
        pattern.emit(offset,length,period,strip);
    }

    private void ribbon(Path target,float[] xs,float[] ys,float half,float z) {
        ribbon(target,xs,ys,half,z,roadStrip);
    }

    private void ribbon(Path target,float[] xs,float[] ys,float half,float z,RoadPattern.Strip strip) {
        stripHalf=half;
        stripZ=z;
        path=target;
        path.rewind();
        if (xs==null || ys==null) return;
        int n=Math.min(xs.length,ys.length);
        for (int i=1;i<n;i++) {
            float x0=xs[i-1],x1=xs[i],y0=ys[i-1],y1=ys[i];
            if (valid(x0,y0) && valid(x1,y1) && x1>x0)
                strip.segment(x0,y0,x1,y1);
            else finishBand();
        }
        finishBand();
    }

    // Adjacent observed strips on the same sampling grid have exactly the same
    // union as the exterior contour, provided every intervening lane stays valid.
    private boolean alignedPavement(RoadFrame f,int first,int after) {
        float[] xs=f.laneX[first];
        if(xs==null || xs.length<2) return false;
        for(int laneIndex=first;laneIndex<after;laneIndex++) {
            float[] lx=f.laneX[laneIndex],ly=f.laneY[laneIndex];
            if(lx==null || ly==null || lx.length!=xs.length || ly.length!=xs.length) return false;
            for(int i=0;i<xs.length;i++) {
                if(lx[i]!=xs[i] || !finite(ly[i]) || Math.abs(ly[i])>160) return false;
                if(laneIndex>first) {
                    float span=f.laneY[laneIndex-1][i]-ly[i];
                    if(span<1.6f || span>5.8f)return false;
                }
            }
        }
        float[] l=f.laneY[first],r=f.laneY[after-1];
        for(int i=1;i<xs.length;i++) {
            if(xs[i-1]>=0 && xs[i]<=155 && xs[i]>xs[i-1])
                quad(xs[i-1],l[i-1],r[i-1],xs[i],l[i],r[i],0);
            else finishBand();
        }
        finishBand();
        return true;
    }

    // Paint surface only where two neighbouring confident observations overlap.
    // Independently sampled lines are interpolated within their observed ranges.
    private void joinLanes(float[] ax,float[] ay,float[] bx,float[] by) {
        if(ax==null || ay==null || bx==null || by==null) return;
        int a=0,b=0,na=Math.min(ax.length,ay.length),nb=Math.min(bx.length,by.length);
        while(a+1<na && b+1<nb) {
            float a0=ax[a],a1=ax[a+1],b0=bx[b],b1=bx[b+1];
            boolean va=valid(a0,ay[a]) && valid(a1,ay[a+1]) && a1>a0;
            boolean vb=valid(b0,by[b]) && valid(b1,by[b+1]) && b1>b0;
            if(!va || !vb) { finishBand(); if(!va)a++; if(!vb)b++; continue; }
            float lo=Math.max(a0,b0),hi=Math.min(a1,b1);
            if(hi>lo){
                float ma=(ay[a+1]-ay[a])/(a1-a0),mb=(by[b+1]-by[b])/(b1-b0);
                float yl=ay[a]+(lo-a0)*ma,yr=by[b]+(lo-b0)*mb;
                float el=ay[a]+(hi-a0)*ma,er=by[b]+(hi-b0)*mb;
                if(yl-yr>=1.6f && yl-yr<=5.8f && el-er>=1.6f && el-er<=5.8f)
                    quad(lo,yl,yr,hi,el,er,0);
            }
            if(a1<=b1)a++;
            if(b1<=a1)b++;
        }
    }
}
