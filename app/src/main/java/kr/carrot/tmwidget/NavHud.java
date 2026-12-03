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
    private static final int PANEL=0xf013222d, EDGE=0xff3d5562, CELL=0xff293d49;
    private static final int MANEUVER=0xff153938, ACCENT_TILE=0xff9eeab7;
    private static final int ARROW_INK=0xff102a25, SUMMARY=0xff20343e, MARKER_STEM=0xffaac8c9;
    private static final int RED=0xffff8479, GREEN=0xff7ce6a7;
    private static final int WARNING=0xffffd681, WARNING_PANEL=0xff33291c, NEAR_BAR=0xff57d6b8;
    private final Paint p=new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF rect=new RectF();
    private final Path arrow=new Path();
    private final Paint panelPaint=new Paint(Paint.FILTER_BITMAP_FLAG);
    private final Canvas panelCanvas=new Canvas();
    private final Rect panelCrop=new Rect(), panelTarget=new Rect();
    private Bitmap panel;
    private float cachedWidth,cachedHeight,cachedTop;
    private boolean cachedHeld;
    private SceneTheme theme = SceneTheme.CLASSIC;
    private static final String[] NUMBERS={"1","2","3","4","5","6","7","8","9","10"};
    private final float[] point=new float[2], screen=new float[3];
    private Typeface font;
    private float activeSize=-1;
    private final String[] measuredText=new String[64];
    private final float[] measuredSize=new float[64], measuredWidth=new float[64];
    private NavInfo previous;
    private int lastShownDistance = -2;
    private int action, mask, lamps, laneCount, egoLane;
    private String turn="", roadDetail="", turnDistance="", directionNames="", following="", followingNamed="", followingDistance="",
            laneSummary="", laneDistance="", crossing="", signalDistance="", signalText="", remainingDistance="", remainingTime="";
    private boolean maneuverRow, crossingRow, signalRow, combinedEvents;
    private static final int STRAIGHT=1, LEFT=2, RIGHT=3, UTURN=4, SLIGHT_L=5, SLIGHT_R=6;

    void setTheme(SceneTheme next) {
        theme = next;
        cachedWidth = -1;
    }

    private static String safe(String s) { return s==null?"":s.trim(); }
    private static String dist(int m) {
        if(m<0)return "";
        if(m<1000)return m+" m";
        int hundred=(m+50)/100;
        return hundred/10+(hundred%10==0?"":"."+hundred%10)+" km";
    }
    private static String duration(int seconds) {
        if (seconds < 0) return "";
        if (seconds < 60) return "1분 미만";
        int minutes = (seconds + 59) / 60;
        int hours = minutes / 60;
        int remainder = minutes % 60;
        if (hours == 0) return minutes + "분";
        return hours + "시간" + (remainder == 0 ? "" : " " + remainder + "분");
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
            roadDetail=(n.source==NavInfo.BRIDGE || n.source==NavInfo.CARROTMAN) && !turn.isEmpty() && !turn.equals(safe(n.road)) ? safe(n.road) : "";
            if(turn.isEmpty())turn=safe(n.road);
            if(turn.isEmpty() && n.turnM>=0)turn="다음 안내";
            maneuverRow=!turn.isEmpty();
        }
        if(old==null || !old.nearDirection.equals(n.nearDirection) || !old.farDirection.equals(n.farDirection)) {
            directionNames = n.nearDirection.isEmpty() ? n.farDirection : n.nearDirection;
            if(!n.nearDirection.isEmpty() && !n.farDirection.isEmpty() && !n.nearDirection.equals(n.farDirection)) {
                directionNames += " / " + n.farDirection;
            }
        }
        if(old==null || !old.nextTurn.equals(n.nextTurn) || old.nextTurnM!=n.nextTurnM) {
            int separator = n.nextTurn.indexOf(" · ");
            String maneuver = separator < 0 ? n.nextTurn : n.nextTurn.substring(0, separator);
            following = maneuver.isEmpty() || maneuver.equals("다음 안내") ? maneuver : "참고 · " + maneuver;
            followingNamed = separator < 0 ? "" : following + n.nextTurn.substring(separator);
            followingDistance = n.nextTurnM > 0 ? "회전 후 " + dist(n.nextTurnM) : "";
        }
        laneCount=GuidanceDisplay.laneCount(n);
        egoLane=GuidanceDisplay.egoLane(n);
        if (old==null || GuidanceDisplay.laneCount(old)!=laneCount || old.recommendedMask!=n.recommendedMask ||
                GuidanceDisplay.egoLane(old)!=egoLane) {
            mask=n.recommendedMask;
            laneSummary="";
            if(laneCount>0) {
                StringBuilder s=new StringBuilder();
                for(int i=0;i<laneCount;i++) {
                    if ((mask & 1<<i)!=0) { if(s.length()>0)s.append('·'); s.append(i+1); }
                }
                if(s.length()>0)s.append(" / ");
                s.append(laneCount).append("차로");
                if(egoLane>0) s.append(" · 내 차 추정 ").append(egoLane);
                laneSummary=s.toString();
            }
        }
        if(old==null || old.laneM!=n.laneM) laneDistance=dist(n.laneM);
        crossingRow=GuidanceDisplay.showJunction(n);
        signalRow=n.signalPresent;
        combinedEvents=n.junctionM>=0 && signalRow && n.signalM>=0 && Math.abs(n.junctionM-n.signalM)<=2;
        if(old==null || old.junctionM!=n.junctionM) crossing=dist(n.junctionM);
        if(old==null || old.signalM!=n.signalM) signalDistance=n.signalM==n.junctionM?crossing:dist(n.signalM);
        if (old == null || old.remainingM != n.remainingM) remainingDistance = dist(n.remainingM);
        if (old == null || old.remainingSec != n.remainingSec) remainingTime = duration(n.remainingSec);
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

    /** Wide screens keep guidance at the left so the road ahead stays visible. */
    void draw(Canvas c,float width,float height,RoadFrame f,Resources res,float topInset) {
        if(f==null || f.nav==null)return;
        boolean notice = f.guidanceState==GuidanceDisplay.OFF_ROUTE || f.guidanceState==GuidanceDisplay.LOST;
        boolean held = f.guidanceState==GuidanceDisplay.HOLD;
        if(notice) cachedWidth=-1;
        if(!notice && !held && f.nav==NavInfo.EMPTY)return;
        NavInfo n=held ? f.heldCard : f.nav;
        int shown = f.displayTurnM >= 0 ? f.displayTurnM : n.turnM;
        boolean sameNavigation=previous!=null && previous.same(n);
        boolean same=sameNavigation && lastShownDistance == shown;
        if(!sameNavigation) update(n);
        if(lastShownDistance != shown) {
            turnDistance=dist(shown);
            lastShownDistance=shown;
        }
        boolean showSummary = n.hasRouteSummary() && !n.destinationApproach;
        int rows=(maneuverRow?1:0)+(laneCount>0?1:0)+
                (crossingRow && !combinedEvents?1:0)+(signalRow?1:0);
        boolean hasCard = rows>0 || showSummary;
        if(!notice && !held && !hasCard) { cachedWidth=-1; return; }
        if(font==null)font=UiFont.get(res);
        float u = Math.min(1.70f, Math.min(height / 312f, width / 385f));
        if (u <= 0) return;
        boolean compact = theme != SceneTheme.CLASSIC;
        boolean landscape = width >= 640 && width >= 1.45f * height;
        float card = landscape ? Math.min(width * (compact ? .29f : .34f), (compact ? 174 : 204) * u)
                : Math.min((compact ? 224 : 276) * u, Math.max(0, width - 2 * Math.min(142 * u, width * .25f)));
        float left = landscape ? 9 * u : (width - card) / 2;
        float right = left + card;
        float density = res == null ? 1 : res.getDisplayMetrics().density;
        float top = landscape ? Math.max(49 * u, 74 * density) : 9 * u + topInset;
        if(right-left < 50*u) return;
        float w=(right-left)/u;
        if(notice) {
            drawNotice(c,left,top,w,u,f.guidanceState);
            return;
        }
        if(held) {
            drawDelay(c,left,top,w,u);
            top+=23*u;
            if(!hasCard) { cachedWidth=-1; return; }
        }
        if(same && panel!=null && width==cachedWidth && height==cachedHeight && top==cachedTop && held==cachedHeld) {
            drawPanel(c,held);
            return;
        }
        String detail = n.destinationApproach ? n.destinationName : directionNames.isEmpty() ? roadDetail : directionNames;
        boolean showFollowUp = GuidanceDisplay.showFollowUp(n);
        float mainH = !maneuverRow ? 0 : turnDistance.isEmpty() ? 32 : 49;
        float laneH = laneCount>0 ? 21 : 0, lineH = compact ? 13 : 15;
        float detailH = 14, summaryH = 20;
        if (distanceBar(n)) mainH += 8;
        float h=8+mainH+laneH+(detail.isEmpty()?0:detailH)+(showFollowUp?lineH:0)
                +lineH*((crossingRow&&!combinedEvents?1:0)+(signalRow?1:0))
                +(showSummary?summaryH:0);
        int ix=(int)Math.floor(left), iy=(int)Math.floor(top);
        int pw=Math.max(1,(int)Math.ceil(right)-ix), ph=Math.max(1,(int)Math.ceil(top+h*u)-iy);
        Canvas output=c;
        boolean buffered=same || held;
        if(buffered) {
            if(panel==null || panel.getWidth()<pw || panel.getHeight()<ph) {
                int prevW=panel==null?0:panel.getWidth(),prevH=panel==null?0:panel.getHeight();
                panel=Bitmap.createBitmap(Math.max(pw,prevW),Math.max(ph,prevH),Bitmap.Config.ARGB_8888);
                panelCanvas.setBitmap(panel);
            }
            panel.eraseColor(0);
            panelCrop.set(0,0,pw,ph);panelTarget.set(ix,iy,ix+pw,iy+ph);
            cachedWidth=width;cachedHeight=height;cachedTop=top;cachedHeld=held;
            c=panelCanvas;
        } else {
            // Keep continuously changing turn distances on the direct paint path.
            cachedWidth=-1;
        }
        int saved=c.save();
        c.translate(buffered?left-ix:left,buffered?top-iy:top);c.scale(u,u);
        box(c,0,0,w,h,7,EDGE);
        box(c,.65f,.65f,w-.65f,h-.65f,6.45f,PANEL);
        float y=4;
        if (maneuverRow) {
            box(c,4,y,w-4,y+mainH-3,6,MANEUVER);
            float start=10;
            if (action != 0) {
                float size = turnDistance.isEmpty() ? 24 : 36;
                float r = size * .3f;
                box(c,9,y+3,9+size,y+3+size,8,ACCENT_TILE);
                direction(c,9+size*.5f,y+3+size*.5f,r,action,ARROW_INK);
                start=16+size;
            }
            float maxText = w - start - 10;
            if (!turnDistance.isEmpty()) {
                float maximumSize = 26;
                float distanceSize = Math.min(maximumSize, maxText * maximumSize / Math.max(maximumSize, textWidth(turnDistance,maximumSize)));
                text(c,turnDistance,start,y+24,distanceSize,TEXT);
                text(c,fit(turn,13,maxText),start,y+40,13,ACCENT_TILE);
            } else {
                text(c,fit(turn,13,maxText),start,y+(compact ? 19 : 20),13,TEXT);
            }
            if (distanceBar(n)) {
                float barY = y + mainH - 9, l = 9, r = w - 9;
                box(c,l,barY,r,barY+4,2,CELL);
                if (shown > 0) {
                    float end = l + (r - l) * shown / GuidanceDisplay.NEAR_TURN_M;
                    box(c,l,barY,end,barY+4,2,shown<=100?NEAR_BAR:TEAL);
                }
            }
            y+=mainH;
        }
        if(!detail.isEmpty()) {
            text(c,fit(detail,11,w-14),7,y+10.5f,11,TEXT);
            y+=detailH;
        }
        if(showFollowUp) {
            followUp(c,w-6,y+10.8f);
            y+=lineH;
        }
        if(laneCount>0) {
            drawLanes(c,w,y,n);
            y+=laneH;
        }
        if(crossingRow && !combinedEvents) {
            junction(c,12,y+6,4.0f,MUTED);
            pair(c,"교차로",crossing,21,w-6,y+10.8f);y+=lineH;
        }
        if(signalRow) {
            traffic(c,12,y+6,5,lamps);
            String s=!combinedEvents?signalText:lamps==0?"교차로 신호":"교차로"+signalText.substring(2);
            pair(c,s,GuidanceDisplay.sameTurnDistance(n,n.signalM)?"":signalDistance,21,w-6,y+10.8f);
            y+=lineH;
        }
        if (showSummary) routeSummary(c,w,y,summaryH);
        c.restoreToCount(saved);
        if(buffered)drawPanel(output,held);
    }

    private void drawPanel(Canvas c, boolean held) {
        panelPaint.setAlpha(held?166:255);
        c.drawBitmap(panel,panelCrop,panelTarget,panelPaint);
    }

    private void drawDelay(Canvas c, float left, float top, float width, float scale) {
        int saved=c.save();
        c.translate(left,top);
        c.scale(scale,scale);
        box(c,0,0,width,20,5,EDGE);
        box(c,.8f,.8f,width-.8f,19.2f,4,PANEL);
        String label=fit("수신 지연 · 마지막 안내",10.5f,width-16);
        text(c,label,8,14,10.5f,TEXT);
        c.restoreToCount(saved);
    }

    private void drawNotice(Canvas c, float left, float top, float width, float scale, int state) {
        int saved=c.save();
        c.translate(left,top);
        c.scale(scale,scale);
        box(c,0,0,width,49,7,WARNING);
        box(c,.8f,.8f,width-.8f,48.2f,6,WARNING_PANEL);
        box(c,8,9,29,30,5,WARNING);
        text(c,"!",16,25,16,WARNING_PANEL);
        text(c,fit(GuidanceDisplay.noticeTitle(state),15,width-42),35,24,15,WARNING);
        String detail = GuidanceDisplay.noticeDetail(state);
        text(c,fit(detail,10.5f,width-18),9,40,10.5f,WARNING);
        c.restoreToCount(saved);
    }

    private void drawLanes(Canvas c, float width, float y, NavInfo n) {
        String label = mask!=0 ? "추천" : "차로";
        text(c,label,7,y+13,10.5f,mask!=0?TEAL:MUTED);
        float x=12+textWidth(label,10.5f);
        float distanceWidth=GuidanceDisplay.sameTurnDistance(n,n.laneM)?0:textWidth(laneDistance,9);
        if(width-x-distanceWidth<64)distanceWidth=0;
        if(distanceWidth>0)text(c,laneDistance,width-7-distanceWidth,y+13,9,MUTED);
        float available=width-x-7-(distanceWidth>0?distanceWidth+5:0);
        float cell=Math.min(21,available/laneCount);
        if(laneCount>NUMBERS.length || cell<9) {
            text(c,fit(laneSummary,10,available),x,y+13,10,TEXT);
            return;
        }
        for(int i=0;i<laneCount;i++) {
            boolean chosen=(mask & (1<<i))!=0;
            float l=x+i*cell, center=l+(cell-2)/2;
            box(c,l,y+1,l+cell-2,y+20,3,chosen?TEAL:CELL);
            String number=NUMBERS[i];
            float size=cell<13?8:10;
            int ink=chosen?PANEL:TEXT;
            text(c,number,center-textWidth(number,size)/2,y+(i+1==egoLane?11:14),size,ink);
            if(i+1==egoLane) {
                paint(ink);
                c.drawCircle(center,y+15.6f,1.7f,p);
            }
        }
    }

    private void routeSummary(Canvas c, float width, float y, float height) {
        box(c,5,y+3,width-5,y+height,5,SUMMARY);
        float baseline = y + 15;
        text(c,"남은",11,baseline,9,MUTED);
        float start = 16 + textWidth("남은",9);
        float available = width - start - 11;
        boolean both = !remainingDistance.isEmpty() && !remainingTime.isEmpty();
        String primary = remainingDistance.isEmpty() ? remainingTime : remainingDistance;
        String secondary = both ? "예상 " + remainingTime : "";
        float preferredSize = 12;
        float size = both && textWidth(primary,preferredSize) + textWidth(secondary,preferredSize) + 10 > available ? 11 : preferredSize;
        text(c,fit(primary,size,available),start,baseline,size,TEXT);
        if (both) {
            float secondaryWidth = textWidth(secondary,size);
            if (textWidth(primary,size)+secondaryWidth+6 <= available)
                text(c,secondary,width-11-secondaryWidth,baseline,size,ACCENT_TILE);
        }
    }

    private void pair(Canvas c,String label,String value,float x,float right,float baseline) {
        float d=textWidth(value,10);
        if(d>0)text(c,value,right-d,baseline,10,TEXT);
        text(c,fit(label,10,right-x-(d>0?d+4:0)),x,baseline,10,TEXT);
    }

    private void followUp(Canvas c, float right, float baseline) {
        float left = 7, size = 10;
        float distanceWidth = textWidth(followingDistance, size);
        float available = right - left - (distanceWidth > 0 ? distanceWidth + 4 : 0);
        if (distanceWidth > 0) text(c, followingDistance, right-distanceWidth, baseline, size, TEXT);
        if (available <= 0) return;
        // Keep the maneuver and distance intact. Place names only use spare room.
        String label = !followingNamed.isEmpty() && textWidth(followingNamed, size) <= available
                ? followingNamed : following;
        float labelWidth = textWidth(label, size);
        if (labelWidth > available) size *= available / labelWidth;
        text(c, label, left, baseline, size, TEXT);
    }

    private static boolean distanceBar(NavInfo nav) {
        return !nav.suppressManeuver && nav.turnM >= 0 && nav.turnM <= GuidanceDisplay.NEAR_TURN_M;
    }

    /** Point events are symbols attached to the observed path, not reconstructed intersections. */
    void markers(Canvas c,RoadFrame f,Projection camera,float width,float height,float unit) {
        if(f==null || f.nav==null || f.nav==NavInfo.EMPTY || f.pathX==null || f.pathY==null)return;
        if(f.guidanceState==GuidanceDisplay.HOLD)return;
        NavInfo n=f.nav;
        int arrowType = previous != null && previous.turn.equals(n.turn) ? action : turnIcon(n.turn);
        boolean arrowDrawn = !n.suppressManeuver && arrowType >= LEFT
                && turnMarker(c,f,n.turnM,camera,width,height,unit,arrowType);
        if(n.junctionM>=0 && !(arrowDrawn && Math.abs(n.junctionM-n.turnM)<=5)
                && !(n.signalPresent && n.signalM>=0 && Math.abs(n.junctionM-n.signalM)<=2))
            marker(c,f,n.junctionM,camera,width,height,unit,false,0);
        if(n.signalPresent && n.signalM>=0)
            marker(c,f,n.signalM,camera,width,height,unit,true,n.lampKnown?n.lampMask:0);
    }
    private boolean turnMarker(Canvas c,RoadFrame f,int metres,Projection camera,float w,float h,float u,int type) {
        if(!TurnAnchor.locate(f.nav,f.pathX,f.pathY,point) && (metres<0 || metres>150 || !along(f,metres)))return false;
        if(!camera.projectEvent(point[0],point[1],screen))return false;
        float x=screen[0], y=screen[1];
        float r=Math.max(6.4f*u,Math.min(11*u,7*u+screen[2]*.12f));
        if(x<r || x>w-r || y<0 || y>=h)return false;
        float offset=2.25f*r;
        float cy=y-offset>=r ? y-offset : y+offset;
        if(cy>h-r)return false;
        float edge=cy<y ? cy+r : cy-r;
        paint(MARKER_STEM);
        p.setStrokeWidth(Math.max(1,u*.9f));c.drawLine(x,edge,x,y,p);
        c.drawCircle(x,y,Math.max(1,u*1.4f),p);
        box(c,x-r,cy-r,x+r,cy+r,r*.25f,ACCENT_TILE);
        direction(c,x,cy,r*.58f,type,ARROW_INK);
        return true;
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
        paint(MARKER_STEM);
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
    private void paint(int color) {
        if (theme == SceneTheme.DAY) {
            switch (color) {
                case TEXT: color = 0xff182631; break;
                case MUTED: color = 0xff41515e; break;
                case TEAL: color = 0xff145987; break;
                case PANEL: color = 0xfaf6f8fa; break;
                case EDGE: color = 0xffa6afb7; break;
                case CELL: color = 0xffd6dfe6; break;
                case MANEUVER: color = 0xffe5edf4; break;
                case ACCENT_TILE: color = 0xff145987; break;
                case ARROW_INK: color = 0xffffffff; break;
                case SUMMARY: color = 0xffe5edf4; break;
                case MARKER_STEM: color = 0xff374e62; break;
                case RED: color = 0xffb72632; break;
                case GREEN: color = 0xff1b7653; break;
                case WARNING: color = 0xff663e00; break;
                case WARNING_PANEL: color = 0xffffedc7; break;
                case NEAR_BAR: color = 0xff0c4e87; break;
                default: break;
            }
        } else if (theme == SceneTheme.MINIMAL) {
            switch (color) {
                case MUTED: color = 0xffc7c7c7; break;
                case TEAL: color = 0xffa0cbff; break;
                case PANEL: color = 0xf0202020; break;
                case EDGE: color = 0xff474747; break;
                case CELL: color = 0xff393939; break;
                case MANEUVER: color = 0xff292929; break;
                case ACCENT_TILE: color = 0xffafd4ff; break;
                case ARROW_INK: color = 0xff182737; break;
                case SUMMARY: color = 0xff303030; break;
                case MARKER_STEM: color = 0xffd0d0d0; break;
                case NEAR_BAR: color = 0xff59a9ff; break;
                default: break;
            }
        }
        p.setStyle(Paint.Style.FILL);
        p.setColor(color);
    }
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
