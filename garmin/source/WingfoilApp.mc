import Toybox.Application;
import Toybox.Lang;
import Toybox.WatchUi;

//! wingfoil.ie on a watch: the spots near the rider ranked by the site's
//! stars, and each spot's hours. The forecast is mcp/api/watch.ts's.
(:glance)
class WingfoilApp extends Application.AppBase {
    function initialize() {
        AppBase.initialize();
    }

    // Only the full app calls this, so it may use what the glance leaves out.
    (:typecheck(disableGlanceCheck))
    function getInitialView() as [Views] or [Views, InputDelegates] {
        var view = new LoadingView(new NearbyLoader());
        return [view, new LoadingDelegate(view)];
    }

    function getGlanceView() as [GlanceView] or [GlanceView, GlanceViewDelegate] or Null {
        return [new BestGlance()];
    }
}
