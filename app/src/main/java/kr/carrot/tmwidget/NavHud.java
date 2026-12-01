package kr.carrot.tmwidget;

import android.content.res.Resources;
import android.graphics.Canvas;
import android.graphics.Bitmap;
import android.graphics.Rect;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import java.util.Locale;

/** Draws source-reported guidance independently of whether a model scene is available. */
final class NavHud {
    interface Projection {
        /** Screen X/Y and apparent size of a metre at this observed path point. */
        boolean projectEvent(float forward,float left,float[] screen);
    }

    private static final int TEXT=0xffeef5f6, MUTED=0xffb5c9cb, TEAL=0xff80e5cf;
    private static final int PANEL=0xee14252e, EDGE=0xff344b55, CELL=0xff30454e;
    private static final int RED=0xffff8479, GREEN=0xff7ce6a7;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect=new RectF();
    private final Path arrow=new Path();
    private final Paint panelPaint=new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Canvas panelCanvas=new Canvas();
    private final Rect panelCrop=new Rect(), panelTarget=new Rect();
    private Bitmap panel;
    private float cachedWidth,cachedHeight;
    private boolean cachedFullscreen;
    private static final String[] NUMBERS={"1","2","3","4","5","6","7","8","9","10"};
    private final float[] point=new float[2], screen=new float[3];
    private Typeface font;
    private float activeSize=-1;
    private final String[] measuredText=new String[64];
    private final float[] measuredSize=new float[64], measuredWidth=new float[64];
    private NavInfo previous;
    private int action, mask, lamps;
    private String turn="", roadDetail="", turnDistance="", guidance="", laneSummary="", laneDistance="",
            countText="", crossing="", signalDistance="", signalText="";
    private boolean maneuverRow,guideRow,currentRow,crossingRow,signalRow,combinedEvents;
    private static final int STRAIGHT=1, LEFT=2, RIGHT=3, UTURN=4, SLIGHT_L=5, SLIGHT_R=6;

    private static String safe(String s) { return s==null?"":s.trim(); }
    private static String dist(int m) {
        if(m<0)return "";
        if(m<1000)return m+" m";
        int hundred=(m+50)/100;
        return hundred/10+(hundred%10==0?"":"."+hundred%10)+" km";
    }
    private static int turnIcon(String value) {
        String t=value.toLowerCase(Locale.ROOT);
        if(t.contains("금지") || t.contains(" 이후") || t.contains(" 후 ") || t.contains(" then ")) return 0;
        if(t.contains("유턴") || t.equals("u-turn") || t.equals("uturn") || t.equals("u turn"))return UTURN;
        if(t.contains("좌회전") || t.equals("left") || t.equals("turn left"))return LEFT;
        if(t.contains("우회전") || t.equals("right") || t.equals("turn right"))return RIGHT;
        if(t.contains("좌측") || t.contains("왼쪽") || t.equals("slight left") || t.equals("keep left"))return SLIGHT_L;
        if(t.contains("우측") || t.contains("오른쪽") || t.equals("slight right") || t.equals("keep right"))return SLIGHT_R;
        if(t.contains("직진") || t.equals("straight") || t.equals("continue straight"))return STRAIGHT;
        return 0;
    }
    private static String turnLabel(String t,int icon) {
        if(t.isEmpty() || t.charAt(0)>127 || t.length()>24) return t;
        switch(icon) {
            case STRAIGHT:return "직진";
            case LEFT:return "좌회전";
            case RIGHT:return "우회전";
            case UTURN:return "유턴";
            case SLIGHT_L:return "좌측";
            case SLIGHT_R:return "우측";
            default:return t;
        }
    }

    private void update(NavInfo n) {
        if(previous==n)return;
        NavInfo old=previous;
        previous=n;
        if(old==null || old.source!=n.source || !old.turn.equals(n.turn) || !old.road.equals(n.road)
                || (old.turnM>=0)!=(n.turnM>=0)) {
            action=turnIcon(safe(n.turn));
            turn=turnLabel(safe(n.turn),action);
            roadDetail=n.source==NavInfo.BRIDGE && !turn.isEmpty() && !turn.equals(safe(n.road)) ? safe(n.road) : "";
            if(turn.isEmpty())turn=safe(n.road);
            if(turn.isEmpty() && n.turnM>=0)turn="다음 안내";
            maneuverRow=!turn.isEmpty();
        }
        if(old==null || old.turnM!=n.turnM) turnDistance=dist(n.turnM);
        int guideCount=n.guideCount;
        if (old==null || old.guideCount!=guideCount || old.recommendedMask!=n.recommendedMask) {
            mask=guideCount>0 && guideCount<=30 ? n.recommendedMask & ((1<<guideCount)-1) : 0;
            guideRow=guideCount>0;
            guidance=mask!=0?"추천":"안내";
            laneSummary="";
            if(guideRow) {
                StringBuilder s=new StringBuilder();
                if(mask!=0) for(int i=0;i<guideCount;i++) {
                    if ((mask & 1<<i)!=0) { if(s.length()>0)s.append('·'); s.append(i+1); }
                }
                if(s.length()>0)s.append(" / ");
                laneSummary=s.append(guideCount).append("차로").toString();
            }
        }
        if(old==null || old.laneM!=n.laneM) laneDistance=n.laneM==n.turnM?turnDistance:dist(n.laneM);
        if(old==null || old.roadCount!=n.roadCount || old.egoLane!=n.egoLane) {
            currentRow=n.roadCount>0 || n.egoLane>0;
            countText=n.roadCount>0?"현 도로 "+n.roadCount+"차로":"";
            if(n.egoLane>0 && (n.roadCount<=0 || n.egoLane<=n.roadCount)) {
                countText="내 차 추정 "+n.egoLane+(n.roadCount>0?" / 총 "+n.roadCount+"차로":"차로");
            }
        }
        crossingRow=n.junctionM>=0;
        signalRow=n.signalPresent;
        combinedEvents=crossingRow && signalRow && n.signalM>=0 && Math.abs(n.junctionM-n.signalM)<=2;
        if(old==null || old.junctionM!=n.junctionM) crossing=n.junctionM==n.turnM?turnDistance:dist(n.junctionM);
        if(old==null || old.signalM!=n.signalM) signalDistance=n.signalM==n.junctionM?crossing:dist(n.signalM);
        int nextLamps=n.lampKnown?n.lampMask:0;
        if(old!=null && lamps==nextLamps)return;
        lamps=nextLamps;
        StringBuilder s=new StringBuilder("신호");
        if ((lamps & NavInfo.RED)!=0) s.append(" 적색");
        if ((lamps & NavInfo.GREEN)!=0) s.append(" 녹색");
        if ((lamps & NavInfo.LEFT)!=0) s.append(" 좌");
        if ((lamps & NavInfo.RIGHT)!=0) s.append(" 우");
        if ((lamps & NavInfo.UTURN)!=0) s.append(" 유턴");
        signalText=s.toString();
    }

    /** Compact layout sits between the existing speed and limit readouts. */
    void draw(Canvas c,float width,float height,RoadFrame f,Resources res,boolean fullscreen) {
        if(f==null || f.nav==null || f.nav==NavInfo.EMPTY)return;
        NavInfo n=f.nav;
        boolean same=previous!=null && previous.same(n);
        if(same && panel!=null && width==cachedWidth && height==cachedHeight && fullscreen==cachedFullscreen) {
            c.drawBitmap(panel,panelCrop,panelTarget,panelPaint);
            return;
        }
        if(!same) update(n);
        int rows=(maneuverRow?1:0)+(guideRow?1:0)+(currentRow?1:0)+
                (crossingRow && !combinedEvents?1:0)+(signalRow?1:0);
        if(rows==0) { cachedWidth=-1; return; }
        if(font==null)font=UiFont.get(res);
        float u=fullscreen?Math.min(1.70f,Math.min(height/312f,width/385f)):
                Math.min(width/280f,height/330f);
        if(u<=0)return;
        float left,right,top;
        if(fullscreen) {
            float avail=Math.max(0,width-2*Math.min(142*u,width*.25f));
            float w=Math.min(250*u,avail);
            left=(width-w)/2;right=left+w;top=9*u;
        } else {
            float lo=Math.min(width*.47f,110*u),hi=width-52*u;
            float desired=Math.min(175*u,hi-lo);
            left=lo+(hi-lo-desired)/2;right=left+desired;top=6*u;
        }
        if(right-left < 50*u) return;
        float w=(right-left)/u;
        float mainH=maneuverRow?21:0, guideH=guideRow?18:0, lineH=15;
        float h=7+mainH+guideH+(roadDetail.length()>0?13:0)+lineH*((currentRow?1:0)+(crossingRow&&!combinedEvents?1:0)+(signalRow?1:0));
        int ix=(int)Math.floor(left), iy=(int)Math.floor(top);
        int pw=Math.max(1,(int)Math.ceil(right)-ix), ph=Math.max(1,(int)Math.ceil(top+h*u)-iy);
        Canvas output=c;
        if(same) {
            if(panel==null || panel.getWidth()<pw || panel.getHeight()<ph) {
                int prevW=panel==null?0:panel.getWidth(),prevH=panel==null?0:panel.getHeight();
                panel=Bitmap.createBitmap(Math.max(pw,prevW),Math.max(ph,prevH),Bitmap.Config.ARGB_8888);
                panelCanvas.setBitmap(panel);
            }
            panel.eraseColor(0);
            panelCrop.set(0,0,pw,ph);panelTarget.set(ix,iy,ix+pw,iy+ph);
            cachedWidth=width;cachedHeight=height;cachedFullscreen=fullscreen;
            c=panelCanvas;
        } else {
            // Keep continuously changing turn distances on the direct paint path.
            cachedWidth=-1;
        }
        int saved=c.save();
        c.translate(same?left-ix:left,same?top-iy:top);c.scale(u,u);
        box(c,0,0,w,h,5,EDGE);box(c,.65f,.65f,w-.65f,h-.65f,4.6f,PANEL);
        float y=4;
        if(maneuverRow) {
            float start=7;
            if(action!=0) { direction(c,15,y+10,6,action,TEAL);start=27; }
            float rightEdge=w-6;
            float dw=textWidth(turnDistance,12);
            if(dw>0)text(c,turnDistance,rightEdge-dw,y+14,12,TEXT);
            text(c,fit(turn,10.5f,rightEdge-start-(dw>0?dw+4:0)),start,y+13.5f,10.5f,TEAL);
            y+=mainH;
        }
        if(!roadDetail.isEmpty()) {
            text(c,fit(roadDetail,9.5f,w-14),7,y+9,9.5f,MUTED);
            y+=13;
        }
        if(guideRow) {
            float x=7;
            text(c,guidance,x,y+12,9.5f,mask!=0?TEAL:MUTED);
            x+=textWidth(guidance,9.5f)+4;
            float ld=laneDistance.length()>0 && n.laneM!=n.turnM ? textWidth(laneDistance,9):0;
            if(ld>0 && w-x-ld<58)ld=0;
            if(ld>0)text(c,laneDistance,w-6-ld,y+12,9,MUTED);
            float avail=w-x-6-(ld>0?ld+4:0);
            float cw=Math.min(17,(avail-1)/n.guideCount);
            if(mask!=0 && n.guideCount<=10 && cw>=8) {
                for(int i=0;i<n.guideCount;i++) {
                    boolean chosen=(mask & (1<<i))!=0;
                    float cellX=x+i*cw;
                    box(c,cellX,y+1,cellX+cw-1,y+15,2,chosen?TEAL:CELL);
                    String num=NUMBERS[i];
                    float size=cw<11?8:9.5f;
                    text(c,num,cellX+(cw-1-textWidth(num,size))/2,y+11.8f,size,chosen?PANEL:TEXT);
                }
            } else text(c,fit(laneSummary,10.5f,avail),x,y+12,10.5f,mask!=0?TEAL:TEXT);
            y+=guideH;
        }
        if(currentRow) {
            text(c,fit(countText,9.5f,w-14),7,y+10.7f,9.5f,MUTED);y+=lineH;
        }
        if(crossingRow && !combinedEvents) {
            junction(c,12,y+6,4.0f,MUTED);
            pair(c,"교차로",crossing,21,w-6,y+10.8f);y+=lineH;
        }
        if(signalRow) {
            traffic(c,12,y+6,5,lamps);
            String s=!combinedEvents?signalText:lamps==0?"교차로 신호":"교차로"+signalText.substring(2);
            pair(c,s,signalDistance,21,w-6,y+10.8f);
        }
        c.restoreToCount(saved);
        if(same)output.drawBitmap(panel,panelCrop,panelTarget,panelPaint);
    }

    private void pair(Canvas c,String label,String value,float x,float right,float baseline) {
        float d=textWidth(value,10);
        if(d>0)text(c,value,right-d,baseline,10,TEXT);
        text(c,fit(label,10,right-x-(d>0?d+4:0)),x,baseline,10,TEXT);
    }

    /** Point events are symbols attached to the observed path, not reconstructed intersections. */
    void markers(Canvas c,RoadFrame f,Projection camera,float width,float height,float unit) {
        if(f==null || f.nav==null || f.nav==NavInfo.EMPTY || f.pathX==null || f.pathY==null)return;
        NavInfo n=f.nav;
        if(n.junctionM>=0 && !(n.signalPresent && n.signalM>=0 && Math.abs(n.junctionM-n.signalM)<=2))
            marker(c,f,n.junctionM,camera,width,height,unit,false,0);
        if(n.signalPresent && n.signalM>=0)
            marker(c,f,n.signalM,camera,width,height,unit,true,n.lampKnown?n.lampMask:0);
    }
    private void marker(Canvas c,RoadFrame f,int metres,Projection camera,float w,float h,float u,boolean light,int observed) {
        if(metres<0 || metres>150 || !along(f,metres) || !camera.projectEvent(point[0],point[1],screen)) return;
        float x=screen[0], y=screen[1];
        float r=Math.max(4.6f*u,Math.min(9*u,5*u+screen[2]*.13f));
        float cy=y-r*2.4f;
        if(x<r || x>w-r || cy<r || y>=h) return;
        // Offset the badge, not its world anchor, so the lead's range label stays legible.
        float offset=r*2.6f;
        float badgeX=x+offset+r<w?x+offset:x-offset;
        paint(0xffaac8c9);
        p.setStrokeWidth(Math.max(1,u*.9f));c.drawLine(badgeX,cy+r,x,y,p);
        c.drawCircle(x,y,Math.max(1,u*1.4f),p);
        paint(EDGE);c.drawCircle(badgeX,cy,r,p);
        paint(PANEL);c.drawCircle(badgeX,cy,r*.86f,p);
        if(light)traffic(c,badgeX,cy,r*.65f,observed);
        else junction(c,badgeX,cy,r*.55f,TEAL);
    }
    private boolean along(RoadFrame f,float target) {
        int n=Math.min(f.pathX.length,f.pathY.length);
        boolean started=false;
        float px=0,py=0,travel=0;
        for(int i=0;i<n;i++) {
            float x=f.pathX[i],y=f.pathY[i];
            if(Float.isNaN(x) || Float.isNaN(y) || Float.isInfinite(x) || Float.isInfinite(y) ||
                    x>160 || Math.abs(y)>160)return false;
            if(!started) {
                if(x<0)continue;
                px=x;py=y;travel=(float)Math.hypot(x,y);started=true;
                if(Math.abs(travel-target)<.03f){point[0]=x;point[1]=y;return true;}
                if(target<travel)return false;
                continue;
            }
            if(x<=px)return false;
            float segment=(float)Math.hypot(x-px,y-py);
            if(target<=travel+segment) {
                float a=(target-travel)/segment;
                point[0]=px+a*(x-px);point[1]=py+a*(y-py);return true;
            }
            travel+=segment;px=x;py=y;
        }
        return false;
    }

    private void direction(Canvas c,float x,float y,float r,int action,int col) {
        int saved=c.save();c.translate(x,y);c.scale(r/7f,r/7f);
        if(action==LEFT || action==SLIGHT_L)c.scale(-1,1);
        arrow.rewind();
        if(action==UTURN) {
            arrow.moveTo(5,7);arrow.lineTo(5,-1);arrow.cubicTo(5,-9,-6,-9,-6,-1);arrow.lineTo(-6,3);
            arrow.moveTo(-9,0);arrow.lineTo(-6,3);arrow.lineTo(-3,0);
        } else if(action==STRAIGHT) {
            arrow.moveTo(0,7);arrow.lineTo(0,-6);arrow.moveTo(-4,-2);arrow.lineTo(0,-6);arrow.lineTo(4,-2);
        } else if(action==SLIGHT_L || action==SLIGHT_R) {
            arrow.moveTo(-4,7);arrow.lineTo(-4,2);arrow.lineTo(5,-6);arrow.moveTo(-1,-6);arrow.lineTo(5,-6);arrow.lineTo(5,0);
        } else {
            arrow.moveTo(-4,7);arrow.lineTo(-4,-2);arrow.lineTo(6,-2);
            arrow.moveTo(2,-6);arrow.lineTo(6,-2);arrow.lineTo(2,2);
        }
        paint(col);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(2.3f);
        p.setStrokeJoin(Paint.Join.ROUND);p.setStrokeCap(Paint.Cap.ROUND);c.drawPath(arrow,p);
        c.restoreToCount(saved);
    }
    private void junction(Canvas c,float x,float y,float r,int color) {
        arrow.rewind();arrow.moveTo(x,y-r);arrow.lineTo(x+r,y);arrow.lineTo(x,y+r);arrow.lineTo(x-r,y);arrow.close();
        paint(color);p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(Math.max(.8f,r*.25f));c.drawPath(arrow,p);
        paint(color);c.drawCircle(x,y,r*.22f,p);
    }
    private void traffic(Canvas c,float x,float y,float r,int m) {
        boolean red=(m&NavInfo.RED)!=0,green=(m&NavInfo.GREEN)!=0;
        if(red && green) {
            paint(RED);c.drawCircle(x-r*.45f,y,r*.5f,p);
            paint(GREEN);c.drawCircle(x+r*.65f,y,r*.5f,p);
        } else {
            int dir=m & (NavInfo.LEFT | NavInfo.RIGHT | NavInfo.UTURN);
            if (!red && !green && (dir==NavInfo.LEFT || dir==NavInfo.RIGHT || dir==NavInfo.UTURN)) {
                direction(c,x,y,r,dir==NavInfo.LEFT?LEFT:dir==NavInfo.RIGHT?RIGHT:UTURN,TEXT);
                return;
            }
            paint(red?RED:green?GREEN:MUTED);
            if(!red && !green){p.setStyle(Paint.Style.STROKE);p.setStrokeWidth(Math.max(.8f,r*.25f));}
            c.drawCircle(x,y,r*.72f,p);
        }
    }
    private void box(Canvas c,float l,float t,float r,float b,float radius,int color) {
        paint(color);rect.set(l,t,r,b);c.drawRoundRect(rect,radius,radius,p);
    }
    private void paint(int color) { p.setStyle(Paint.Style.FILL);p.setColor(color); }
    private void type(float size) {
        if(activeSize<0)p.setTypeface(font);
        if(activeSize!=size){p.setTextSize(size);activeSize=size;}
    }
    private float textWidth(String s,float size) {
        if(s.isEmpty())return 0;
        int slot=(s.hashCode()+(int)(size*4))&63;
        if(size==measuredSize[slot] && s.equals(measuredText[slot]))return measuredWidth[slot];
        type(size); measuredText[slot]=s; measuredSize[slot]=size;
        measuredWidth[slot]=p.measureText(s);return measuredWidth[slot];
    }
    private void text(Canvas c,String s,float x,float y,float size,int col) {
        if(s.isEmpty())return;
        paint(col);type(size);c.drawText(s,x,y,p);
    }
    private String fit(String s,float size,float available) {
        if(available<=0)return "";
        if(textWidth(s,size)<=available)return s;
        float room=Math.max(0,available-textWidth("…",size));
        type(size);
        int n=p.breakText(s,true,room,null);
        return n>0?s.substring(0,n)+"…":"";
    }
}
