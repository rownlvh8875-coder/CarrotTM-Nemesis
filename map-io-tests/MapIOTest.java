package kr.carrot.tmwidget;

import java.io.*;
import java.util.Arrays;

public final class MapIOTest {
    static final String BOX="\"bounds\":{\"south\":37.567,\"west\":126.976,\"north\":37.573,\"east\":126.984},";
    static final String STAMP="2026-11-29T21:21:19Z";
    static final String TREE="{\"type\":\"node\",\"id\":7,\"tags\":{\"natural\":\"tree\"},\"lat\":37.57,\"lon\":126.98}";
    static final String RING="[{\"lat\":37.57,\"lon\":126.98},{\"lat\":37.5701,\"lon\":126.98},"+
            "{\"lat\":37.5701,\"lon\":126.9801},{\"lat\":37.57,\"lon\":126.98}]";
    static String way(int id, String tags) {
        return "{\"type\":\"way\",\"id\":"+id+",\"geometry\":"+RING+",\"tags\":{"+tags+"}}";
    }
    static String polygon(int id, boolean hole) {
        String member="{\"type\":\"way\",\"ref\":12,\"role\":\"outer\",\"geometry\":"+RING+"}";
        return "{\"type\":\"relation\",\"id\":"+id+",\"members\":["+member+
            (hole?","+member.replace("outer","inner").replace(":12,",":13,"):"")+
            "],\"tags\":{\"type\":\"multipolygon\",\"building\":\"yes\",\"building:levels\":\"4\"}}";
    }
    static String doc(String elements) {
        return "{"+BOX+"\"osm3s\":{\"timestamp_osm_base\":\""+STAMP+"\"},\"elements\":["+elements+"]}";
    }
    static MapTileIO.Tile parse(String json) throws IOException {
        return MapTileIO.read(new ByteArrayInputStream(json.getBytes("UTF-8")),null);
    }
    static void rejected(String input) throws Exception {
        try { parse(input); throw new AssertionError("accepted incomplete/invalid source"); }
        catch(IOException expected) {}
    }
    static void ok(boolean condition,String msg) { if(!condition) throw new AssertionError(msg); }

    public static void main(String[] args) throws Exception {
        ok("TM-Road-View/4.1.2".equals(MapHttp.request("[out:json];", "4.1.2").header("User-Agent")),
                "map request identifies the installed app version");
        ok("TM-Road-View".equals(MapHttp.request("[out:json];", null).header("User-Agent")),
                "map request keeps a product identifier when version information is unavailable");
        String building=way(12,"\"building\":\"yes\",\"height\":\"13 m\"");
        String forest=way(26,"\"landuse\":\"forest\"");
        MapTileIO.Tile t=parse(doc(TREE+","+building+","+forest+","+TREE));
        ok(t.area.features.length==3,"typed features and duplicate IDs");
        ok(t.area.features[0].kind==Scenery.TREE && t.area.features[1].height==13 &&
                t.area.features[2].kind==Scenery.WOOD,"native height and wood footprint");
        ok(t.osmBase.equals(STAMP),"source date");
        ok(parse(doc(TREE).replace(STAMP,"2026-99-29T21:21:19Z")).osmBase.isEmpty(),"invalid source date");
        MapTileIO.Tile outer=parse(doc(building+","+polygon(23,false)));
        ok(outer.area.features.length==1 && outer.area.features[0].height==12,"one relation, suppress member");
        MapTileIO.Tile inner=parse(doc(building+","+TREE+","+polygon(23,true)));
        ok(inner.area.features.length==1 && inner.area.features[0].kind==Scenery.TREE,"hole unsupported, outer suppressed");
        rejected(doc(way(12,"\"natural\":\"tree_row\"")));
        rejected(doc(building.replace(RING,RING.replace("126.98}]","126.9807}]"))));
        rejected(doc("").replace("37.573","47.573"));
        rejected(doc(""));
        rejected(doc(TREE).replace("37.57,","90.1,"));
        rejected(doc(TREE).replace("\"elements\":","\"remark\":\"runtime error\",\"elements\":"));
        rejected(doc(TREE)+"{}");
        rejected(doc(TREE).substring(0,doc(TREE).length()-2));
        char[] oversized=new char[MapTileIO.MAX_BYTES+10]; Arrays.fill(oversized,' ');
        rejected(new String(oversized)+doc(TREE));
        String plain="{\"elements\":["+TREE+"]}";
        ok(parse(plain).area.contains(37.57,126.98),"plain Overpass without bounds");
        StringBuilder many=new StringBuilder();
        for(int i=0;i<=MapTileIO.MAX_FEATURES;i++) {
            if(i>0) many.append(',');
            many.append(TREE.replace(":7,", ":"+(i+1)+","));
        }
        rejected(doc(many.toString()));

        File cache=new File(args[0],"roundtrip.bin");
        SceneryStore.save(cache,t,100);
        SceneryStore.Status loaded=SceneryStore.read(cache);
        ok(loaded.areas==1 && loaded.newestMs==100 && loaded.newestOsmBase.equals(STAMP),"saved metadata");
        ok(loaded.find(37.57,126.98).features[1].height==13 && !loaded.covers(35.0,126.98),"cold data/coverage");
        try {
            SceneryStore.save(new File(cache,"impossible-child"),outer,200);
            throw new AssertionError("failed write unexpectedly succeeded");
        } catch(IOException expected) {}
        ok(SceneryStore.areaAt(37.57,126.98).features.length==3 && SceneryStore.read(cache).newestMs==100,
                "failed write leaves memory and disk intact");
        SceneryStore.save(cache,outer,102);
        ok(SceneryStore.read(cache).areas==1 && SceneryStore.areaAt(37.57,126.98).features.length==1,"replace same zone");
        for(int i=1;i<=5;i++) {
            String shifted=plain.replace("37.57,", (37.57+i*.01)+",");
            SceneryStore.save(cache,parse(shifted),102+i);
        }
        loaded=SceneryStore.read(cache);
        ok(loaded.areas==5 && !loaded.covers(37.57,126.98) && loaded.covers(37.62,126.98),"bounded five newest");
        if(args.length>1) {
            MapTileIO.Tile real;
            try(InputStream file=new FileInputStream(args[1])) { real=MapTileIO.read(file,null); }
            SceneryStore.save(cache,real,200);
            Scenery.Area restored=SceneryStore.read(cache).find(real.area.centerLat,real.area.centerLon);
            int[] byKind=new int[4];
            for(Scenery.Feature f:restored.features) byKind[f.kind]++;
            ok(restored.features.length==real.area.features.length,"public export cold parse");
            System.out.println("Export round trip: buildings="+byKind[1]+" trees="+byKind[2]+" woods="+byKind[3]+
                    " OSM="+real.osmBase);
        }
        System.out.println("PASS bounded Overpass parsing, relation handling, persistence, refresh and retention");
    }
}
