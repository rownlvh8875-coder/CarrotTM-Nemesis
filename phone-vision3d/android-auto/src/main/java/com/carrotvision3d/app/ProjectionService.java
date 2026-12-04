package com.carrotvision3d.app;

import android.content.Intent;
import android.content.res.Configuration;

import androidx.car.app.CarAppService;
import androidx.car.app.Screen;
import androidx.car.app.Session;
import androidx.car.app.validation.HostValidator;

/** A local recorded drive on the host's map surface. No phone activity is required. */
public final class ProjectionService extends CarAppService {
  @Override public HostValidator createHostValidator() {
    return new HostValidator.Builder(this)
        .addAllowedHosts(androidx.car.app.R.array.hosts_allowlist_sample)
        .build();
  }

  @Override public Session onCreateSession() {
    return new Session() {
      private ProjectionScreen screen;

      @Override public Screen onCreateScreen(Intent intent) {
        screen = new ProjectionScreen(getCarContext());
        return screen;
      }

      @Override public void onCarConfigurationChanged(Configuration configuration) {
        if (screen != null) screen.onHostConfigurationChanged();
      }
    };
  }
}
