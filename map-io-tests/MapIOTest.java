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

    private static void passageMetadata(File root, String tunnel) throws Exception {
        String tags="\"name\":\"산길\",\"tunnel:name\":\"Pine Tunnel\",\"name:ko\":\"솔길\","
                +"\"tunnel:name:ko\":\"솔터널\",\"width\":\"12.5 m\",\"lanes\":\"3\"";
        String tagged=tunnel.replace("\"primary\"", "\"primary\","+tags);
        MapTileIO.Tile tile=parse(doc(tagged));
        Scenery.PassageInfo info=tile.area.features[0].info;
        ok(info.name.equals("솔터널") && info.widthM==12.5f && info.lanes==3, "Korean tunnel name and road dimensions");
        Scenery.PassageInfo reverse=parse(doc(tagged.replace(tags, "\"tunnel:name:ko\":\"솔터널\","
                +"\"name\":\"산길\",\"width\":\"40 ft\""))).area.features[0].info;
        ok(reverse.name.equals("솔터널") && Math.abs(reverse.widthM-12.192f)<.001f, "stable precedence and explicit feet");
        Scenery.PassageInfo unknown=parse(doc(tagged.replace(tags,"\"name\":\"A\\nB\","
                +"\"width\":\"3;8\",\"lanes\":\"2;3\",\"maxwidth\":4"))).area.features[0].info;
        ok(unknown==Scenery.PassageInfo.NONE, "ambiguous tags and vehicle restrictions do not supply dimensions");

        File storage=new File(root,"passage-map");
        SceneryStore.save(storage,tile,11);
        Scenery.PassageInfo saved=SceneryStore.read(storage).find(37.57,126.98).features[0].info;
        ok(saved.name.equals(info.name) && saved.widthM==info.widthM && saved.lanes==info.lanes, "manual map metadata cold reload");
        long key=SceneryWindow.key(37.57,126.98);
        MapTileIO.Box box=SceneryWindow.box(key);
        MapTileIO.Tile live=MapTileIO.readLive(new ByteArrayInputStream(doc(tagged).getBytes("UTF-8")),box);
        DrivingTileCache cache=new DrivingTileCache(root);
        cache.save(key,new SceneryStore.Entry(12,live));
        saved=cache.read(key,13).tile.area.features[0].info;
        ok(saved.name.equals(info.name) && saved.widthM==info.widthM && saved.lanes==info.lanes,"automatic map metadata cold reload");

        // Encode the previous release's actual catalogue and automatic tile layouts.
        for (boolean auto : new boolean[]{false,true}) {
            File file=auto ? new File(new File(root,"driving-scenery-v1"),key+".tile") : storage;
            try (DataOutputStream d=new DataOutputStream(new FileOutputStream(file))) {
                if (auto) { d.writeInt(0x544d4401); d.writeLong(key); }
                else { d.writeInt(0x544d5301); d.writeInt(1); }
                d.writeLong(17); d.writeUTF(STAMP);
                d.writeDouble(box.south); d.writeDouble(box.west); d.writeDouble(box.north); d.writeDouble(box.east);
                d.writeInt(1); d.writeByte(Scenery.TUNNEL); d.writeFloat(0); d.writeInt(2);
                for (double lat : new double[]{37.568,37.572}) { d.writeDouble(lat); d.writeDouble(126.98); }
            }
            Scenery.Area legacy=auto ? cache.read(key,20).tile.area : SceneryStore.read(file).find(37.57,126.98);
            ok(legacy.features[0].kind==Scenery.TUNNEL && legacy.features[0].info==Scenery.PassageInfo.NONE,
                    "legacy mapped passage remains usable");
        }
        cache.clear();
    }

    public static void main(String[] args) throws Exception {
        String contact = " (+https://github.com/rownlvh8875-coder/CarrotTM-Nemesis)";
        okhttp3.Request request = MapHttp.request("[out:json];", "4.1.2", false);
        ok(request.method().equals("POST") && request.url().toString().equals("https://overpass.private.coffee/api/interpreter")
                && ((okhttp3.FormBody)request.body()).value(0).equals("[out:json];"), "POST form sent to published endpoint");
        ok(("TM-Road-View/4.1.2" + contact).equals(MapHttp.request("[out:json];", "4.1.2", false).header("User-Agent")),
                "map request identifies the installed app version");
        ok(("TM-Road-View" + contact).equals(MapHttp.request("[out:json];", null, false).header("User-Agent")),
                "map request keeps a product identifier when version information is unavailable");
        ok(MapHttp.request("query", null, true).url().toString().equals("https://ovp.dresel.systems/api-as/interpreter"), "selected Asia provider");
        String building=way(12,"\"building\":\"yes\",\"height\":\"13 m\"");
        String line="[{\"lat\":37.568,\"lon\":126.98},{\"lat\":37.572,\"lon\":126.98}]";
        String tunnel=way(88,"\"highway\":\"primary\",\"tunnel\":\"yes\"").replace(RING,line);
        passageMetadata(new File(args[0]),tunnel);
        MapTileIO.Tile passage=parse(doc(tunnel));
        ok(passage.area.features[0].kind==Scenery.TUNNEL,"motor road tunnel");
        ok(parse(doc(tunnel.replace("\"primary\"","\"primary\",\"tunnel:name\":\"중앙지하차도\""))).area.features[0].kind
                ==Scenery.UNDERPASS,"named covered underpass");
        ok(parse(doc(tunnel.replace("\"tunnel\":\"yes\"","\"cutting\":\"yes\""))).area.features[0].kind
                ==Scenery.CUTTING,"open cutting");
        rejected(doc(tunnel.replace("\"primary\"","\"footway\"")));
        rejected(doc(tunnel.replace("\"tunnel\":\"yes\"","\"layer\":\"-1\"")));
        rejected(doc(tunnel.replace("\"yes\"","\"culvert\"")));
        File tunnelCache=new File(args[0],"tunnel-cache");
        SceneryStore.save(tunnelCache,passage,10);
        ok(SceneryStore.read(tunnelCache).find(37.57,126.98).features[0].kind==Scenery.TUNNEL,"open line persists");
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
        MapTileIO.Box emptyBounds = MapTileIO.Box.around(37.57, 126.98);
        MapTileIO.Tile empty = MapTileIO.readLive(new ByteArrayInputStream(doc("").getBytes("UTF-8")), emptyBounds);
        ok(empty.area.contains(37.57, 126.98) && empty.area.features.length == 0,
                "a valid empty live response covers this tile so it need not be requested again");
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
        long week = 7L * 24 * 60 * 60 * 1000;
        ok(SceneryStore.due(cache, week+99).length==0, "fresh region not transmitted");
        SceneryStore.Entry[] due = SceneryStore.due(cache, week+100);
        ok(due.length==1 && due[0].tile==t, "only an existing week-old area selected");
        ok("37.5670000,126.9760000,37.5730000,126.9840000".equals(due[0].bounds().query()),
                "send original rectangle, including imported bounds");
        byte[] unchanged = java.nio.file.Files.readAllBytes(cache.toPath());
        SceneryStore.RefreshGuard permitted = () -> {};
        try {
            SceneryStore.refresh(cache,due[0],outer,week+100,() -> { throw new InterruptedIOException("unparked"); });
            throw new AssertionError("lost home connection during commit");
        } catch (InterruptedIOException expected) {}
        for (String base : new String[]{"", "2020-01-01T00:00:00Z"}) {
            try {
                SceneryStore.refresh(cache,due[0],new MapTileIO.Tile(outer.area,base),week+100,permitted);
                throw new AssertionError("replaced known newer OSM data");
            } catch (IOException expected) {}
        }
        ok(Arrays.equals(unchanged, java.nio.file.Files.readAllBytes(cache.toPath()))
                && SceneryStore.areaAt(37.57,126.98)==t.area, "interrupted or stale data keeps disk and RAM");
        ok(SceneryStore.refresh(cache,due[0],outer,week+100,permitted), "staged area committed");
        ok(SceneryStore.read(cache).newestMs==week+100 && SceneryStore.due(cache,week+101).length==0,
                "fresh region suppressed on next parking event");
        SceneryStore.Entry stale = SceneryStore.due(cache,2*week+100)[0];
        SceneryStore.save(cache,outer,102);
        ok(!SceneryStore.refresh(cache,stale,t,week+101,permitted), "concurrent manual replace wins");
        SceneryStore.Entry evicted = SceneryStore.due(cache,week+102)[0];
        ok(SceneryStore.read(cache).areas==1 && SceneryStore.areaAt(37.57,126.98).features.length==1,"replace same zone");
        for(int i=1;i<=5;i++) {
            String shifted=plain.replace("37.57,", (37.57+i*.01)+",");
            SceneryStore.save(cache,parse(shifted),102+i);
        }
        loaded=SceneryStore.read(cache);
        ok(loaded.areas==5 && !loaded.covers(37.57,126.98) && loaded.covers(37.62,126.98),"bounded five newest");
        ok(!SceneryStore.refresh(cache,evicted,t,2*week,permitted), "evicted area never resurrected");
        byte[] beforeTrim = java.nio.file.Files.readAllBytes(cache.toPath());
        SceneryStore.trimCache();
        long limit = System.nanoTime() + 3000000000L;
        while (SceneryStore.areaAt(37.62,126.98) != null && System.nanoTime() < limit) Thread.sleep(5);
        ok(SceneryStore.areaAt(37.62,126.98) == null, "trim released cached areas");
        SceneryStore.due(cache, week+200);
        ok(SceneryStore.areaAt(37.62,126.98) != null
                && Arrays.equals(beforeTrim,java.nio.file.Files.readAllBytes(cache.toPath())), "lazy reload after trim preserves map");
        if(args.length>1) {
            MapTileIO.Tile real;
            try(InputStream file=new FileInputStream(args[1])) { real=MapTileIO.read(file,null); }
            SceneryStore.save(cache,real,200);
            Scenery.Area restored=SceneryStore.read(cache).find(real.area.centerLat,real.area.centerLon);
            int[] byKind=new int[Scenery.CUTTING+1];
            for(Scenery.Feature f:restored.features) byKind[f.kind]++;
            ok(restored.features.length==real.area.features.length,"public export cold parse");
            System.out.println("Export round trip: buildings="+byKind[1]+" trees="+byKind[2]+" woods="+byKind[3]+
                    " passages="+(byKind[Scenery.TUNNEL]+byKind[Scenery.UNDERPASS]+byKind[Scenery.CUTTING])+" OSM="+real.osmBase);
        }
        System.out.println("PASS bounded Overpass parsing, relation handling, persistence, refresh and retention");
    }
}
