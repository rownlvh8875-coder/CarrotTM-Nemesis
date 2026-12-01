package kr.carrot.tmwidget;

import android.content.res.Resources;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

/** Projects the supplied observations onto a perspective view for a bitmap AppWidget. */
public final class RoadRenderer implements NavHud.Projection, SceneryRenderer.Camera {
    private SceneryRenderer sceneryRenderer;
    private PanelBackdrop mapBackdrop;
    private final SceneryRenderer.Credit credit=new SceneryRenderer.Credit();
    private final NavHud navHud = new NavHud();
    private static final Typeface READOUT = Typeface.create("sans-serif-condensed", Typeface.BOLD);
    private static final Typeface LABEL = Typeface.create("sans-serif", Typeface.NORMAL);
    private static final Typeface EMPHASIS = Typeface.create("sans-serif", Typeface.BOLD);
    private static Bitmap egoSprite;
    // The view and widget update on different threads and generally repeat their own sizes.
    private static final ThreadLocal<RoadRenderer[]> CACHED = new ThreadLocal<RoadRenderer[]>() {
        @Override protected RoadRenderer[] initialValue() { return new RoadRenderer[2]; }
    };
    private static final RoadFrame EMPTY = new RoadFrame();
    private final Canvas bitmapCanvas = new Canvas();
    private Canvas canvas = bitmapCanvas;
    private final Path shape = new Path();
    private final RectF rect = new RectF();
    private final Bitmap background;
    private RoadFrame previousRoad;
    private Scenery previousScenery;
    private Bitmap repeatedRoad;
    private Canvas repeatedCanvas;
    private boolean repeatedRoadValid;
    private final Bitmap carTile;
    private final RectF carBounds;
    private final LinearGradient asphalt;
    private final LinearGradient route;
    private final LinearGradient routeEdge;
    private final Typeface statusFont;
    private final Resources resources;
    private float[] leftSide = new float[96], rightSide = new float[96], rows = new float[96];
    private boolean[] retained = new boolean[96];
    private int[] segmentEnds = new int[96];
    private final Paint brush = new Paint(Paint.ANTI_ALIAS_FLAG | Paint.FILTER_BITMAP_FLAG);
    private final float width;
    private final float height;
    private final float unit;
    private final float horizon;
    private final float egoBase;
    private final float metre;

    private RoadRenderer(Resources resources, int w, int h) {
        width = w;
        height = h;
        this.resources = resources;
        unit = Math.min(width / 280f, height / 330f);
        horizon = height * .26f;
        egoBase = height * .87f;
        metre = Math.min(width * .145f, height * .10f);
        statusFont = UiFont.get(resources);

        background = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        canvas.setBitmap(background);
        brush.setShader(new LinearGradient(0, 0, 0, h,
                new int[]{ 0xff101b27, 0xff1c303c, 0xff253540, 0xff192631, 0xff111b25 },
                new float[]{ 0, .22f, .30f, .68f, 1 }, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, w, h, brush);
        brush.setShader(new RadialGradient(w * .5f, horizon, Math.max(w,h) * .74f,
                0x103a939b, 0x45030912, Shader.TileMode.CLAMP));
        canvas.drawRect(0, 0, w, h, brush);

        asphalt = new LinearGradient(0, horizon, 0, egoBase,
                new int[]{ 0xff34454e, 0xff33434d, 0xeb293944, 0x00293944 },
                new float[]{ 0, .48f, .78f, 1 }, Shader.TileMode.CLAMP);
        route = new LinearGradient(0, horizon, 0, egoBase,
                new int[]{ 0x404bccb6, 0x8450c3b3, 0xa722afa0 }, null, Shader.TileMode.CLAMP);
        routeEdge = new LinearGradient(0, horizon, 0, egoBase,
                new int[]{ 0x8258d6c6, 0xdc93e8da, 0xe48af1da }, null, Shader.TileMode.CLAMP);
        float carWidth = 2.02f * metre;
        carBounds = new RectF((float)Math.floor(w*.5f - carWidth*.85f),
                (float)Math.floor(egoBase - carWidth*1.35f),
                (float)Math.ceil(w*.5f + carWidth*.85f), (float)Math.ceil(egoBase + carWidth*.22f));
        carTile = Bitmap.createBitmap(Math.max(1, (int)carBounds.width()),
                Math.max(1,(int)carBounds.height()), Bitmap.Config.ARGB_8888);
        canvas.setBitmap(carTile);
        canvas.save();
        canvas.translate(-carBounds.left,-carBounds.top);
        ego(resources);
        canvas.restore();
        canvas.setBitmap(null);
    }

    public static Bitmap draw(Resources resources, int width, int height, RoadFrame frame,
                              boolean sim, String status) {
        return draw(resources, width, height, frame, sim, status, false);
    }

    static Bitmap draw(Resources resources, int width, int height, RoadFrame frame,
                       boolean sim, String status, boolean compactPixels) {
        int w = Math.max(1, width), h = Math.max(1, height);
        RoadRenderer view = geometry(resources, w, h);
        // Published bitmaps belong to the host and must stay immutable across later draws.
        Bitmap.Config format = compactPixels ? Bitmap.Config.RGB_565 : Bitmap.Config.ARGB_8888;
        Bitmap result = Bitmap.createBitmap(w, h, format);
        view.brush.setDither(compactPixels);
        view.canvas.setBitmap(result);
        try {
            view.scene(frame == null ? EMPTY : frame, sim, status);
        } finally {
            view.canvas.setBitmap(null);
            view.brush.setDither(false);
        }
        return result;
    }

    /** Draw into a caller-owned preview buffer without allocating a new frame bitmap. */
    public static void paintInto(Resources resources, Canvas destination, int w, int h,
                                 RoadFrame frame, boolean sim, String status) {
        if (w <= 0 || h <= 0) return;
        RoadRenderer view = geometry(resources, w, h);
        view.canvas = destination;
        try {
            view.scene(frame == null ? EMPTY : frame, sim, status);
        } finally {
            view.canvas = view.bitmapCanvas;
        }
    }

    /** Place the same readouts over a caller's camera view. */
    public static void paintHud(Resources resources, Canvas destination, int w, int h,
                                RoadFrame frame, boolean sim, String status) {
        if (w <= 0 || h <= 0) return;
        RoadRenderer view = geometry(resources, w, h);
        Canvas previous = view.canvas;
        int saved = destination.save();
        view.canvas = destination;
        try {
            view.header(frame == null ? EMPTY : frame);
            view.navHud.draw(destination,w,h,frame,resources,false);
            if(!sim && frame!=null)view.credit.draw(destination,w,h,frame.scenery,false);
            view.footer(sim, status, view.statusFont);
        } finally {
            view.canvas = previous;
            destination.restoreToCount(saved);
        }
    }

    private static RoadRenderer geometry(Resources resources, int w, int h) {
        RoadRenderer[] slots = CACHED.get();
        RoadRenderer first = slots[0];
        if (first != null && first.resources != resources) {
            // Drop both old configurations/asset managers on a Resources change.
            slots[0] = null;
            slots[1] = null;
            first = null;
        }
        if (first != null && first.width == w && first.height == h) return first;
        RoadRenderer second = slots[1];
        if (second == null || second.width != w || second.height != h) {
            second = new RoadRenderer(resources, w, h);
        }
        slots[1] = first;
        slots[0] = second;
        return second;
    }

    private void paint(int color) {
        brush.setShader(null);
        brush.setStyle(Paint.Style.FILL);
        brush.setColor(color);
    }

    private static boolean finite(float value) {
        return !Float.isNaN(value) && !Float.isInfinite(value);
    }

    private float depth(float forward) {
        return 7.5f / (forward + 7.5f);
    }

    private float groundY(float depth) {
        return horizon + (egoBase - horizon) * depth;
    }

    private float groundX(float left, float depth) {
        return width * .5f - left * metre * depth;
    }

    @Override public void sceneryVertex(float x,float y,float z,float[] out,int i) {
        float d=x+7.5f, scale=7.5f*metre;
        out[i]=width*.5f*d-y*scale;
        out[i+1]=horizon*d+(egoBase-horizon)*7.5f-z*scale;
        out[i+2]=d;
    }
    @Override public float sceneryEyeX(){return -7.5f;}
    @Override public float sceneryEyeY(){return 0;}
    @Override public float sceneryEyeZ(){return (egoBase-horizon)/metre;}
    @Override public float sceneryFocal(){return metre*7.5f;}

    @Override public boolean projectEvent(float forward,float left,float[] screen) {
        float d=depth(forward);
        screen[0]=groundX(left,d);screen[1]=groundY(d);screen[2]=metre*d;
        return true;
    }

    private void scene(RoadFrame frame, boolean sim, String status) {
        // Re-using the base is worthwhile for telemetry-only updates or a static
        // model. Continuously changing paths go directly to the destination.
        boolean repeated=previousRoad!=null && previousScenery==frame.scenery && RoadFrame.sameGeometry(previousRoad,frame);
        if(repeated) {
            if(!repeatedRoadValid) {
                if(repeatedRoad==null) {
                    repeatedRoad=Bitmap.createBitmap((int)width,(int)height,Bitmap.Config.ARGB_8888);
                    repeatedCanvas=new Canvas(repeatedRoad);
                }
                Canvas target=canvas;
                canvas=repeatedCanvas;
                try { ground(frame); } finally { canvas=target; }
                repeatedRoadValid=true;
            }
            paint(Color.WHITE);
            rect.set(0,0,width,height);
            canvas.drawBitmap(repeatedRoad,null,rect,brush);
        } else {
            repeatedRoadValid=false;
            ground(frame);
        }
        previousRoad=frame;
        previousScenery=frame.scenery;
        navHud.markers(canvas,frame,this,width,height,unit);
        if (finite(frame.leadX) && finite(frame.leadY) && frame.leadX > 0 && frame.leadX <= 150) {
            lead(frame.leadX, frame.leadY);
        }
        paint(Color.WHITE);
        canvas.drawBitmap(carTile, null, carBounds, brush);
        header(frame);
        navHud.draw(canvas,width,height,frame,resources,false);
        if(!sim)credit.draw(canvas,width,height,frame.scenery,false);
        footer(sim, status, statusFont);
    }

    private void ground(RoadFrame frame) {
        paint(Color.WHITE);
        rect.set(0, 0, width, height);
        boolean mapped=frame.scenery!=null && frame.scenery.items.length!=0;
        if(mapped && width*height<=250000) {
            if(mapBackdrop==null)mapBackdrop=new PanelBackdrop();
            canvas.drawBitmap(mapBackdrop.image(frame.scenery),null,rect,brush);
        } else {
            canvas.drawBitmap(background, null, rect, brush);
            if(mapped) {
                if(sceneryRenderer==null)sceneryRenderer=new SceneryRenderer();
                sceneryRenderer.draw(canvas,frame.scenery,this,(int)width,(int)height,false);
            }
        }
        int lanes = frame.laneX == null || frame.laneY == null || frame.laneProb == null ? 0 :
                Math.min(frame.laneProb.length, Math.min(frame.laneX.length, frame.laneY.length));
        brush.setShader(asphalt);
        int firstLane = 0;
        while (firstLane < lanes) {
            if (!(frame.laneProb[firstLane] >= .5f)) {
                firstLane++;
                continue;
            }
            int after = firstLane + 1;
            while (after < lanes && frame.laneProb[after] >= .5f) after++;
            if (after-firstLane > 1 && !fillAlignedGroup(frame, firstLane, after)) {
                for (int i=firstLane+1; i<after; i++) {
                    corridor(frame.laneX[i-1], frame.laneY[i-1], frame.laneX[i], frame.laneY[i]);
                }
            }
            firstLane=after;
        }
        paint(Color.WHITE);
        brush.setShader(route);
        strip(frame.pathX, frame.pathY, .70f, .65f * unit, true);
        if (frame.laneX != null && frame.laneY != null && frame.laneProb != null) {
            int count = Math.min(frame.laneProb.length, Math.min(frame.laneX.length, frame.laneY.length));
            for (int i = 0; i < count; i++) {
                float probability = frame.laneProb[i];
                if (!finite(probability) || probability < .5f) continue;
                paint(Color.argb((int) (85 + 140 * Math.min(1, probability)), 214, 230, 232));
                strip(frame.laneX[i], frame.laneY[i], .065f, .6f * unit, false);
            }
        }
    }

    /** Reuse the opaque backdrop between map observations, independently of changing road geometry. */
    private final class PanelBackdrop {
        private final int w=(int)width,h=(int)height;
        private final int tileW=Math.max(1,(w*2+2)/3),tileH=Math.max(1,(h*2+2)/3);
        private final Bitmap sky=Bitmap.createScaledBitmap(background,tileW,tileH,true);
        private final Bitmap tile=Bitmap.createBitmap(tileW,tileH,Bitmap.Config.ARGB_8888);
        private final Bitmap full=Bitmap.createBitmap(w,h,Bitmap.Config.ARGB_8888);
        private final Canvas smallCanvas=new Canvas(tile), fullCanvas=new Canvas(full);
        private final Paint blit=new Paint(Paint.FILTER_BITMAP_FLAG);
        private final RectF bounds=new RectF(0,0,w,h);
        private final SceneryRenderer details=new SceneryRenderer(true);
        private Scenery previous;

        Bitmap image(Scenery scene) {
            if(scene!=previous) {
                smallCanvas.drawBitmap(sky,0,0,null);
                int saved=smallCanvas.save();
                smallCanvas.scale((float)tileW/w,(float)tileH/h);
                details.draw(smallCanvas,scene,RoadRenderer.this,w,h,false);
                smallCanvas.restoreToCount(saved);
                fullCanvas.drawBitmap(tile,null,bounds,blit);
                previous=scene;
            }
            return full;
        }
    }

    private static boolean point(float x, float y) {
        return finite(x) && finite(y) && x >= 0 && x <= 150 && Math.abs(y) < 160;
    }

    /** Break each strip at invalid, reversed or out-of-range samples. */
    private void strip(float[] xs, float[] ys, float halfMetres, float minimumHalfPixels, boolean pathEdges) {
        if (xs == null || ys == null) return;
        int count = Math.min(xs.length, ys.length);
        reserve(count);
        int first = 0;
        while (first < count) {
            if (!point(xs[first], ys[first])) {
                first++;
                continue;
            }
            int end = first + 1;
            while (end < count && point(xs[end], ys[end]) && xs[end] > xs[end - 1]) end++;
            if (end - first > 1) {
                int n=0;
                for (int i = first; i < end; i++) {
                    float d = depth(xs[i]);
                    float center = groundX(ys[i], d);
                    float half = Math.max(minimumHalfPixels, halfMetres * metre * d);
                    leftSide[n]=center-half;
                    rightSide[n]=center+half;
                    rows[n++]=groundY(d);
                }
                int kept = fillRun(n);
                if (pathEdges) drawRouteEdges(kept);
            }
            first = end;
        }
    }

    private int fillRun(int n) {
        if (n < 2) return 0;
        // Simplify both contours together in screen pixels; no world observations are dropped.
        // Straight ribbons need just their endpoints. Keep the largest bend above the tolerance.
        java.util.Arrays.fill(retained,0,n,false);
        retained[0]=true;
        retained[n-1]=true;
        int start=0, stack=1, examined=0;
        segmentEnds[0]=n-1;
        while(stack>0) {
            int end=segmentEnds[stack-1];
            examined+=end-start;
            if(examined>9*n) {
                // Jagged input can defeat simplification; draw the remaining original points.
                java.util.Arrays.fill(retained,start,n,true);
                break;
            }
            int split=farthestPoint(start,end);
            if(split<0) { start=end; stack--; }
            else { retained[split]=true;segmentEnds[stack++]=split; }
        }
        int kept=0;
        for(int i=0;i<n;i++) if(retained[i]) {
            leftSide[kept]=leftSide[i];rightSide[kept]=rightSide[i];rows[kept++]=rows[i];
        }
        shape.rewind();
        shape.moveTo(leftSide[0], rows[0]);
        for (int i=1; i<kept; i++) shape.lineTo(leftSide[i], rows[i]);
        for (int i=kept-1; i>=0; i--) shape.lineTo(rightSide[i], rows[i]);
        shape.close();
        canvas.drawPath(shape, brush);
        return kept;
    }

    private int farthestPoint(int start,int end) {
        if(end-start<2)return -1;
        float left=leftSide[start], right=rightSide[start], row=rows[start];
        float dy=rows[end]-row, dl=leftSide[end]-left, dr=rightSide[end]-right;
        float leftNorm=1/Math.max(.0001f,dy*dy+dl*dl);
        float rightNorm=1/Math.max(.0001f,dy*dy+dr*dr);
        float worst=.28f*.28f;
        int split=-1;
        for(int i=start+1;i<end;i++) {
            float off=rows[i]-row;
            float a=segmentError(leftSide[i]-left,off,dl,dy,leftNorm);
            float b=segmentError(rightSide[i]-right,off,dr,dy,rightNorm);
            float error=Math.max(a,b);
            if(error>worst) { worst=error;split=i; }
        }
        return split;
    }

    private float segmentError(float x,float y,float dx,float dy,float inverseLengthSquared) {
        float t=(x*dx+y*dy)*inverseLengthSquared;
        if(t<=0) return x*x+y*y;
        if(t>=1) { x-=dx; y-=dy; return x*x+y*y; }
        float cross=x*dy-y*dx;
        return cross*cross*inverseLengthSquared;
    }

    // Follow the two projected edges already used for the filled path. Leave its ends open.
    private void drawRouteEdges(int kept) {
        shape.rewind();
        shape.moveTo(leftSide[0], rows[0]);
        for (int i=1; i<kept; i++) shape.lineTo(leftSide[i], rows[i]);
        for (int i=kept-1; i>=0; i--) shape.lineTo(leftSide[i]+edgeInset(i), rows[i]);
        shape.close();
        shape.moveTo(rightSide[0], rows[0]);
        for (int i=1; i<kept; i++) shape.lineTo(rightSide[i], rows[i]);
        for (int i=kept-1; i>=0; i--) shape.lineTo(rightSide[i]-edgeInset(i), rows[i]);
        shape.close();
        brush.setShader(routeEdge);
        canvas.drawPath(shape, brush);
        brush.setShader(route);
    }

    private float edgeInset(int i) {
        float span = rightSide[i] - leftSide[i];
        return Math.min(.5f * span, Math.max(.8f * unit, .06f * span));
    }

    private void reserve(int required) {
        if (required > rows.length) {
            leftSide = new float[required];
            rightSide = new float[required];
            rows = new float[required];
            retained = new boolean[required]; segmentEnds=new int[required];
        }
    }

    // The usual compact model sends all four lane polylines on the same X grid.
    // A single fill avoids seams and overdraw, after checking every intervening span.
    private boolean fillAlignedGroup(RoadFrame frame,int first,int after) {
        float[] x=frame.laneX[first];
        if (x==null || x.length<2) return false;
        for (int lane=first; lane<after; lane++) {
            float[] lx=frame.laneX[lane], ly=frame.laneY[lane];
            if (lx==null || ly==null || lx.length!=x.length || ly.length!=x.length) return false;
        }
        reserve(x.length);
        for (int i=0; i<x.length; i++) {
            for (int lane=first; lane<after; lane++) {
                float y=frame.laneY[lane][i];
                if (frame.laneX[lane][i]!=x[i] || !point(x[i],y) || (i>0 && x[i]<=x[i-1])) return false;
                if (lane>first) {
                    float span=frame.laneY[lane-1][i]-y;
                    if (span<1.6f || span>5.8f) return false;
                }
            }
            saveRow(i,x[i],frame.laneY[first][i],frame.laneY[after-1][i]);
        }
        fillRun(x.length);
        return true;
    }

    // Align the two observed polylines by forward distance. Gaps, crossings and
    // implausible separation break the fill; we never infer either outer shoulder.
    private void corridor(float[] ax, float[] ay, float[] bx, float[] by) {
        if (ax == null || ay == null || bx == null || by == null) return;
        int na=Math.min(ax.length, ay.length), nb=Math.min(bx.length, by.length);
        reserve(na+nb+1);
        int a=0, b=0, n=0;
        float lastX=Float.NaN;
        while (a+1<na && b+1<nb) {
            boolean goodA=point(ax[a],ay[a]) && point(ax[a+1],ay[a+1]) && ax[a+1]>ax[a];
            boolean goodB=point(bx[b],by[b]) && point(bx[b+1],by[b+1]) && bx[b+1]>bx[b];
            if (!goodA || !goodB) {
                fillRun(n); n=0; lastX=Float.NaN;
                if (!goodA) a++;
                if (!goodB) b++;
                continue;
            }
            float aEnd=ax[a+1], bEnd=bx[b+1];
            float start=Math.max(ax[a],bx[b]), end=Math.min(aEnd,bEnd);
            if (end>start) {
                if (start!=lastX) { fillRun(n); n=0; }
                float ma=(ay[a+1]-ay[a])/(aEnd-ax[a]), mb=(by[b+1]-by[b])/(bEnd-bx[b]);
                float a0=ay[a]+ma*(start-ax[a]), b0=by[b]+mb*(start-bx[b]);
                float a1=ay[a]+ma*(end-ax[a]), b1=by[b]+mb*(end-bx[b]);
                if (a0-b0 >= 1.6f && a0-b0 <= 5.8f && a1-b1 >= 1.6f && a1-b1 <= 5.8f) {
                    if (n==0) saveRow(n++,start,a0,b0);
                    saveRow(n++,end,a1,b1);
                } else {
                    fillRun(n); n=0;
                }
                lastX=end;
            }
            if (aEnd<=bEnd) a++;
            if (bEnd<=aEnd) b++;
        }
        fillRun(n);
    }

    private void saveRow(int row,float x,float a,float b) {
        float d=depth(x);
        rows[row]=groundY(d);
        leftSide[row]=groundX(a,d);
        rightSide[row]=groundX(b,d);
    }

    private void lead(float x, float y) {
        float d = depth(x);
        float center = groundX(y, d);
        if (center < 0 || center > width) return;
        float base = groundY(d);
        float w = Math.max(14 * unit, 1.87f * metre * d);
        float h = w * .72f;
        paint(0x95050e14);
        rect.set(center-.58f*w,base-.15f*h,center+.58f*w,base+.12f*h);
        canvas.drawOval(rect,brush);
        // The amber contact arc ties the distance readout to this observation's road position.
        paint(0xcce8c68c);
        brush.setStyle(Paint.Style.STROKE);
        brush.setStrokeWidth(Math.max(.75f, 1.2f*unit));
        rect.set(center-.71f*w,base-.17f*h,center+.71f*w,base+.24f*h);
        canvas.drawArc(rect,15f,150f,false,brush);
        Path body=shape;
        body.rewind();
        body.moveTo(center-.50f*w,base-.10f*h);
        body.lineTo(center-.48f*w,base-.57f*h);
        body.lineTo(center-.32f*w,base-.94f*h);
        body.quadTo(center,base-1.05f*h,center+.32f*w,base-.94f*h);
        body.lineTo(center+.48f*w,base-.57f*h);
        body.lineTo(center+.50f*w,base-.10f*h);
        body.close();
        paint(0xffd4dcdf);
        canvas.drawPath(body,brush);
        paint(0xff354e5e);
        rect.set(center-.32f*w,base-.82f*h,center+.32f*w,base-.54f*h);
        canvas.drawRoundRect(rect,.06f*w,.06f*w,brush);
        paint(0xff526672);
        canvas.drawRect(center-.43f*w,base-.24f*h,center+.43f*w,base-.13f*h,brush);
        paint(0xffea7869);
        canvas.drawRect(center-.46f*w,base-.44f*h,center-.24f*w,base-.33f*h,brush);
        canvas.drawRect(center+.24f*w,base-.44f*h,center+.46f*w,base-.33f*h,brush);

        String range=Math.round(x)+" m";
        float typeSize=12*unit;
        brush.setTypeface(EMPHASIS);
        brush.setTextSize(typeSize);
        float halfWidth=brush.measureText(range)*.5f+5*unit;
        float tagX=Math.max(halfWidth+unit,Math.min(width-halfWidth-unit,center));
        float tagBottom=base-h-3*unit;
        paint(0xee182730);
        rect.set(tagX-halfWidth,tagBottom-16*unit,tagX+halfWidth,tagBottom);
        canvas.drawRoundRect(rect,4*unit,4*unit,brush);
        text(range,tagX,tagBottom-3.5f*unit,typeSize,0xfff6d799,EMPHASIS,Paint.Align.CENTER);
    }

    private static synchronized Bitmap sprite(Resources resources) {
        if (egoSprite == null && resources != null) {
            egoSprite = BitmapFactory.decodeResource(resources, R.drawable.tm_ego_rear);
        }
        return egoSprite;
    }

    private void ego(Resources resources) {
        float w = 2.02f * metre;
        float cx = width * .5f;
        paint(Color.WHITE);
        canvas.save();
        canvas.translate(cx, egoBase - w * .14f);
        canvas.scale(w * .8f, w * .30f);
        brush.setShader(new RadialGradient(0,0,1,0xbc070b11,0x00070b11,Shader.TileMode.CLAMP));
        canvas.drawCircle(0,0,1,brush);
        canvas.restore();
        paint(Color.WHITE);
        Bitmap bitmap = sprite(resources);
        if (bitmap != null) {
            float h = w * bitmap.getHeight() / bitmap.getWidth();
            canvas.drawBitmap(bitmap, null, new RectF(cx-w/2, egoBase-h, cx+w/2, egoBase), brush);
        }
    }

    private void header(RoadFrame frame) {
        float inset = 15 * unit;
        String speed = frame.speedKph >= 0 ? Integer.toString(frame.speedKph) : "–";
        float baseline = 54 * unit;
        text(speed, inset, baseline, 53*unit, 0xfff3f6f6, READOUT, Paint.Align.LEFT);
        float digits = brush.measureText(speed);
        text("km/h", inset+digits+4*unit, baseline, 12*unit, 0xffafc4cb, LABEL, Paint.Align.LEFT);
        if (frame.limitKph > 0 && frame.limitKph <= 250) {
            float r = 17*unit;
            float x = width - inset - r;
            float y = inset + r;
            paint(0xffe2776d);
            canvas.drawCircle(x,y,r,brush);
            paint(0xfff4f2e9);
            canvas.drawCircle(x,y,.82f*r,brush);
            float size = (frame.limitKph < 100 ? 17 : 14)*unit;
            text(Integer.toString(frame.limitKph), x, y+size*.36f, size, 0xff17242d,
                EMPHASIS, Paint.Align.CENTER);
        }
    }

    private void text(String value, float x, float baseline, float size, int color,
                      Typeface type, Paint.Align align) {
        paint(color);
        brush.setTypeface(type);
        brush.setTextSize(size);
        brush.setTextAlign(align);
        canvas.drawText(value,x,baseline,brush);
    }

    private void footer(boolean sim, String status, Typeface statusFont) {
        float inset = 15*unit;
        float baseline = height - 13*unit;
        int color = sim ? 0xffedc78d : 0xff68dbce;
        paint(color);
        canvas.drawCircle(inset+2*unit,baseline-3*unit,2.5f*unit,brush);
        String label = sim ? "SIM" : "LIVE";
        text(label,inset+11*unit,baseline,12*unit,color,EMPHASIS,Paint.Align.LEFT);
        if (status == null || status.length() == 0) return;
        float available = width - 2*inset - brush.measureText(label) - 25*unit;
        if (available < 20*unit) return;
        brush.setTextSize(11*unit);
        brush.setTypeface(statusFont);
        if (brush.measureText(status) > available) {
            int length = brush.breakText(status,true, Math.max(0,available-brush.measureText("…")),null);
            status = status.substring(0,length) + "…";
        }
        text(status,width-inset,baseline,11*unit,0xffaabec6,statusFont,Paint.Align.RIGHT);
    }
}
