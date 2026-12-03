package kr.carrot.tmwidget;

/** Per-renderer posed copy. The shared vehicle mesh always stays in its rest pose. */
final class EgoBodyMesh {
    private float[] source, posed;
    private boolean[] sprung;
    private float lastPitch, lastRoll;

    void clear() {
        source = posed = null;
        sprung = null;
    }

    float[] vertices(float[] xyz, int[] faces, float pitch, float roll) {
        if (pitch == 0 && roll == 0) return xyz;
        if (source != xyz) {
            source = xyz;
            posed = xyz.clone();
            sprung = sprungParts(xyz, faces);
        } else if (lastPitch == pitch && lastRoll == roll) return posed;
        lastPitch = pitch;
        lastRoll = roll;
        double p = Math.toRadians(pitch), r = Math.toRadians(roll);
        float cp = (float)Math.cos(p), sp = (float)Math.sin(p);
        float cr = (float)Math.cos(r), sr = (float)Math.sin(r);
        for (int j = 0; j < sprung.length; j++) {
            if (!sprung[j]) continue;
            int i = j*3;
            float x = xyz[i], y = xyz[i+1], z = xyz[i+2];
            float pitchedZ = sp*x + cp*z;
            posed[i] = cp*x - sp*z;
            posed[i+1] = cr*y - sr*pitchedZ;
            posed[i+2] = sr*y + cr*pitchedZ;
        }
        return posed;
    }

    // TM3 stores independent indexed parts without node or material names. A whole part
    // inside a wheel envelope is unsprung (tire, hub, spokes). A body or arch panel that
    // enters that envelope still tilts as one rigid part. Classified once per mesh.
    private static boolean[] sprungParts(float[] xyz, int[] faces) {
        int count = xyz.length/3;
        int[] parent = new int[count];
        for (int j = 0; j < count; j++) parent[j] = j;
        for (int i = 0; i < faces.length; i += 3) {
            int a = root(parent, faces[i]);
            parent[root(parent, faces[i+1])] = a;
            parent[root(parent, faces[i+2])] = a;
        }
        boolean[] body = new boolean[count];
        for (int j = 0; j < count; j++) {
            int i = j*3;
            // Santa Fe wheelbase 2.765 m, hub height 0.37 m. Include both LODs'
            // simplified tire silhouettes and the neutral fallback glyph's wheels.
            float dx = Math.abs(xyz[i]) - 1.3825f, dz = xyz[i+2] - .37f;
            if (Math.abs(xyz[i+1]) < .67f || dx*dx + dz*dz > .44f*.44f) {
                body[root(parent,j)] = true;
            }
        }
        for (int j = 0; j < count; j++) body[j] = body[root(parent,j)];
        return body;
    }

    private static int root(int[] parent, int j) {
        while (parent[j] != j) {
            parent[j] = parent[parent[j]];
            j = parent[j];
        }
        return j;
    }
}
