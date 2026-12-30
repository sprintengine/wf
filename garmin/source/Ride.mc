import Toybox.Activity;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Timer;
import Toybox.WatchUi;

//! Where the app opens: press start to ride, or down for everything else.
class ReadyView extends WatchUi.View {
    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        App.recorder().listen();
        App.sender().start();
    }

    function onHide() as Void {
        App.recorder().rest();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var x = dc.getWidth() / 2;
        var y = dc.getHeight() / 2;
        var line = dc.getFontHeight(Graphics.FONT_XTINY);
        var ready = App.recorder().ready();
        dc.drawText(x, y - line * 0.6, Graphics.FONT_MEDIUM, "Press start\nto ride", Paint.CENTRE);
        dc.setColor(ready ? Paint.GREEN : Paint.QUIET, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y - line * 3.2, Graphics.FONT_XTINY, ready ? "GPS ready" : "Finding GPS", Paint.CENTRE);
        dc.setColor(Paint.QUIET, Graphics.COLOR_TRANSPARENT);
        var says = App.sender().says;
        dc.drawText(x, y + line * 2.2, Graphics.FONT_XTINY, says != null ? says : "Down for the forecast", Paint.CENTRE);
        var r = line * 0.3;
        var foot = y + line * 3.4;
        dc.fillPolygon([[x - r, foot], [x + r, foot], [x, foot + r]] as Array<Graphics.Point2D>);
    }
}

class ReadyDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    function onSelect() as Boolean {
        App.recorder().start();
        var view = new RideView();
        WatchUi.pushView(view, new RideDelegate(), WatchUi.SLIDE_IMMEDIATE);
        return true;
    }

    function onNextPage() as Boolean {
        return more();
    }

    function onMenu() as Boolean {
        return more();
    }

    private function more() as Boolean {
        var menu = new WatchUi.Menu2({ :title => "wingfoil.ie" });
        menu.addItem(new WatchUi.MenuItem("Forecast", "Spots near you", :forecast, {}));
        menu.addItem(new WatchUi.MenuItem("Link to site",
            Site.secret() != null ? "Linked" : "To send your rides", :link, {}));
        WatchUi.pushView(menu, new MoreDelegate(), WatchUi.SLIDE_UP);
        return true;
    }
}

class MoreDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as MenuItem) as Void {
        if (item.getId() == :forecast) {
            var view = new LoadingView(new NearbyLoader());
            WatchUi.pushView(view, new LoadingDelegate(view), WatchUi.SLIDE_LEFT);
        } else {
            var view = new LinkView();
            WatchUi.pushView(view, new LinkDelegate(view), WatchUi.SLIDE_LEFT);
        }
    }
}

//! The ride: the speed large, and under it the jibes and the top speed.
//! The time is at the top and the distance at the foot.
class RideView extends WatchUi.View {
    private var _timer as Timer.Timer = new Timer.Timer();

    function initialize() {
        View.initialize();
    }

    //! The time goes on without a fix.
    function onShow() as Void {
        _timer.start(method(:onSecond), 1000, true);
    }

    function onHide() as Void {
        _timer.stop();
    }

    function onSecond() as Void {
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var recorder = App.recorder();
        var info = Activity.getActivityInfo();
        var x = dc.getWidth() / 2;
        var h = dc.getHeight();
        dc.drawText(x, h * 0.1, Graphics.FONT_SMALL, Recorder.clock(info != null ? info.timerTime : null), Paint.CENTRE);
        dc.drawText(x, h * 0.34, Graphics.FONT_NUMBER_THAI_HOT,
            recorder.ready() ? Recorder.knots(info != null ? info.currentSpeed : null) : "--", Paint.CENTRE);
        figure(dc, dc.getWidth() * 0.32, h * 0.68, recorder.jibes.toString(), recorder.jibes == 1 ? "jibe" : "jibes", Paint.PINK);
        figure(dc, dc.getWidth() * 0.68, h * 0.68, Recorder.knots(info != null ? info.maxSpeed : null), "top speed", Graphics.COLOR_WHITE);
        dc.setColor(Paint.QUIET, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, h * 0.56, Graphics.FONT_XTINY, recorder.ready() ? "knots" : "Finding GPS", Paint.CENTRE);
        dc.drawText(x, h * 0.92, Graphics.FONT_XTINY, Recorder.km(info != null ? info.elapsedDistance : null) + " km", Paint.CENTRE);
    }

    private function figure(dc as Graphics.Dc, x as Numeric, y as Numeric, value as String, name as String, colour as Number) as Void {
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, Graphics.FONT_NUMBER_MILD, value, Paint.CENTRE);
        dc.setColor(Paint.QUIET, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y + dc.getFontHeight(Graphics.FONT_NUMBER_MILD) * 0.5, Graphics.FONT_XTINY, name, Paint.CENTRE);
    }
}

//! Only the start button does anything during a ride: water presses a screen,
//! and a knock on the back button must not end it.
class RideDelegate extends WatchUi.BehaviorDelegate {
    function initialize() {
        BehaviorDelegate.initialize();
    }

    //! A tap is a select too, so the button is read as a key.
    function onSelect() as Boolean {
        return false;
    }

    function onBack() as Boolean {
        return true;
    }

    function onMenu() as Boolean {
        return true;
    }

    function onNextPage() as Boolean {
        return true;
    }

    function onPreviousPage() as Boolean {
        return true;
    }

    function onTap(event as ClickEvent) as Boolean {
        return true;
    }

    function onKey(event as KeyEvent) as Boolean {
        if (event.getKey() == WatchUi.KEY_ENTER) {
            App.recorder().pause();
            var menu = new WatchUi.Menu2({ :title => "Paused" });
            menu.addItem(new WatchUi.MenuItem("Resume", null, :resume, {}));
            menu.addItem(new WatchUi.MenuItem("Save", null, :save, {}));
            menu.addItem(new WatchUi.MenuItem("Discard", null, :discard, {}));
            WatchUi.pushView(menu, new PausedDelegate(), WatchUi.SLIDE_IMMEDIATE);
        }
        return true;
    }
}

class PausedDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as MenuItem) as Void {
        var id = item.getId();
        if (id == :save) {
            // What it came to is read before Garmin closes the activity.
            var view = new SavedView();
            var sending = App.recorder().save();
            view.jibes = App.recorder().jibes;
            if (sending) {
                App.sender().start();
            }
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            WatchUi.switchToView(view, new WatchUi.BehaviorDelegate(), WatchUi.SLIDE_IMMEDIATE);
        } else if (id == :discard) {
            WatchUi.pushView(new WatchUi.Confirmation("Discard this ride?"), new DiscardDelegate(), WatchUi.SLIDE_IMMEDIATE);
        } else {
            onBack();
        }
    }

    //! Back goes on with the ride: it is never lost by leaving a menu.
    function onBack() as Void {
        App.recorder().start();
        WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
    }
}

class DiscardDelegate extends WatchUi.ConfirmationDelegate {
    function initialize() {
        ConfirmationDelegate.initialize();
    }

    //! The question closes itself. Behind it are the menu and then the ride.
    function onResponse(response as Confirm) as Boolean {
        if (response == WatchUi.CONFIRM_YES) {
            App.recorder().discard();
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
            WatchUi.popView(WatchUi.SLIDE_IMMEDIATE);
        }
        return true;
    }
}

//! What the ride came to, and whether it has reached the site.
class SavedView extends WatchUi.View {
    var jibes as Number = 0;
    private var _top as String;
    private var _km as String;
    private var _time as String;

    function initialize() {
        View.initialize();
        var info = Activity.getActivityInfo();
        _top = Recorder.knots(info != null ? info.maxSpeed : null);
        _km = Recorder.km(info != null ? info.elapsedDistance : null);
        _time = Recorder.clock(info != null ? info.timerTime : null);
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var x = dc.getWidth() / 2;
        var line = dc.getFontHeight(Graphics.FONT_SMALL);
        var y = dc.getHeight() / 2 - line * 1.6;
        dc.setColor(Paint.PINK, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, Graphics.FONT_MEDIUM, jibes + (jibes == 1 ? " jibe" : " jibes"), Paint.CENTRE);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y + line * 1.2, Graphics.FONT_SMALL, "Top " + _top + " kn", Paint.CENTRE);
        dc.drawText(x, y + line * 2.2, Graphics.FONT_SMALL, _km + " km  " + _time, Paint.CENTRE);
        var says = App.sender().says;
        dc.setColor(Paint.QUIET, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y + line * 3.4, Graphics.FONT_XTINY, says != null ? says : "In Garmin Connect", Paint.CENTRE);
    }
}
