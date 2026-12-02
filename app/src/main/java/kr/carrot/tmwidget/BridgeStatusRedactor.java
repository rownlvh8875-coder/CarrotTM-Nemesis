package kr.carrot.tmwidget;

import android.util.JsonReader;
import android.util.JsonToken;

import org.json.JSONException;
import org.json.JSONObject;

import java.io.IOException;
import java.io.StringReader;
import java.nio.ByteBuffer;
import java.nio.charset.Charset;
import java.util.Arrays;
import java.util.HashSet;
import java.util.Set;

/** Rebuilds GRT 1.3.7 status and lastPacket from their known typed fields (CarrotBridgeMain 41d7936). */
final class BridgeStatusRedactor {
    private static final Charset UTF8 = Charset.forName("UTF-8");
    private static final String VERSION = "1.3.7";
    private static final Set<String> STATUS_INTS = keys("routePoints gpsSatUsed gpsSatInView commaTone "
            + "gpsTone gpsMeterPct radioTone");
    private static final Set<String> STATUS_TEXT = keys("discoveredCarrotIp targets routeStatus gpsStatus "
            + "commaValue commaSub gpsTileValue gpsTileSub radioIcon radioValue radioSub");
    private static final Set<String> PACKET_INTS = keys("carrotIndex nRoadLimitSpeed roadcate nSdiType "
            + "nSdiSpeedLimit nSdiSection nSdiDist nSdiBlockType nSdiBlockSpeed nSdiBlockDist "
            + "nSdiBlockAverageSpeed nSdiPlusType nSdiPlusSpeedLimit nSdiPlusDist nSdiPlusBlockType "
            + "nSdiPlusBlockSpeed nSdiPlusBlockDist nTBTDist nTBTTurnType nTBTNextRoadWidth "
            + "nTBTDistNext nTBTTurnTypeNext nGoPosDist nGoPosTime");
    private static final Set<String> PACKET_TEXT = keys("timezone szTBTMainText szNearDirName "
            + "szFarDirName szTBTMainTextNext szGoalName szPosRoadName");
    private static final Set<String> POSE = keys("goalPosX goalPosY vpPosPointLat vpPosPointLon nPosAngle");

    static byte[] redact(byte[] bytes) {
        if (bytes.length == 0 || bytes.length > 65536) return null;
        try {
            String json = UTF8.newDecoder().decode(ByteBuffer.wrap(bytes)).toString();
            JsonReader in = new JsonReader(new StringReader(json));
            JSONObject clean = object(in, false);
            if (in.peek() != JsonToken.END_DOCUMENT || !VERSION.equals(clean.opt("bridgeVersion"))
                    || clean.optLong("timestampMs", 0) <= 0 || !clean.has("commaTxEnabled")
                    || !clean.has("commaAlive")) return null;
            return clean.toString().getBytes(UTF8);
        } catch (IOException | JSONException | IllegalArgumentException | IllegalStateException bad) {
            return null;
        }
    }

    private static JSONObject object(JsonReader in, boolean packet) throws IOException, JSONException {
        JSONObject clean = new JSONObject();
        in.beginObject();
        while (in.hasNext()) {
            String key = in.nextName();
            if (clean.has(key)) throw new IOException("Duplicate status field");
            JsonToken token = in.peek();
            if (!packet && key.equals("lastPacket") && token == JsonToken.BEGIN_OBJECT) {
                clean.put(key, object(in, true));
            } else if (!packet && key.equals("lastPacket") && token == JsonToken.NULL) {
                in.nextNull();
                clean.put(key, JSONObject.NULL);
            } else if (!packet && key.equals("bridgeVersion") && token == JsonToken.STRING) {
                if (!VERSION.equals(in.nextString())) throw new IOException("Unknown GRT schema");
                clean.put(key, VERSION);
            } else if (!packet && (key.equals("commaAlive") || key.equals("commaTxEnabled"))
                    && token == JsonToken.BOOLEAN) {
                clean.put(key, in.nextBoolean());
            } else if ((packet ? PACKET_TEXT : STATUS_TEXT).contains(key) && token == JsonToken.STRING) {
                in.nextString();
                clean.put(key, "");
            } else if (packet && POSE.contains(key) && token == JsonToken.NUMBER) {
                in.nextDouble();
                clean.put(key, 0);
            } else if (packet && key.equals("nPosSpeed") && token == JsonToken.NUMBER) {
                clean.put(key, in.nextDouble());
            } else if ((packet ? key.equals("epochTime") : key.equals("timestampMs"))
                    && token == JsonToken.NUMBER) {
                clean.put(key, Long.parseLong(in.nextString()));
            } else if ((packet ? PACKET_INTS : STATUS_INTS).contains(key) && token == JsonToken.NUMBER) {
                clean.put(key, Integer.parseInt(in.nextString()));
            } else throw new IOException("Unknown GRT field or type");
        }
        in.endObject();
        return clean;
    }

    private static Set<String> keys(String names) { return new HashSet<String>(Arrays.asList(names.split(" "))); }

    private BridgeStatusRedactor() {}
}
