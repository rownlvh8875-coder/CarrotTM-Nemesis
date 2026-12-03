package kr.carrot.tmwidget;

import android.content.Context;
import android.util.Log;
import java.io.*;
import java.util.ArrayList;
import java.util.List;
import okhttp3.Call;
import okhttp3.Response;

/** Locked disk writes publish a new immutable catalogue after rename. The render path reads RAM. */
final class SceneryStore {
    private static final int LIMIT = 5, LEGACY_MAGIC = 0x544d5301, MAGIC = 0x544d5302;
    private static final String NAME = "scenery-v1.bin";
    private static final Object DISK = new Object();
    interface RefreshGuard { void check() throws IOException; }
    static final class Entry {
        final long saved;
        final MapTileIO.Tile tile;
        // Calculated on the map worker while publishing an immutable entry, never on a frame or sample.
        final long geometryBytes;
        Entry(long saved, MapTileIO.Tile tile) {
            this.saved=saved;
            this.tile=tile;
            CacheFootprint.Payload coords = new CacheFootprint.Payload();
            for (Scenery.Feature f : tile.area.features) {
                coords.add(f.lat);
                coords.add(f.lon);
            }
            for (SceneryProjector.Geometry g : tile.area.index.features) {
                coords.add(g.e);
                coords.add(g.n);
                coords.add(g.station);
            }
            geometryBytes = coords.bytes;
        }
        void measureGeometry(CacheFootprint.Payload out) { out.add(tile.area, geometryBytes); }
        MapTileIO.Box bounds() {
            Scenery.Area a=tile.area;
            return new MapTileIO.Box(a.south,a.west,a.north,a.east);
        }
    }

    static final class Status {
        final boolean ready;
        final int areas;
        final long newestMs;
        final String newestOsmBase;
        private final Entry[] entries;
        private Status(boolean ready, Entry[] entries) {
            this.ready=ready; this.entries=entries; areas=entries.length;
            Entry newest = null;
            for (Entry e : entries) if (newest == null || e.saved > newest.saved) newest = e;
            newestMs = newest == null ? 0 : newest.saved;
            newestOsmBase = newest == null ? "" : newest.tile.osmBase;
        }
        boolean covers(double lat,double lon) { return find(lat,lon)!=null; }
        Scenery.Area find(double lat,double lon) {
            for(Entry entry:entries) if(entry.tile.area.contains(lat,lon)) return entry.tile.area;
            return null;
        }
    }

    private static volatile Status catalog = new Status(false,new Entry[0]);
    private static boolean warming, trimming;
    private static int refreshReaders;
    private static boolean trimAfterRefresh;
    private static volatile Context application;

    // A parked refresh holds Entry identities until commit. Defer disk-cache eviction while
    // it owns that snapshot. All catalogue mutation (including trim) is serialized with DISK.
    static void beginRefresh() { synchronized (DISK) { refreshReaders++; } }
    static void endRefresh() {
        synchronized (DISK) {
            if (--refreshReaders == 0 && trimAfterRefresh) {
                catalog = new Status(false, new Entry[0]);
                trimAfterRefresh = false;
            }
        }
    }

    static synchronized void trimCache() {
        if (trimming) return;
        trimming = true;
        Thread t = new Thread(new Runnable() {
            @Override public void run() {
                try {
                    synchronized (DISK) {
                        if (refreshReaders > 0) trimAfterRefresh = true;
                        else catalog = new Status(false, new Entry[0]);
                    }
                } finally {
                    synchronized (SceneryStore.class) { trimming = false; }
                }
            }
        }, "scenery-trim");
        t.setDaemon(true);
        t.start();
    }

    static void warm(Context ctx) {
        application = ctx.getApplicationContext();
        status(ctx);
    }
    static Scenery.Area areaAt(double lat,double lon) {
        Status current = catalog;
        if (!current.ready && application != null) current = status(application);
        return current.find(lat,lon);
    }
    static Status status(final Context ctx) {
        if(catalog.ready) return catalog;
        synchronized(SceneryStore.class) {
            if(!warming && !catalog.ready) {
                warming=true;
                final Context app=ctx.getApplicationContext();
                Thread t=new Thread(new Runnable() {
                    @Override public void run() {
                        synchronized(DISK) {
                            try { ensureLoaded(file(app)); }
                            catch(IOException bad) {
                                Log.w("TmRoadNav","Saved scenery could not be loaded",bad);
                                // A later explicit write may replace the unreadable catalogue.
                                catalog=new Status(true,new Entry[0]);
                            } finally {
                                synchronized (SceneryStore.class) { warming = false; }
                            }
                        }
                    }
                },"scenery-cache");
                t.setDaemon(true); t.start();
            }
        }
        return catalog;
    }
    static void measureGeometry(CacheFootprint.Payload out) {
        for (Entry entry : catalog.entries) entry.measureGeometry(out);
    }

    static long diskBytes(File filesDir) throws IOException {
        File file = new File(filesDir, NAME);
        if (!file.exists()) return 0;
        if (!file.isFile() || !file.canRead()) throw new IOException("Unreadable scenery catalogue");
        return file.length();
    }

    private static File file(Context c) { return new File(c.getFilesDir(),NAME); }

    static void importJson(Context ctx,InputStream in) throws IOException {
        save(file(ctx),MapTileIO.read(in,null),System.currentTimeMillis());
    }

    static void download(Context ctx,double lat,double lon) throws IOException {
        MapTileIO.Box box=MapTileIO.Box.around(lat,lon);
        save(file(ctx),fetch(request(ctx,box,false),box),System.currentTimeMillis());
    }

    static Call request(Context ctx, MapTileIO.Box box, boolean homeOnly) throws IOException {
        String template;
        try(InputStream in=ctx.getAssets().open("scenery.overpass")) {
            ByteArrayOutputStream bytes=new ByteArrayOutputStream();
            byte[] buffer=new byte[1024]; int n;
            while((n=in.read(buffer))!=-1) bytes.write(buffer,0,n);
            template=bytes.toString("UTF-8");
        }
        return MapHttp.call(ctx,template.replace("{bbox}",box.query()),homeOnly);
    }

    static final class ServerUnavailable extends IOException {
        ServerUnavailable(String message) { super(message); }
        ServerUnavailable(IOException cause) { super(cause.getMessage(),cause); }
    }

    static MapTileIO.Tile fetch(Call call, MapTileIO.Box box) throws IOException {
        return fetch(call, box, false);
    }

    static MapTileIO.Tile fetch(Call call, MapTileIO.Box box, boolean driving) throws IOException {
        Response received;
        try { received=call.execute(); } catch (IOException e) { throw new ServerUnavailable(e); }
        try(Response response=received) {
            if(!response.isSuccessful() || response.body()==null) {
                throw new ServerUnavailable("지도 서버 응답 " + response.code());
            }
            if(response.body().contentLength()>MapTileIO.MAX_BYTES) throw new IOException("지도 응답이 너무 큽니다.");
            InputStream data = response.body().byteStream();
            return driving ? MapTileIO.readLive(data, box) : MapTileIO.read(data, box);
        }
    }

    static void save(File file,MapTileIO.Tile tile,long saved) throws IOException {
        synchronized(DISK) {
            ensureLoaded(file);
            List<Entry> next = new ArrayList<Entry>(LIMIT);
            next.add(new Entry(saved,tile));
            for(Entry e:catalog.entries) {
                if(next.size()<LIMIT && !sameZone(tile.area,e.tile.area)) next.add(e);
            }
            Entry[] entries=next.toArray(new Entry[next.size()]);
            writeCatalog(file,entries,null);
        }
    }

    static Entry[] due(Context context, long now) throws IOException {
        return due(file(context),now);
    }

    static Entry[] due(File file,long now) throws IOException {
        synchronized (DISK) {
            ensureLoaded(file);
            List<Entry> due = new ArrayList<Entry>();
            for (int i = catalog.entries.length-1; i >= 0; i--) {
                Entry entry = catalog.entries[i];
                if (now >= entry.saved && now - entry.saved >= 7L*24*60*60*1000) due.add(entry);
            }
            return due.toArray(new Entry[due.size()]);
        }
    }

    static boolean refresh(Context ctx, Entry previous, MapTileIO.Tile tile, RefreshGuard guard) throws IOException {
        return refresh(file(ctx),previous,tile,System.currentTimeMillis(),guard);
    }

    /** Commit only while the original entry is still present. A manual save/eviction wins. */
    static boolean refresh(File file, Entry previous, MapTileIO.Tile tile, long now, RefreshGuard guard) throws IOException {
        synchronized (DISK) {
            for (int i=0; i<catalog.entries.length; i++) {
                if (catalog.entries[i] != previous) continue;
                if (olderSource(previous.tile, tile)) throw new IOException("기존 지도보다 오래된 자료입니다.");
                Entry[] entries = catalog.entries.clone();
                // Keep overlapping regions and manual-eviction priority in their existing order.
                entries[i] = new Entry(now,tile);
                writeCatalog(file,entries,guard);
                return true;
            }
            return false;
        }
    }

    static boolean olderSource(MapTileIO.Tile previous, MapTileIO.Tile next) {
        return previous.osmBase.length() >= 19 && (next.osmBase.length() < 19
                || previous.osmBase.substring(0, 19).compareTo(next.osmBase.substring(0, 19)) > 0);
    }

    private static void writeCatalog(File file, Entry[] entries, RefreshGuard guard) throws IOException {
        File tmp=File.createTempFile("scenery-", ".tmp",file.getParentFile());
        try {
            try(FileOutputStream stream=new FileOutputStream(tmp);
                DataOutputStream d=new DataOutputStream(new BufferedOutputStream(stream))) {
                d.writeInt(MAGIC); d.writeInt(entries.length);
                for(Entry e:entries) write(d,e);
                d.flush(); stream.getFD().sync();
            }
            if (guard != null) guard.check();
            if(!tmp.renameTo(file)) throw new IOException("저장 구역 파일을 교체하지 못했습니다.");
            catalog=new Status(true,entries);
        } finally { if(tmp.exists()) tmp.delete(); }
    }
    private static boolean sameZone(Scenery.Area a,Scenery.Area b) {
        double lat=Math.min(a.north,b.north)-Math.max(a.south,b.south);
        double lon=Math.min(a.east,b.east)-Math.max(a.west,b.west);
        if(lat<=0||lon<=0) return false;
        double sizeA=(a.north-a.south)*(a.east-a.west), sizeB=(b.north-b.south)*(b.east-b.west);
        return lat*lon>=.90*Math.max(sizeA,sizeB);
    }

    static void write(DataOutputStream d,Entry e) throws IOException {
        d.writeLong(e.saved); d.writeUTF(e.tile.osmBase);
        Scenery.Area a=e.tile.area;
        d.writeDouble(a.south); d.writeDouble(a.west); d.writeDouble(a.north); d.writeDouble(a.east);
        d.writeInt(a.features.length);
        for(Scenery.Feature f:a.features) {
            d.writeByte(f.kind); d.writeFloat(f.height); d.writeInt(f.lat.length);
            for(int i=0;i<f.lat.length;i++) { d.writeDouble(f.lat[i]); d.writeDouble(f.lon[i]); }
            if (Scenery.isPassage(f.kind)) {
                d.writeUTF(f.info.name);
                d.writeFloat(f.info.widthM);
                d.writeByte(f.info.lanes);
            }
        }
    }
    private static void ensureLoaded(File file) throws IOException {
        if(!catalog.ready) catalog=read(file);
    }
    static Status read(File file) throws IOException {
        if(!file.exists()) return new Status(true,new Entry[0]);
        try(DataInputStream d=new DataInputStream(new BufferedInputStream(new FileInputStream(file)))) {
            int version=d.readInt();
            if(version!=MAGIC && version!=LEGACY_MAGIC) throw invalid();
            int count=d.readInt();
            if(count<0||count>LIMIT) throw invalid();
            Entry[] entries=new Entry[count];
            for(int i=0;i<count;i++) {
                entries[i]=readEntry(d,false,version==MAGIC);
            }
            if(d.read()!=-1) throw invalid();
            return new Status(true,entries);
        }
    }
    static Entry readEntry(DataInputStream d, boolean allowEmpty, boolean hasPassageInfo) throws IOException {
        long saved=d.readLong(); String base=d.readUTF();
        MapTileIO.Box b=new MapTileIO.Box(d.readDouble(),d.readDouble(),d.readDouble(),d.readDouble());
        if(!b.valid() || saved<0 || base.length()>40) throw invalid();
        int featureCount=d.readInt(), total=0;
        if(featureCount<(allowEmpty?0:1)||featureCount>MapTileIO.MAX_FEATURES) throw invalid();
        Scenery.Feature[] fs=new Scenery.Feature[featureCount];
        for(int j=0;j<featureCount;j++) {
            int kind=d.readUnsignedByte(); float height=d.readFloat(); int points=d.readInt();
            if(kind!=Scenery.BUILDING && kind!=Scenery.TREE && kind!=Scenery.WOOD && !Scenery.isPassage(kind)) throw invalid();
            if(points<1 || points>8192 || (kind==Scenery.TREE ? points!=1 : points<(Scenery.isPassage(kind)?2:4))
                    || !(height>=0 && height<=500) || (total+=points)>MapTileIO.MAX_POINTS) throw invalid();
            double[] la=new double[points],lo=new double[points];
            for(int p=0;p<points;p++) {
                la[p]=d.readDouble(); lo[p]=d.readDouble();
                if(!MapTileIO.coordinate(la[p],lo[p])) throw invalid();
            }
            Scenery.PassageInfo info=Scenery.PassageInfo.NONE;
            if (hasPassageInfo && Scenery.isPassage(kind)) {
                String name=d.readUTF();
                float width=d.readFloat();
                int lanes=d.readUnsignedByte();
                if (!MapTileIO.validName(name) || width!=0 && !Scenery.PassageInfo.validWidth(width)
                        || lanes!=0 && !Scenery.PassageInfo.validLanes(lanes)) throw invalid();
                info=new Scenery.PassageInfo(name,width,lanes);
            }
            fs[j]=new Scenery.Feature(kind,la,lo,height,info);
        }
        return new Entry(saved,new MapTileIO.Tile(new Scenery.Area(b.south,b.west,b.north,b.east,fs),base));
    }
    private static IOException invalid() { return new IOException("저장한 지도 파일 형식을 확인하세요."); }
}
