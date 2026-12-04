package com.carrotvision3d.app;

import android.graphics.Rect;
import android.view.Surface;

import androidx.car.app.AppManager;
import androidx.car.app.CarContext;
import androidx.car.app.Screen;
import androidx.car.app.SurfaceCallback;
import androidx.car.app.SurfaceContainer;
import androidx.car.app.model.Action;
import androidx.car.app.model.ActionStrip;
import androidx.car.app.model.MessageTemplate;
import androidx.car.app.model.Template;
import androidx.car.app.navigation.model.NavigationTemplate;
import androidx.lifecycle.DefaultLifecycleObserver;
import androidx.lifecycle.LifecycleOwner;

/** Car App Library dispatches screen and surface callbacks on the main looper. */
final class ProjectionScreen extends Screen implements DefaultLifecycleObserver {
  private final ProjectionRenderer renderer;
  private Binding binding;
  private String failure;

  ProjectionScreen(CarContext context) {
    super(context);
    renderer = new ProjectionRenderer(context, reason -> {
      failure = reason;
      invalidate();
    });
    getLifecycle().addObserver(this);
  }

  @Override public void onStart(LifecycleOwner owner) {
    onHostConfigurationChanged();
    binding = new Binding();
    getCarContext().getCarService(AppManager.class).setSurfaceCallback(binding);
  }

  @Override public void onStop(LifecycleOwner owner) {
    binding = null;
    try {
      getCarContext().getCarService(AppManager.class).setSurfaceCallback(null);
    } finally {
      renderer.detach(null);
    }
  }

  @Override public void onDestroy(LifecycleOwner owner) {
    renderer.detach(null);
  }

  void onHostConfigurationChanged() {
    renderer.setDark(getCarContext().isDarkMode());
  }

  @Override public Template onGetTemplate() {
    if (failure != null) {
      Action retry = new Action.Builder().setTitle("다시 열기").setOnClickListener(() -> {
        failure = null;
        invalidate();
        renderer.retry();
      }).build();
      return new MessageTemplate.Builder(failure).setTitle("녹화 재생").setHeaderAction(Action.APP_ICON)
          .addAction(retry).build();
    }
    Action restart = new Action.Builder().setTitle("녹화 재생 · 처음부터")
        .setOnClickListener(renderer::restartReplay).build();
    return new NavigationTemplate.Builder()
        .setActionStrip(new ActionStrip.Builder().addAction(restart).build()).build();
  }

  // A late callback for a stopped screen must never detach the next screen's surface.
  private final class Binding implements SurfaceCallback {
    @Override public void onSurfaceAvailable(SurfaceContainer c) {
      Surface surface = c.getSurface();
      if (binding != this) {
        if (surface != null) surface.release();
        return;
      }
      renderer.attach(surface, c.getWidth(), c.getHeight(), c.getDpi(), failure == null);
    }

    @Override public void onSurfaceDestroyed(SurfaceContainer c) {
      Surface surface = c.getSurface();
      if (binding == this) renderer.detach(surface);
      else if (surface != null) surface.release();
    }

    @Override public void onVisibleAreaChanged(Rect rect) {
      if (binding == this) renderer.setVisible(rect);
    }

    @Override public void onStableAreaChanged(Rect rect) {
      if (binding == this) renderer.setStable(rect);
    }
  }
}
