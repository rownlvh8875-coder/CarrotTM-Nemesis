package kr.carrot.tmwidget;

import android.content.res.Resources;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;

/** Quiet map backdrop. X is forward, Y left and Z up, in metres. */
final class SceneryRenderer {
    interface Camera {
        /** Homogeneous screen X, screen Y and camera depth. Divide the first two by depth. */
        void sceneryVertex(float x,float y,float z,float[] out,int off);
        float sceneryEyeX();
        float sceneryEyeY();
        float sceneryEyeZ();
        float sceneryFocal();
    }

    static final class Credit {
        private static final String LABEL="© OpenStreetMap contributors";
        private final Paint style=new Paint(Paint.ANTI_ALIAS_FLAG);
        private final RectF rect=new RectF();
        private float size=-1,textWidth;
        void draw(Canvas c,float w,float h,boolean osm,Resources resources,SceneTheme theme) {
            if(!osm || w<52 || h<50)return;
            float fontSize=Math.min(15,Math.max(9,w/68f));
            if(fontSize!=size){size=fontSize;style.setTypeface(UiFont.get(resources));style.setTextSize(size);textWidth=style.measureText(LABEL);}
            float inset=Math.min(w*.03f,10), x=inset;
            float y=w>h?h-inset:h-72*size/12;
            rect.set(x-3,y-size,x+textWidth+3,y+size*.30f);
            style.setColor(theme == SceneTheme.MINIMAL ? theme.overlay.panel : 0xd91a2931);
            c.drawRoundRect(rect,2,2,style);
            style.setColor(theme == SceneTheme.MINIMAL ? theme.overlay.muted : 0xffc5d1d4);
            c.drawText(LABEL,x,y,style);
        }
    }

    private static final float NEAR=.65f;
    private static final int LIMIT=2*SceneryFades.LIMIT, RING=64, COMMANDS=384;
    private final Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path[] paths=new Path[COMMANDS];
    private final int[] colors=new int[COMMANDS];
    private final long[] commandLostAt = new long[COMMANDS];
    private final float[] commandInitialAlpha = new float[COMMANDS];
    private final SceneryFades fades = new SceneryFades();
    private final float[] ring=new float[RING*6], polygon=new float[RING*3];
    private final float[] dx=new float[RING*2+2],dy=new float[RING*2+2];
    private final int[] order=new int[LIMIT];
    private final float[] depth=new float[LIMIT];
    private int used;
    private float width,height;
    private long lostAt = -1;
    private float initialAlpha;
    private SceneTheme theme = SceneTheme.CLASSIC;

    /** Payload of Java draw commands, projection scratch, and the current/fading coordinates.
     * Android does not expose allocated bytes for a Path. */
    void measure(CacheFootprint.RenderBuffers out) {
        CacheFootprint.Payload p = out.scenery;
        p.add(colors);
        p.add(commandLostAt);
        p.add(commandInitialAlpha);
        p.add(ring);
        p.add(polygon);
        p.add(dx);
        p.add(dy);
        p.add(order);
        p.add(depth);
        p.add(facets);
        p.add(fades.lostAt);
        p.add(fades.initialAlpha);
        p.add(fades.osm, fades.osm.length); // Dalvik boolean[] payload, one byte per flag
        Scenery scene = fades.current();
        if (scene.passage != null) p.add(scene.passage.center);
        for (Scenery.Item item : scene.items) out.item(item);
        for (int i = 0; i < fades.count; i++) out.item(fades.items[i]);
    }

    boolean animating() { return fades.count > 0; }
    boolean hasOsm() { return fades.hasOsm(); }
    void reset() {
        fades.reset();
        used = 0;
        width = height = 0;
    }
    void draw(Canvas canvas, Scenery scene, Camera camera, int w, int h, boolean cameraChanged, long now,
              SceneTheme nextTheme) {
        boolean changed = fades.update(scene, now);
        boolean themeChanged = theme != nextTheme;
        theme = nextTheme;
        if (scene.items.length == 0 && fades.count == 0) {
            used = 0;
            return;
        }
        if (changed || cameraChanged || themeChanged || width != w || height != h) {
            width = w;
            height = h;
            used = 0;
            int currentCount = Math.min(scene.items.length, SceneryFades.LIMIT);
            int count = 0;
            for (int i = 0; i < currentCount + fades.count; i++) {
                Scenery.Item item = i < currentCount ? scene.items[i] : fades.items[i - currentCount];
                int vertices = item.x.length;
                if (vertices == 0 || vertices > RING || vertices != item.y.length) continue;
                float x = 0, y = 0;
                for (int j = 0; j < vertices; j++) {
                    x += item.x[j];
                    y += item.y[j];
                }
                if (!finite(x) || !finite(y) || !finite(item.height)) continue;
                float centerX=x/vertices;
                Scenery.Passage passage=scene.passage;
                if (passage!=null && passage.kind!=Scenery.CUTTING && passage.entry<=0 && passage.exit>0
                        && centerX>passage.entry && centerX<passage.exit) continue;
                camera.sceneryVertex(centerX, y / vertices, 0, polygon, 0);
                float key = polygon[2];
                if (item.kind == Scenery.WOOD) key += 10000;
                int at = count;
                while (at > 0 && depth[at-1] < key) {
                    depth[at] = depth[at-1];
                    order[at] = order[at-1];
                    at--;
                }
                order[at] = i;
                depth[at] = key;
                count++;
            }
            for (int i = 0; i < count; i++) {
                int index = order[i];
                boolean current = index < currentCount;
                Scenery.Item item = current ? scene.items[index] : fades.items[index - currentCount];
                lostAt = current ? -1 : fades.lostAt[index - currentCount];
                initialAlpha = current ? 1f : fades.initialAlpha[index - currentCount];
                if (item.kind == Scenery.TREE) tree(item, camera);
                else if (item.kind == Scenery.BUILDING || item.kind == Scenery.WOOD) block(item, camera);
            }
        }
        paint.setStyle(Paint.Style.FILL);
        for (int i = 0; i < used; i++) {
            int alpha = Math.round(VisualFade.alpha(commandLostAt[i], now)
                    * Math.min(scene.alpha, commandInitialAlpha[i]));
            if (alpha == 0) continue;
            paint.setColor(colors[i]);
            paint.setAlpha(alpha);
            canvas.drawPath(paths[i], paint);
        }
    }

    private int command(int color) {
        if(used==COMMANDS)return -1;
        int i=used++;
        if(paths[i]==null) paths[i]=new Path();
        else paths[i].rewind();
        colors[i]=color;
        commandLostAt[i] = lostAt;
        commandInitialAlpha[i] = initialAlpha;
        return i;
    }
    private static boolean finite(float f){return !Float.isNaN(f) && !Float.isInfinite(f);}
    private static int wallColor(int level) {
        switch(level) {
            case 0:return 0xff324451;
            case 1:return 0xff455662;
            case 2:return 0xff58636c;
            default:return 0xff636d73;
        }
    }
    private void vertexFromRing(int dst,int src) {
        System.arraycopy(ring,src*3,polygon,dst*3,3);
    }

    // Clip every polygon to the forward camera half-space before the perspective divide.
    private int clip(int n) {
        int m=0, prev=(n-1)*3;
        for(int i=0;i<n;i++) {
            int k=i*3;float d=polygon[k+2],pd=polygon[prev+2];
            boolean inside=d>=NEAR, had=pd>=NEAR;
            if(had!=inside) {
                float a=(NEAR-pd)/(d-pd);
                dx[m]=(polygon[prev]+a*(polygon[k]-polygon[prev]))/NEAR;
                dy[m++]=(polygon[prev+1]+a*(polygon[k+1]-polygon[prev+1]))/NEAR;
            }
            if(inside) {dx[m]=polygon[k]/d;dy[m++]=polygon[k+1]/d;}
            prev=k;
        }
        if(m<3)return 0;
        float l=dx[0],r=l,t=dy[0],b=t;
        for(int i=1;i<m;i++){l=Math.min(l,dx[i]);r=Math.max(r,dx[i]);t=Math.min(t,dy[i]);b=Math.max(b,dy[i]);}
        return r<0 || b<0 || l>width || t>height || r-l<.55f || b-t<.55f ? 0:m;
    }
    private void append(int cmd,int n) {
        if(cmd<0 || n<3)return;
        Path p=paths[cmd];p.moveTo(dx[0],dy[0]);
        for(int i=1;i<n;i++)p.lineTo(dx[i],dy[i]);
        p.close();
    }
    private void ringTop(int n) {
        System.arraycopy(ring,n*3,polygon,0,n*3);
    }
    private void quad(int a,int b,int c,int d) {
        vertexFromRing(0,a);vertexFromRing(1,b);vertexFromRing(2,c);vertexFromRing(3,d);
    }

    private final int[] facets=new int[4];
    private void block(Scenery.Item f,Camera cam) {
        int n=f.x.length;
        if(n<3)return;
        boolean wood=f.kind==Scenery.WOOD;
        float rise=wood?Math.min(2.5f,Math.max(.6f,f.height*.26f)):Math.min(48f,Math.max(2.2f,f.height));
        float oriented=0, meanDepth=0, nearest=Float.MAX_VALUE, farthest=-Float.MAX_VALUE;
        for(int i=0,j=n-1;i<n;j=i++) {
            float x=f.x[i],y=f.y[i];
            oriented+=f.x[j]*y-x*f.y[j];
            cam.sceneryVertex(x,y,0,ring,i*3);
            cam.sceneryVertex(x,y,rise,ring,(i+n)*3);
            float d=ring[i*3+2]; meanDepth+=d;
            nearest=Math.min(nearest,Math.min(d,ring[(i+n)*3+2]));
            farthest=Math.max(farthest,Math.max(d,ring[(i+n)*3+2]));
        }
        if(farthest<NEAR || nearest>190 || Math.abs(oriented)<.12f)return;
        meanDepth/=n;
        // A quick screen bounding box rejects off-camera buildings before processing their walls.
        if(nearest>=NEAR) {
            float l=Float.MAX_VALUE,r=-l,t=l,b=-l;
            for(int i=0;i<n*6;i+=3){
                float x=ring[i]/ring[i+2],y=ring[i+1]/ring[i+2];
                l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);
            }
            if(l>=width || r<0 || t>=height || b<0 || r-l<1 || b-t<1)return;
        }
        if(wood) {
            System.arraycopy(ring,0,polygon,0,n*3);
            int count=clip(n);
            if(count>0)append(command(theme.sceneryHaze(0xff263e3b,meanDepth)),count);
            ringTop(n);count=clip(n);
            if(count>0)append(command(theme.sceneryHaze(0xff314b43,meanDepth)),count);
            return;
        }
        facets[0]=facets[1]=facets[2]=facets[3]=-1;
        int window=-1;
        float best=0;
        for(int i=0,j=n-1;i<n;j=i++) {
            float ex=f.x[i]-f.x[j],ey=f.y[i]-f.y[j];
            float side=oriented>=0?1:-1;
            float nx=ey*side, ny=-ex*side;
            if((cam.sceneryEyeX()-f.x[j])*nx+(cam.sceneryEyeY()-f.y[j])*ny<=0)continue;
            quad(j,i,i+n,j+n);
            int count=clip(4);
            if(count==0)continue;
            float length=(float)Math.sqrt(ex*ex+ey*ey);
            if(length<=.05f)continue;
            float light=(nx*.31f+ny*.84f)/length;
            int shade=Math.max(0,Math.min(3,(int)((light+1)*2)));
            if(facets[shade]<0)facets[shade]=command(theme.sceneryHaze(wallColor(shade),meanDepth));
            append(facets[shade],count);
            // Window marks are decorative details on a mapped facade, never extra buildings.
            if(theme==SceneTheme.CLASSIC && meanDepth>4 && meanDepth<82 && rise>3.4f && length>=5 && length<60 &&
                    ring[j*3+2]>1 && ring[i*3+2]>1) {
                float area=Math.abs((dx[1]-dx[0])*(dy[2]-dy[0])-(dy[1]-dy[0])*(dx[2]-dx[0]));
                if(area>best && area>90) { best=area;window=i; }
            }
        }
        if(window>=0) windows(f,window,rise,meanDepth,cam);
        if(cam.sceneryEyeZ()>rise) {
            ringTop(n);
            int count=clip(n);
            if(count>0)append(command(theme.sceneryHaze(0xff7c858b,meanDepth)),count);
        }
    }

    private void windows(Scenery.Item f,int end,float h,float depth,Camera cam) {
        int start=(end+f.x.length-1)%f.x.length;
        float x=f.x[start],y=f.y[start],ex=f.x[end]-x,ey=f.y[end]-y;
        int cmd = -1;
        int rows = depth < 64 && h >= 6 ? Math.min(3, (int) (h / 3)) : 1;
        int columns = depth < 58 && Math.hypot(ex, ey) >= 9 ? 4 : 3;
        float rowStep = .73f / rows;
        float columnStep = .82f / columns;
        for (int row = 0; row < rows; row++) {
            float bottom = (.13f + row * rowStep + .21f * rowStep) * h;
            float top = bottom + rowStep * .47f * h;
            for (int column = 0; column < columns; column++) {
                float a = .09f + (column + .18f) * columnStep;
                float b = a + .62f * columnStep;
                cam.sceneryVertex(x+a*ex,y+a*ey,bottom,polygon,0);
                cam.sceneryVertex(x+b*ex,y+b*ey,bottom,polygon,3);
                cam.sceneryVertex(x+b*ex,y+b*ey,top,polygon,6);
                cam.sceneryVertex(x+a*ex,y+a*ey,top,polygon,9);
                int count = clip(4);
                if (count > 0) {
                    if (cmd < 0) cmd = command(theme.sceneryHaze(0xff324956,depth));
                    append(cmd,count);
                }
            }
        }
    }

    private void tree(Scenery.Item f,Camera cam) {
        float x=f.x[0],y=f.y[0],h=Math.min(14,Math.max(2.3f,f.height));
        cam.sceneryVertex(x,y,0,polygon,0);
        cam.sceneryVertex(x,y,h*.69f,polygon,3);
        cam.sceneryVertex(x,y,h*.43f,polygon,6);
        float d=polygon[5];
        if(d<NEAR+1.4f || d>180 || polygon[2]<NEAR || polygon[8]<NEAR)return;
        float cx=polygon[3]/d,cy=polygon[4]/d;
        float scale=cam.sceneryFocal()/d;
        float size=Math.min(3.4f,h*.34f)*scale;
        if(size<1.15f || cx+size<0 || cx-size>width || cy+size<0 || cy-size>height)return;
        float bx=polygon[0]/polygon[2],by=polygon[1]/polygon[2];
        float mx=polygon[6]/polygon[8],my=polygon[7]/polygon[8];
        float trunk=Math.max(.5f,size*.105f);
        int cmd=command(theme.sceneryHaze(0xff646655,d));
        if(cmd>=0) {
            Path p=paths[cmd];p.moveTo(bx-trunk,by);p.lineTo(bx+trunk,by);
            p.lineTo(mx+trunk*.66f,my);p.lineTo(mx-trunk*.66f,my);p.close();
        }
        // Height is a stable attribute; it avoids flickering as local GPS coordinates change.
        float crownWidth=size*(.87f+.045f*((int)(h*11)%4));
        float crownHeight=size*1.02f;
        cmd=command(theme.sceneryHaze(0xff3b594b,d));
        if(cmd>=0) {
            Path p=paths[cmd];float a=crownWidth,b=crownHeight;
            p.moveTo(cx-a*.88f,cy+b*.30f);
            p.cubicTo(cx-a*1.08f,cy+b*.13f,cx-a*.98f,cy-b*.28f,cx-a*.81f,cy-b*.32f);
            p.cubicTo(cx-a*.82f,cy-b*.67f,cx-a*.55f,cy-b*.86f,cx-a*.36f,cy-b*.78f);
            p.cubicTo(cx-a*.17f,cy-b*1.19f,cx+a*.32f,cy-b*1.10f,cx+a*.41f,cy-b*.86f);
            p.cubicTo(cx+a*.69f,cy-b*.95f,cx+a*.91f,cy-b*.53f,cx+a*.88f,cy-b*.29f);
            p.cubicTo(cx+a*1.16f,cy-b*.09f,cx+a*.99f,cy+b*.39f,cx+a*.76f,cy+b*.46f);
            p.cubicTo(cx+a*.59f,cy+b*.78f,cx+a*.33f,cy+b*.81f,cx+a*.11f,cy+b*.73f);
            p.cubicTo(cx-a*.24f,cy+b*.98f,cx-a*.76f,cy+b*.75f,cx-a*.88f,cy+b*.30f);p.close();
        }
        if(theme==SceneTheme.CLASSIC && size>=5) {
            cmd=command(theme.sceneryHaze(0xff50745b,d));
            if(cmd>=0) {
                float a=crownWidth,b=crownHeight;Path p=paths[cmd];
                p.moveTo(cx-a*.67f,cy-b*.24f);
                p.quadTo(cx-a*.64f,cy-b*.78f,cx-a*.32f,cy-b*.65f);
                p.quadTo(cx-a*.12f,cy-b*1.09f,cx+a*.18f,cy-b*.78f);
                p.quadTo(cx+a*.35f,cy-b*.57f,cx+a*.11f,cy-b*.50f);
                p.quadTo(cx-a*.08f,cy-b*.29f,cx-a*.23f,cy-b*.40f);
                p.quadTo(cx-a*.47f,cy-b*.12f,cx-a*.67f,cy-b*.24f);p.close();
            }
        }
    }
}
