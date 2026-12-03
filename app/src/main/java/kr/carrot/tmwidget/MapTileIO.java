package kr.carrot.tmwidget;

import android.util.JsonReader;
import android.util.JsonToken;
import java.io.*;
import java.util.*;

/** Streaming reader for Overpass JSON. All coordinates are WGS84 degrees. */
final class MapTileIO {
    static final int MAX_BYTES = 2 * 1024 * 1024, MAX_FEATURES = 1500, MAX_POINTS = 24000;
    static final class Tile {
        final Scenery.Area area;
        final String osmBase;
        Tile(Scenery.Area area, String osmBase) { this.area = area; this.osmBase = osmBase; }
    }

    static final class Box {
        double south = Double.POSITIVE_INFINITY, west = Double.POSITIVE_INFINITY;
        double north = Double.NEGATIVE_INFINITY, east = Double.NEGATIVE_INFINITY;
        Box() {}
        Box(double s, double w, double n, double e) { south=s; west=w; north=n; east=e; }
        void add(double lat, double lon) {
            south=Math.min(south,lat); north=Math.max(north,lat);
            west=Math.min(west,lon); east=Math.max(east,lon);
        }
        boolean intersects(Box b) {
            return south<=b.north && north>=b.south && west<=b.east && east>=b.west;
        }
        boolean valid() {
            double width = (east-west)*111320*Math.cos(Math.toRadians((south+north)/2));
            return coordinate(south,west) && coordinate(north,east) && north>south && east>west
                    && (north-south)*111320<=2001 && width<=2001;
        }
        static Box around(double lat, double lon) throws IOException {
            if (!coordinate(lat,lon)) throw new IOException("위도와 경도를 확인하세요.");
            double dy=300.0/111320, dx=dy/Math.cos(Math.toRadians(lat));
            Box b = new Box(lat-dy,lon-dx,lat+dy,lon+dx);
            if (!b.valid()) throw new IOException("이 좌표는 저장 가능한 지도 범위를 벗어납니다.");
            return b;
        }
        String query() {
            return String.format(Locale.US, "%.7f,%.7f,%.7f,%.7f", south,west,north,east);
        }
    }

    static boolean coordinate(double lat,double lon) {
        return lat>=-85 && lat<=85 && lon>=-180 && lon<=180;
    }

    private static final class Ring {
        double[] lat=new double[12], lon=new double[12];
        int size;
        void add(double a,double o) {
            if (size==lat.length) {
                lat=Arrays.copyOf(lat,size*2);
                lon=Arrays.copyOf(lon,size*2);
            }
            lat[size]=a; lon[size++]=o;
        }
        boolean line() {
            if (size < 2) return false;
            boolean distinct = false;
            for (int i=0; i<size; i++) {
                if (!coordinate(lat[i],lon[i])) return false;
                distinct |= lat[i] != lat[0] || lon[i] != lon[0];
            }
            return distinct;
        }
        boolean polygon() {
            if (size<4 || lat[0]!=lat[size-1] || lon[0]!=lon[size-1]) return false;
            double area=0;
            for(int i=1;i<size;i++) {
                if(!coordinate(lat[i],lon[i])) return false;
                area+=(lon[i-1]-lon[0])*(lat[i]-lat[0])-(lon[i]-lon[0])*(lat[i-1]-lat[0]);
            }
            return Math.abs(area)>1e-13;
        }
    }

    private static final class Member {
        String type="", role="";
        long id;
        Ring geometry;
    }
    private static final class Element {
        String type="", building="", natural="", landuse="", relationType="", height="", levels="";
        String highway="", tunnel="", cutting="", name="", width="", lanes="";
        int nameRank;
        boolean namedUnderpass;
        void nameTag(String raw, int rank) {
            String value=raw.trim();
            if (!validName(value) || value.isEmpty()) return;
            namedUnderpass |= value.contains("지하차도");
            if (rank>nameRank) {
                name=value;
                nameRank=rank;
            }
        }

        Scenery.PassageInfo passageInfo(int kind) {
            if (!Scenery.isPassage(kind)) return Scenery.PassageInfo.NONE;
            float metres=0;
            if (width.length()<=32) {
                String tag=width.trim().toLowerCase(Locale.US);
                boolean feet=tag.endsWith("ft");
                if (feet || tag.endsWith("m")) tag=tag.substring(0,tag.length()-(feet?2:1)).trim();
                if (tag.matches("[0-9]+(\\.[0-9]+)?")) metres=(float)(numeric(tag)*(feet?.3048:1));
            }
            if (!Scenery.PassageInfo.validWidth(metres)) metres=0;
            String tag=lanes.trim();
            int count=tag.matches("[0-9]{1,2}") ? Integer.parseInt(tag) : 0;
            if (!Scenery.PassageInfo.validLanes(count)) count=0;
            return name.isEmpty() && metres==0 && count==0 ? Scenery.PassageInfo.NONE
                    : new Scenery.PassageInfo(name,metres,count);
        }
        boolean motorRoad() {
            switch (highway) {
                case "motorway": case "trunk": case "primary": case "secondary": case "tertiary":
                case "motorway_link": case "trunk_link": case "primary_link": case "secondary_link":
                case "tertiary_link": case "unclassified": case "residential": case "living_street":
                case "service": return true;
                default: return false;
            }
        }
        long id;
        double lat=Double.NaN,lon=Double.NaN;
        Ring geometry;
        List<Member> members;
        int kind() {
            if ("node".equals(type)) return "tree".equals(natural)?Scenery.TREE:0;
            if ("way".equals(type) && motorRoad()) {
                if ("yes".equals(tunnel) || "building_passage".equals(tunnel))
                    return namedUnderpass ? Scenery.UNDERPASS : Scenery.TUNNEL;
                if ("yes".equals(cutting)) return Scenery.CUTTING;
            }
            if (!building.isEmpty() && !"no".equals(building)) return Scenery.BUILDING;
            return "wood".equals(natural)||"forest".equals(landuse)?Scenery.WOOD:0;
        }
        float metres(int kind) {
            if (kind==Scenery.WOOD || Scenery.isPassage(kind)) return 0;
            double m = height.length()>32?Double.NaN:numeric(height.replaceFirst("(?i)\\s*m\\s*$","").trim());
            if (!(m>0) && kind==Scenery.BUILDING) m=3*numeric(levels);
            if (!(m>0) || Double.isInfinite(m)) m=kind==Scenery.TREE?6:7;
            return (float)Math.min(m,kind==Scenery.TREE?60:500);
        }
    }
    static boolean validName(String name) {
        if (name.length()>96) return false;
        for (int i=0; i<name.length(); i++) {
            char c=name.charAt(i);
            if (Character.isISOControl(c) || Character.getType(c)==Character.FORMAT ||
                    c=='\u2028' || c=='\u2029') return false;
        }
        return true;
    }

    private static double numeric(String s) {
        try { return Double.parseDouble(s); } catch (NumberFormatException ignored) { return Double.NaN; }
    }

    private int inputPoints, elements;
    private boolean sawElements;
    private final List<Element> candidates=new ArrayList<Element>();
    private final HashSet<String> suppressed=new HashSet<String>();
    private String osmBase="";
    private Box declared;

    static Tile read(InputStream stream, Box requested) throws IOException {
        return read(stream, requested, false);
    }

    static Tile readLive(InputStream stream, Box requested) throws IOException {
        if (requested == null || !requested.valid()) throw new IOException("지도 구역을 확인하세요.");
        return read(stream, requested, true);
    }

    private static Tile read(InputStream stream, Box requested, boolean allowEmpty) throws IOException {
        try {
            MapTileIO parser=new MapTileIO();
            JsonReader json=new JsonReader(new InputStreamReader(new Limited(stream),"UTF-8"));
            json.beginObject();
            while(json.hasNext()) {
                String name=json.nextName();
                if ("elements".equals(name)) parser.elements(json);
                else if ("bounds".equals(name)) parser.declared=readBox(json);
                else if ("osm3s".equals(name)) {
                    json.beginObject();
                    while(json.hasNext()) {
                        if ("timestamp_osm_base".equals(json.nextName())) {
                            String stamp=scalar(json);
                            if(validTimestamp(stamp)) parser.osmBase=stamp;
                        } else json.skipValue();
                    }
                    json.endObject();
                } else if ("remark".equals(name)) {
                    if (!scalar(json).trim().isEmpty()) throw new IOException("지도 서버가 불완전한 응답을 보냈습니다.");
                } else json.skipValue();
            }
            json.endObject();
            if(json.peek()!=JsonToken.END_DOCUMENT || !parser.sawElements)
                throw new IOException("Overpass JSON의 elements 배열을 확인하세요.");
            return parser.result(requested, allowEmpty);
        } catch(IllegalStateException | NumberFormatException malformed) {
            throw new IOException("Overpass JSON 형식을 확인하세요.", malformed);
        }
    }

    private static boolean validTimestamp(String text) {
        if(text.length()>30 || !text.matches("[0-9]{4}-[0-9]{2}-[0-9]{2}T[0-9]{2}:[0-9]{2}:[0-9]{2}(\\.[0-9]{1,9})?Z")) return false;
        java.text.SimpleDateFormat date=new java.text.SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss",Locale.US);
        date.setLenient(false);
        date.setTimeZone(TimeZone.getTimeZone("UTC"));
        return date.parse(text.substring(0,19),new java.text.ParsePosition(0))!=null;
    }

    private static String scalar(JsonReader r) throws IOException {
        JsonToken t=r.peek();
        if(t==JsonToken.NUMBER || t==JsonToken.STRING) return r.nextString();
        r.skipValue(); return "";
    }
    private static double number(JsonReader r) throws IOException { return numeric(scalar(r)); }
    private static long id(JsonReader r) throws IOException {
        try { return Long.parseLong(scalar(r)); } catch(NumberFormatException e) { return 0; }
    }

    private static Box readBox(JsonReader r) throws IOException {
        Box b=new Box();
        r.beginObject();
        while(r.hasNext()) {
            String n=r.nextName();
            if("south".equals(n)) b.south=number(r);
            else if("west".equals(n)) b.west=number(r);
            else if("north".equals(n)) b.north=number(r);
            else if("east".equals(n)) b.east=number(r);
            else r.skipValue();
        }
        r.endObject();
        if(!b.valid()) throw new IOException("저장 구역은 가로·세로 각각 2km 이하여야 합니다.");
        return b;
    }

    private void elements(JsonReader r) throws IOException {
        if(sawElements) throw new IOException("중복된 지도 목록입니다.");
        sawElements=true; r.beginArray();
        while(r.hasNext()) {
            if(++elements>6000) throw tooLarge();
            Element e=new Element(); r.beginObject();
            while(r.hasNext()) {
                String n=r.nextName();
                if("type".equals(n)) e.type=scalar(r);
                else if("id".equals(n)) e.id=id(r);
                else if("lat".equals(n)) e.lat=number(r);
                else if("lon".equals(n)) e.lon=number(r);
                else if("geometry".equals(n)) e.geometry=geometry(r);
                else if("tags".equals(n)) tags(r,e);
                else if("members".equals(n)) e.members=members(r);
                else r.skipValue();
            }
            r.endObject();
            int kind=e.kind();
            if(kind==0||e.id<=0) continue;
            if("relation".equals(e.type) && "multipolygon".equals(e.relationType) && e.members!=null) {
                for(Member m:e.members) if("way".equals(m.type)) suppressed.add(kind+"/"+m.id);
            }
            candidates.add(e);
        }
        r.endArray();
    }

    private static void tags(JsonReader r, Element e) throws IOException {
        r.beginObject();
        while(r.hasNext()) {
            String n=r.nextName();
            if("highway".equals(n)) e.highway=scalar(r);
            else if("tunnel".equals(n)) e.tunnel=scalar(r);
            else if("cutting".equals(n)) e.cutting=scalar(r);
            else if("tunnel:name:ko".equals(n)) e.nameTag(scalar(r),4);
            else if("tunnel:name".equals(n)) e.nameTag(scalar(r),3);
            else if("name:ko".equals(n)) e.nameTag(scalar(r),2);
            else if("name".equals(n)) e.nameTag(scalar(r),1);
            else if("width".equals(n)) e.width=scalar(r);
            else if("lanes".equals(n)) e.lanes=scalar(r);
            else if("building".equals(n)) e.building=scalar(r);
            else if("natural".equals(n)) e.natural=scalar(r);
            else if("landuse".equals(n)) e.landuse=scalar(r);
            else if("type".equals(n)) e.relationType=scalar(r);
            else if("height".equals(n)) e.height=scalar(r);
            else if("building:levels".equals(n)) e.levels=scalar(r);
            else r.skipValue();
        }
        r.endObject();
    }

    private Ring geometry(JsonReader r) throws IOException {
        Ring ring=new Ring();
        r.beginArray();
        while(r.hasNext()) {
            if(++inputPoints>MAX_POINTS*2 || ring.size>=8192) throw tooLarge();
            double a=Double.NaN,o=Double.NaN;
            if(r.peek()==JsonToken.BEGIN_OBJECT) {
                r.beginObject();
                while(r.hasNext()) {
                    String n=r.nextName();
                    if("lat".equals(n)) a=number(r);
                    else if("lon".equals(n)) o=number(r);
                    else r.skipValue();
                }
                r.endObject();
            } else r.skipValue();
            ring.add(a,o);
        }
        r.endArray();
        return ring;
    }

    private List<Member> members(JsonReader r) throws IOException {
        List<Member> members=new ArrayList<Member>();
        r.beginArray();
        while(r.hasNext()) {
            if(members.size()>=1024) throw tooLarge();
            Member m=new Member(); r.beginObject();
            while(r.hasNext()) {
                String n=r.nextName();
                if("type".equals(n)) m.type=scalar(r);
                else if("role".equals(n)) m.role=scalar(r);
                else if("ref".equals(n)) m.id=id(r);
                else if("geometry".equals(n)) m.geometry=geometry(r);
                else r.skipValue();
            }
            r.endObject(); members.add(m);
        }
        r.endArray(); return members;
    }

    private Tile result(Box requested, boolean allowEmpty) throws IOException {
        Box bounds=requested!=null?requested:declared;
        Box extent=new Box();
        List<Scenery.Feature> features=new ArrayList<Scenery.Feature>();
        Set<String> seen=new HashSet<String>();
        for(Element e:candidates) {
            if(!seen.add(e.type+"/"+e.id)) continue;
            int kind=e.kind();
            if("node".equals(e.type)) {
                if(!coordinate(e.lat,e.lon)) continue;
                Ring point=new Ring(); point.add(e.lat,e.lon);
                append(features,extent,bounds,e,point);
            } else if("way".equals(e.type)) {
                if(!suppressed.contains(kind+"/"+e.id) && e.geometry!=null
                        && (Scenery.isPassage(kind) ? e.geometry.line() : e.geometry.polygon()))
                    append(features,extent,bounds,e,e.geometry);
            } else if("relation".equals(e.type) && "multipolygon".equals(e.relationType)
                    && completeOuters(e.members)) {
                for(Member m:e.members) append(features,extent,bounds,e,m.geometry);
            }
        }
        if(features.isEmpty() && !allowEmpty) throw new IOException("저장할 풍경이나 터널·지하차도 정보가 없습니다.");
        if(bounds==null) {
            // Imported plain Overpass JSON has no query rectangle. Limit inferred coverage to its data.
            double margin=.00001;
            bounds=new Box(extent.south-margin, extent.west-margin, extent.north+margin, extent.east+margin);
        }
        if(!bounds.valid()) throw new IOException("구역이 너무 넓습니다. 2km 이하의 구역을 선택하세요.");
        return new Tile(new Scenery.Area(bounds.south,bounds.west,bounds.north,bounds.east,
                features.toArray(new Scenery.Feature[features.size()])),osmBase);
    }

    private static boolean completeOuters(List<Member> ms) {
        if(ms==null || ms.isEmpty()) return false;
        for(Member m:ms) {
            if(!"way".equals(m.type) || !(m.role.isEmpty()||"outer".equals(m.role))
                    || m.geometry==null || !m.geometry.polygon()) return false;
        }
        return true;
    }

    private int outputPoints;
    private void append(List<Scenery.Feature> fs,Box extent,Box bounds,Element e,Ring ring) throws IOException {
        Box box=new Box();
        for(int i=0;i<ring.size;i++) box.add(ring.lat[i],ring.lon[i]);
        if(bounds!=null && !box.intersects(bounds)) return;
        outputPoints+=ring.size;
        if(fs.size()>=MAX_FEATURES || outputPoints>MAX_POINTS) throw tooLarge();
        extent.add(box.south,box.west); extent.add(box.north,box.east);
        int kind=e.kind();
        fs.add(new Scenery.Feature(kind,Arrays.copyOf(ring.lat,ring.size),Arrays.copyOf(ring.lon,ring.size),e.metres(kind),e.passageInfo(kind)));
    }

    private static IOException tooLarge() { return new IOException("지도 데이터가 너무 큽니다. 더 작은 구역을 선택하세요."); }

    private static final class Limited extends FilterInputStream {
        private int bytes;
        Limited(InputStream in) { super(in); }
        private void count(int n) throws IOException { if(n>0 && (bytes+=n)>MAX_BYTES) throw tooLarge(); }
        @Override public int read() throws IOException {
            int v=super.read(); if(v>=0) count(1); return v;
        }
        @Override public int read(byte[] b,int o,int n) throws IOException {
            int got=in.read(b,o,n); count(got); return got;
        }
    }
}
