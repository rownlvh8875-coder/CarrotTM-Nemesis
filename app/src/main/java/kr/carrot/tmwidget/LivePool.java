package kr.carrot.tmwidget;

import java.util.ArrayList;

/** The panel and its configuration preview may be visible side by side. */
final class LivePool {
    private static final ArrayList<Entry> connections = new ArrayList<Entry>();

    private static final class Entry {
        final String host;
        final int port;
        final LiveClient client;
        int users;

        Entry(String host, int port) {
            this.host = host;
            this.port = port;
            this.client = new LiveClient(host, port);
        }
    }

    static synchronized LiveClient acquire(String host, int port) {
        for (Entry entry : connections) {
            if (entry.port == port && entry.host.equalsIgnoreCase(host)) {
                entry.users++;
                return entry.client;
            }
        }
        Entry entry = new Entry(host, port);
        entry.client.start();
        entry.users = 1;
        connections.add(entry);
        return entry.client;
    }

    static synchronized void release(LiveClient client) {
        for (int i = 0; i < connections.size(); i++) {
            Entry entry = connections.get(i);
            if (entry.client == client) {
                if (--entry.users == 0) {
                    connections.remove(i);
                    client.close();
                }
                return;
            }
        }
    }

    private LivePool() {}
}
