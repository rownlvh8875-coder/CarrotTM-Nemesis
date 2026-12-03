package kr.carrot.tmwidget;

import android.content.Context;
import android.content.pm.PackageManager;
import android.os.Build;
import java.io.*;
import java.net.InetAddress;
import java.net.Socket;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.security.cert.Certificate;
import java.security.cert.CertificateFactory;
import java.security.cert.X509Certificate;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.*;
import okhttp3.*;
import kr.carrot.maplink.PublicOverpass;

/** HTTPS client for requests to the public Overpass service. */
final class MapHttp {
    private static OkHttpClient client, homeClient;

    static Call call(Context ctx,String query,boolean homeOnly) throws IOException {
        String version = null;
        try {
            version = ctx.getPackageManager().getPackageInfo(ctx.getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException ignored) {
            // Keep the product identifier when package metadata is unavailable.
        }
        boolean asia = ctx.getSharedPreferences("widget", Context.MODE_PRIVATE).getBoolean(PublicOverpass.USE_ASIA, false);
        return (homeOnly ? homeClient(ctx) : client(ctx)).newCall(request(query, version, asia));
    }

    static Request request(String query, String version, boolean asia) {
        FormBody body = new FormBody.Builder().add("data", query).build();
        return new Request.Builder().url(PublicOverpass.endpoint(asia)).post(body)
                .header("Accept", "application/json")
                .header("User-Agent", PublicOverpass.userAgent("TM-Road-View", version)).build();
    }

    // Never reuse a manual download's socket after HMG changes the default network.
    private static synchronized OkHttpClient homeClient(Context ctx) throws IOException {
        if (homeClient == null) {
            homeClient = client(ctx).newBuilder().connectionPool(new ConnectionPool(0,1,TimeUnit.SECONDS)).build();
        }
        return homeClient;
    }

    private static synchronized OkHttpClient client(Context ctx) throws IOException {
        if(client!=null) return client;
        OkHttpClient.Builder b = new OkHttpClient.Builder().connectTimeout(7,TimeUnit.SECONDS)
                .readTimeout(28,TimeUnit.SECONDS).callTimeout(35,TimeUnit.SECONDS)
                .followRedirects(false).followSslRedirects(false).retryOnConnectionFailure(false);
        if(Build.VERSION.SDK_INT<21) {
            try {
                // An old car image can predate ISRG Root X1. Use PKIX validation for both
                // public roots plus existing platform anchors; OkHttp still checks the hostname.
                TrustManagerFactory factory=TrustManagerFactory.getInstance(TrustManagerFactory.getDefaultAlgorithm());
                factory.init((KeyStore)null);
                X509TrustManager platform=(X509TrustManager)factory.getTrustManagers()[0];
                KeyStore store=KeyStore.getInstance(KeyStore.getDefaultType());
                store.load(null,null);
                int i=0;
                for(X509Certificate cert:platform.getAcceptedIssuers()) store.setCertificateEntry("system"+i++,cert);
                try(InputStream in=ctx.getAssets().open("map-trust/isrg.pem")) {
                    for(Certificate cert:CertificateFactory.getInstance("X.509").generateCertificates(in)) {
                        store.setCertificateEntry("isrg"+i++,cert);
                    }
                }
                factory.init(store);
                X509TrustManager trust=(X509TrustManager)factory.getTrustManagers()[0];
                SSLContext tls=SSLContext.getInstance("TLSv1.2");
                tls.init(null,new TrustManager[]{trust},null);
                b.sslSocketFactory(new KitKatSockets(tls.getSocketFactory()),trust);
            } catch(GeneralSecurityException e) {
                throw new IOException("HTTPS 인증서 저장소를 열 수 없습니다.",e);
            }
        }
        client=b.build();
        return client;
    }
    private static final class KitKatSockets extends SSLSocketFactory {
        final SSLSocketFactory base;
        KitKatSockets(SSLSocketFactory base) { this.base=base; }
        private Socket configure(Socket s) {
            ((SSLSocket)s).setEnabledProtocols(new String[]{"TLSv1.2"}); return s;
        }
        @Override public String[] getDefaultCipherSuites() { return base.getDefaultCipherSuites(); }
        @Override public String[] getSupportedCipherSuites() { return base.getSupportedCipherSuites(); }
        @Override public Socket createSocket() throws IOException { return configure(base.createSocket()); }
        @Override public Socket createSocket(String h,int p) throws IOException { return configure(base.createSocket(h,p)); }
        @Override public Socket createSocket(String h,int p,InetAddress a,int i) throws IOException { return configure(base.createSocket(h,p,a,i)); }
        @Override public Socket createSocket(InetAddress h,int p) throws IOException { return configure(base.createSocket(h,p)); }
        @Override public Socket createSocket(InetAddress h,int p,InetAddress a,int i) throws IOException { return configure(base.createSocket(h,p,a,i)); }
        @Override public Socket createSocket(Socket s,String h,int p,boolean close) throws IOException { return configure(base.createSocket(s,h,p,close)); }
    }
}
