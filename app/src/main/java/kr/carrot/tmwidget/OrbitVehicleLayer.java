package kr.carrot.tmwidget;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.ColorFilter;
import android.graphics.Paint;
import android.graphics.Rect;
import android.graphics.RectF;
import java.util.Arrays;

/** Small object-local depth buffer. No hardware GL context is needed on KitKat. */
final class OrbitVehicleLayer {
    private final int maxW,maxH;
    private final boolean translateLead;
    private final RectF shifted=new RectF();
    private final Paint filter=new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Rect source=new Rect();
    private final RectF target=new RectF();
    private final float[] clipX=new float[4],clipY=new float[4],clipZ=new float[4];
    private float[] cameraX=new float[0],cameraY=new float[0],depth=new float[0];
    private float[] sx=new float[0],sy=new float[0],inverse=new float[0];
    private int[] pixels;
    private float[] zBuffer;
    private Bitmap tile;
    private float[] previousVertices;
    private byte[] lampFaces;
    private int litLamps;
    private float previousX=Float.NaN,previousY=Float.NaN;
    private float rasterScale;
    private boolean moving;
    private int w,h,stride;

    OrbitVehicleLayer(int maxW,int maxH) { this(maxW,maxH,false); }
    OrbitVehicleLayer(int maxW,int maxH,boolean translateLead) {
        this.maxW=maxW; this.maxH=maxH; this.translateLead=translateLead;
    }
    void invalidate() { previousVertices = null; }

    /** Tile bitmap, colour/depth backing arrays and cached vertex projections; no static input mesh. */
    void measure(CacheFootprint.RenderBuffers out) {
        out.bitmap(tile);
        out.vehicle.add(pixels);
        out.vehicle.add(zBuffer);
        out.vehicle.add(cameraX);
        out.vehicle.add(cameraY);
        out.vehicle.add(depth);
        out.vehicle.add(sx);
        out.vehicle.add(sy);
        out.vehicle.add(inverse);
    }

    void trimCache() {
        // A hardware Canvas can retain the last display list on KitKat. Let its Bitmap die
        // with that reference instead of recycling pixels it may still draw.
        tile = null;
        pixels = null;
        zBuffer = null;
        cameraX = cameraY = depth = sx = sy = inverse = new float[0];
        source.setEmpty();
        invalidate();
    }

    void setLamps(byte[] faces, int lit) {
        if (lampFaces != faces || litLamps != lit) {
            lampFaces = faces;
            litLamps = lit;
            invalidate();
        }
    }

    void setMotion(boolean active) {
        if (moving != active) {
            moving = active;
            invalidate(); // Same pose still needs its new detail level.
        }
    }
    void draw(Canvas canvas,OrbitRenderer camera,float[] xyz,int[] indices,int[] colors,
              float originX,float originY,boolean cameraChanged,int alpha) {
        filter.setAlpha(alpha);
        if(translateLead && !cameraChanged && previousVertices==xyz && (originX!=previousX || originY!=previousY)
                && !source.isEmpty() && shiftIfAccurate(camera,originX,originY)) {
            canvas.drawBitmap(tile,source,shifted,filter);
            return;
        }
        if (cameraChanged || previousVertices!=xyz || originX!=previousX || originY!=previousY) {
            previousVertices=xyz; previousX=originX; previousY=originY;
            prepare(camera,xyz,indices,colors,originX,originY);
        }
        if (!source.isEmpty() && tile!=null) canvas.drawBitmap(tile,source,target,filter);
    }

    // Translate/scale a copy of the neutral lead only while the new observed position
    // projects its eight bounding-box corners within half a pixel of a full reprojection.
    // Clipped tiles and appreciably changed viewpoint, shape or perspective rerasterize.
    private boolean shiftIfAccurate(OrbitRenderer c,float x,float y) {
        if(target.left<1 || target.top<1 || target.right>c.viewportW()-1 || target.bottom>c.viewportH()-1) return false;
        float z0=c.cameraDepth(previousX,previousY,.7f), z1=c.cameraDepth(x,y,.7f);
        if(z0<4 || z1<4) return false;
        float k=z0/z1;
        if(k<.94f || k>1.06f) return false;
        float dx=c.screenX(c.cameraX(x,y),z1)-k*c.screenX(c.cameraX(previousX,previousY),z0);
        float dy=c.screenY(c.cameraY(x,y,.7f),z1)-k*c.screenY(c.cameraY(previousX,previousY,.7f),z0);
        for(int corner=0;corner<8;corner++) {
            float lx=(corner&1)==0?-2.12f:2.12f, ly=(corner&2)==0?-.928f:.928f;
            float lz=(corner&4)==0?0:1.4f;
            float ax=previousX+lx,ay=previousY+ly,bx=x+lx,by=y+ly;
            float a=c.cameraDepth(ax,ay,lz),b=c.cameraDepth(bx,by,lz);
            if(a<OrbitRenderer.near() || b<OrbitRenderer.near()) return false;
            float errX=dx+k*c.screenX(c.cameraX(ax,ay),a)-c.screenX(c.cameraX(bx,by),b);
            float errY=dy+k*c.screenY(c.cameraY(ax,ay,lz),a)-c.screenY(c.cameraY(bx,by,lz),b);
            if(errX*errX+errY*errY>.25f) return false;
        }
        shifted.set(dx+k*target.left,dy+k*target.top,dx+k*target.right,dy+k*target.bottom);
        return true;
    }

    /** Apply a side warning when compositing the tile so a color change can reuse its depth buffer. */
    void setTint(ColorFilter tint) {
        if (filter.getColorFilter() != tint) filter.setColorFilter(tint);
    }

    private void prepare(OrbitRenderer view,float[] xyz,int[] faces,int[] colors,float x0,float y0) {
        source.setEmpty();
        int points=xyz.length/3;
        if (points==0) return;
        if (cameraX.length<points) {
            cameraX=new float[points]; cameraY=new float[points]; depth=new float[points];
            sx=new float[points]; sy=new float[points]; inverse=new float[points];
        }
        float l=Float.POSITIVE_INFINITY,t=l,r=Float.NEGATIVE_INFINITY,b=r;
        int behind=0;
        for(int j=0;j<points;j++) {
            int i=j*3;
            float x=xyz[i]+x0,y=xyz[i+1]+y0,z=xyz[i+2];
            float d=view.cameraDepth(x,y,z);
            cameraX[j]=view.cameraX(x,y); cameraY[j]=view.cameraY(x,y,z); depth[j]=d;
            if(d<OrbitRenderer.near()) { behind++; continue; }
            float xx=view.screenX(cameraX[j],d),yy=view.screenY(cameraY[j],d);
            sx[j]=xx; sy[j]=yy; inverse[j]=1/d;
            l=Math.min(l,xx); r=Math.max(r,xx); t=Math.min(t,yy); b=Math.max(b,yy);
        }
        if(behind==points) return;
        if(behind>0) { l=0;t=0;r=view.viewportW();b=view.viewportH(); }
        l=Math.max(0,(float)Math.floor(l)-1); t=Math.max(0,(float)Math.floor(t)-1);
        r=Math.min(view.viewportW(),(float)Math.ceil(r)+1); b=Math.min(view.viewportH(),(float)Math.ceil(b)+1);
        if(r<=l || b<=t) return;
        int capW = moving ? Math.min(144, maxW/2) : maxW;
        int capH = moving ? Math.min(136, maxH/2) : maxH;
        // The settled ego tile is cached. Two samples per axis give Canvas's bilinear
        // filter four subpixel samples without spending that work on the moving lead.
        float detailScale = moving ? .85f : translateLead ? 1.45f : 2f;
        rasterScale = Math.min(detailScale, Math.min(capW / (r - l), capH / (b - t)));
        w=Math.min(capW,Math.max(1,(int)Math.ceil((r-l)*rasterScale)));
        h=Math.min(capH,Math.max(1,(int)Math.ceil((b-t)*rasterScale)));
        target.set(l,t,l+w/rasterScale,t+h/rasterScale);
        if(tile==null || tile.getWidth()<w || tile.getHeight()<h) {
            int nw=Math.min(maxW,Math.max(tile==null?0:tile.getWidth(),(w+31)&~31));
            int nh=Math.min(maxH,Math.max(tile==null?0:tile.getHeight(),(h+31)&~31));
            tile=Bitmap.createBitmap(nw,nh,Bitmap.Config.ARGB_8888);
            pixels=new int[nw*nh]; zBuffer=new float[nw*nh];
        }
        // Filtering a sub-rectangle can sample a neighbour outside that rect.
        // Clear/upload a transparent guard row and column when reusing a larger tile.
        stride = Math.min(tile.getWidth(),w+1);
        int uploadHeight = Math.min(tile.getHeight(),h+1);
        Arrays.fill(pixels,0,stride*uploadHeight,0);
        Arrays.fill(zBuffer,0,stride*uploadHeight,0f);
        for(int i=0;i<points;i++) if(depth[i]>=OrbitRenderer.near()) {
            sx[i]=(sx[i]-l)*rasterScale; sy[i]=(sy[i]-t)*rasterScale;
        }
        for (int n=0;n<colors.length;n++) {
            int offset=n*3,a=faces[offset],bb=faces[offset+1],c=faces[offset+2];
            int color = litLamps == 0 ? colors[n] : EgoLights.color(colors[n], lampFaces[n], litLamps);
            if (depth[a]>=OrbitRenderer.near() && depth[bb]>=OrbitRenderer.near() && depth[c]>=OrbitRenderer.near()) {
                triangle(sx[a],sy[a],inverse[a],sx[bb],sy[bb],inverse[bb],sx[c],sy[c],inverse[c],color);
            } else if (depth[a]>=OrbitRenderer.near() || depth[bb]>=OrbitRenderer.near() || depth[c]>=OrbitRenderer.near()) {
                clipped(view,a,bb,c,color);
            }
        }
        tile.setPixels(pixels,0,stride,0,0,stride,uploadHeight);
        source.set(0,0,w,h);
    }

    private void clipped(OrbitRenderer view,int a,int b,int c,int color) {
        float near=OrbitRenderer.near();
        int count=0,prev=c;
        for (int slot=0;slot<3;slot++) {
            int curr=slot==0?a:(slot==1?b:c);
            boolean in=depth[curr]>=near,wasIn=depth[prev]>=near;
            if(in!=wasIn){
                float f=(near-depth[prev])/(depth[curr]-depth[prev]);
                float x=cameraX[prev]+f*(cameraX[curr]-cameraX[prev]);
                float y=cameraY[prev]+f*(cameraY[curr]-cameraY[prev]);
                clipX[count]=(view.screenX(x,near)-target.left)*rasterScale;
                clipY[count]=(view.screenY(y,near)-target.top)*rasterScale;
                clipZ[count++]=1/near;
            }
            if(in) { clipX[count]=sx[curr]; clipY[count]=sy[curr]; clipZ[count++]=inverse[curr]; }
            prev=curr;
        }
        for(int i=1;i+1<count;i++)
            triangle(clipX[0],clipY[0],clipZ[0],clipX[i],clipY[i],clipZ[i],
                    clipX[i+1],clipY[i+1],clipZ[i+1],color);
    }

    // Barycentric interpolation of reciprocal camera depth gives perspective-correct
    // occlusion. The nearest fragment wins, independent of source face order.
    private void triangle(float x0,float y0,float z0,float x1,float y1,float z1,
                          float x2,float y2,float z2,int color) {
        float ux=x1-x0,uy=y1-y0,vx=x2-x0,vy=y2-y0;
        float area=ux*vy-uy*vx;
        if(Math.abs(area)<.025f) return;
        int left=Math.max(0,(int)Math.ceil(Math.min(x0,Math.min(x1,x2))-.5f));
        int top=Math.max(0,(int)Math.ceil(Math.min(y0,Math.min(y1,y2))-.5f));
        int right=Math.min(w-1,(int)Math.floor(Math.max(x0,Math.max(x1,x2))-.5f));
        int bottom=Math.min(h-1,(int)Math.floor(Math.max(y0,Math.max(y1,y2))-.5f));
        if(right<left || bottom<top) return;
        float invArea=1/area,aDx=vy*invArea,aDy=-vx*invArea,bDx=-uy*invArea,bDy=ux*invArea;
        float dx=left+.5f-x0,dy=top+.5f-y0;
        float rowA=dx*aDx+dy*aDy,rowB=dx*bDx+dy*bDy,delta1=z1-z0,delta2=z2-z0;
        for(int y=top;y<=bottom;y++) {
            float aa=rowA,bb=rowB;
            int index=y*stride+left;
            for(int x=left;x<=right;x++,index++) {
                if (aa>=-.0001f && bb>=-.0001f && aa+bb<=1.0001f) {
                    float zz=z0+aa*delta1+bb*delta2;
                    if (zz>=zBuffer[index]) { zBuffer[index]=zz; pixels[index]=color; }
                }
                aa+=aDx; bb+=bDx;
            }
            rowA+=aDy; rowB+=bDy;
        }
    }

    /** Neutral vehicle glyph for a lead observation; its make and type are unknown. */
    static final class Generic {
        final float[] xyz=new float[80*3];
        final int[] indices=new int[76*3],colors=new int[76];
        private int vertexCount,faceCount;
        Generic() {
            // Four cross-sections for the body and six points down each beltline.
            float[] x={-2.1f,-1.90f,-1.14f,.82f,1.55f,2.11f};
            float[] width={.72f,.88f,.92f,.92f,.83f,.70f};
            float[] top={.63f,.83f,.85f,.82f,.73f,.59f};
            for(int i=0;i<x.length;i++){
                add(x[i],-width[i],.18f);add(x[i],width[i],.18f);
                add(x[i],width[i],top[i]);add(x[i],-width[i],top[i]);
            }
            for(int i=0;i<x.length-1;i++) {
                int a=i*4,b=a+4;
                quad(a,b,b+3,a+3,0xff718796); quad(a+1,a+2,b+2,b+1,0xff8b9eaa);
                quad(a+3,b+3,b+2,a+2,0xffb8cad0);
            }
            quad(0,3,2,1,0xff81969e);quad(20,21,22,23,0xff92a6ae);
            int rearR=add(-1.55f,-.83f,.83f),rearL=add(-1.55f,.83f,.83f);
            int roofRearR=add(-1.12f,-.68f,1.39f),roofRearL=add(-1.12f,.68f,1.39f);
            int roofFrontR=add(.44f,-.65f,1.40f),roofFrontL=add(.44f,.65f,1.40f);
            int frontR=add(1.04f,-.8f,.82f),frontL=add(1.04f,.8f,.82f);
            quad(rearR,roofRearR,roofRearL,rearL,0xff334a59);
            quad(roofRearR,roofFrontR,roofFrontL,roofRearL,0xffcfdbdc);
            quad(frontR,frontL,roofFrontL,roofFrontR,0xff3c5665);
            quad(rearR,frontR,roofFrontR,roofRearR,0xff253c4a);
            quad(rearL,roofRearL,roofFrontL,frontL,0xff405968);
            light(-2.11f,-.68f,-.40f,0xffef8b74);
            light(-2.11f,.40f,.68f,0xffef8b74);
            light(2.12f,-.64f,-.37f,0xffffebc5);
            light(2.12f,.37f,.64f,0xffffebc5);
            for(float axle:new float[]{-1.32f,1.34f}) {
                wheel(axle,-.928f); wheel(axle,.928f);
            }
        }
        private int add(float x,float y,float z) {
            int i=vertexCount++;
            xyz[3*i]=x;xyz[3*i+1]=y;xyz[3*i+2]=z;
            return i;
        }
        private void wheel(float x,float y) {
            int start=vertexCount;
            for(int i=0;i<8;i++){
                double theta=i*.25*Math.PI;
                add(x+.34f*(float)Math.cos(theta),y,.35f+.34f*(float)Math.sin(theta));
            }
            for(int i=1;i<7;i++) tri(start,start+i,start+i+1,0xff263039);
        }
        private void light(float x,float minY,float maxY,int color) {
            int s=add(x,minY,.43f);
            add(x,maxY,.43f);add(x,maxY,.56f);add(x,minY,.56f);
            quad(s,s+1,s+2,s+3,color);
        }
        private void tri(int a,int b,int c,int color) {
            indices[3*faceCount]=a;indices[3*faceCount+1]=b;indices[3*faceCount+2]=c;
            colors[faceCount++]=color;
        }
        private void quad(int a,int b,int c,int d,int color) {
            tri(a,b,c,color);tri(a,c,d,color);
        }
    }
}
