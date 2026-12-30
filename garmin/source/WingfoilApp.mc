import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

//! wingfoil.ie on a watch: it records a ride, counts its jibes and sends it to
//! the site, and it shows the spots near the rider ranked by the site's stars.
(:glance)
class WingfoilApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    // Only the full app calls this, so it may use what the glance leaves out.
    (:typecheck(disableGlanceCheck))
    function getInitialView() as [Views] or [Views, InputDelegates] {
        Rides.rescue();
        return [new ReadyView(), new ReadyDelegate()];
    }

    //! A ride is saved whatever closes the app.
    (:typecheck(disableGlanceCheck))
    function onStop(state as Dictionary?) as Void {
        if (App.made && App.recorder().open()) {
            App.recorder().save();
        }
    }

    function getGlanceView() as [GlanceView] or [GlanceView, GlanceViewDelegate] or Null {
        return [new BestGlance()];
    }
}

//! The one ride and the one sender that every screen shares.
module App {
    //! Whether there is a recorder: the glance never makes one.
    (:glance)
    var made as Boolean = false;
    var _recorder as Recorder?;
    var _sender as Sender?;

    function recorder() as Recorder {
        var its = _recorder;
        if (its == null) {
            its = new Recorder();
            _recorder = its;
            made = true;
        }
        return its;
    }

    function sender() as Sender {
        var its = _sender;
        if (its == null) {
            its = new Sender();
            _sender = its;
        }
        return its;
    }
}
