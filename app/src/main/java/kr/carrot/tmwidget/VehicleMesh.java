package kr.carrot.tmwidget;

import android.content.res.Resources;
import java.io.BufferedInputStream;
import java.io.DataInputStream;
import java.io.IOException;

/** Shared read-only mesh in metres, +X forward, +Y left, +Z up. Winding is CCW outside. */
final class VehicleMesh {
    final float[] xyz;
    final int[] indices;
    final int[] colors;
    final byte[] lampFaces;
    private static final String[] ASSETS = {"santafe.tm3", "santafe-motion.tm3"};
    private static final VehicleMesh[] cached = new VehicleMesh[ASSETS.length];
    private static final boolean[] attempted = new boolean[ASSETS.length];

    private VehicleMesh(DataInputStream in) throws IOException {
        if (in.readInt() != 0x544d5631) throw new IOException("Vehicle mesh signature");
        int vertices = in.readUnsignedShort();
        int faces = in.readUnsignedShort();
        if (vertices == 0 || vertices > 3000 || faces == 0 || faces > 1800) {
            throw new IOException("Vehicle mesh counts");
        }
        xyz = new float[vertices * 3];
        indices = new int[faces * 3];
        colors = new int[faces];
        for (int i = 0; i < xyz.length; i++) xyz[i] = in.readShort() * .001f;
        for (int i = 0; i < faces; i++) {
            for (int j = 0; j < 3; j++) {
                int index = in.readUnsignedShort();
                if (index >= vertices) throw new IOException("Vehicle mesh index");
                indices[i * 3 + j] = index;
            }
            colors[i] = in.readInt();
        }
        if (in.read() != -1) throw new IOException("Vehicle mesh length");
        lampFaces = EgoLights.classify(xyz, indices, colors);
    }

    static VehicleMesh get(Resources res) {
        return preferred(res, 0);
    }

    static VehicleMesh moving(Resources res) {
        return preferred(res, 1);
    }

    private static synchronized VehicleMesh preferred(Resources res, int index) {
        if (res == null) return null;
        VehicleMesh mesh = load(res, index);
        return mesh != null ? mesh : load(res, 1 - index);
    }

    private static VehicleMesh load(Resources res, int index) {
        if (!attempted[index]) {
            attempted[index] = true;
            try (DataInputStream in = new DataInputStream(
                    new BufferedInputStream(res.getAssets().open(ASSETS[index])))) {
                cached[index] = new VehicleMesh(in);
            } catch (IOException invalidAsset) {
                android.util.Log.w("TmRoadNav", "Vehicle mesh unavailable: " + ASSETS[index], invalidAsset);
            }
        }
        return cached[index];
    }
}
