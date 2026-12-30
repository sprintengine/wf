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
        dc.drawText(x, y + line * 2.2, Graphics.FONT_XTINY, says != null ? says : "Forecast", Paint.CENTRE);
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
        // Watches differ in their fonts as much as in their size, so the lines
        // stand on each other, from the foot up, and the speed has what is left.
        var tiny = dc.getFontHeight(Graphics.FONT_XTINY);
        var small = dc.getFontHeight(Graphics.FONT_SMALL);
        var foot = h - tiny * 0.75;
        var names = foot - tiny * 0.96;
        var font = largest(dc, [Graphics.FONT_NUMBER_MILD, Graphics.FONT_LARGE, Graphics.FONT_MEDIUM] as Array<Graphics.FontDefinition>,
            dc.getWidth() * 0.37, h * 0.19);
        var figures = names - dc.getFontHeight(font) * 0.38 - tiny * 0.38;
        var knots = figures - dc.getFontHeight(font) * 0.34 - tiny * 0.42;
        var time = h * 0.03 + small * 0.5;
        var top = time + small * 0.36;
        var room = knots - tiny * 0.4 - top;
        dc.drawText(x, time, Graphics.FONT_SMALL, Recorder.clock(info != null ? info.timerTime : null), Paint.CENTRE);
        dc.drawText(x, top + room / 2,
            largest(dc, [Graphics.FONT_NUMBER_THAI_HOT, Graphics.FONT_NUMBER_HOT, Graphics.FONT_NUMBER_MEDIUM, Graphics.FONT_NUMBER_MILD] as Array<Graphics.FontDefinition>,
                dc.getWidth() * 0.72, room),
            recorder.ready() ? Recorder.knots(info != null ? info.currentSpeed : null) : "--", Paint.CENTRE);
        var left = dc.getWidth() * 0.29;
        var right = dc.getWidth() * 0.69;
        dc.drawText(right, figures, font, Recorder.knots(info != null ? info.maxSpeed : null), Paint.CENTRE);
        dc.setColor(Paint.PINK, Graphics.COLOR_TRANSPARENT);
        dc.drawText(left, figures, font, recorder.jibes.toString(), Paint.CENTRE);
        dc.setColor(Paint.QUIET, Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth() * 0.3, names, Graphics.FONT_XTINY, recorder.jibes == 1 ? "jibe" : "jibes", Paint.CENTRE);
        dc.drawText(dc.getWidth() * 0.68, names, Graphics.FONT_XTINY, "top kn", Paint.CENTRE);
        dc.drawText(x, knots, Graphics.FONT_XTINY, recorder.ready() ? "knots" : "Finding GPS", Paint.CENTRE);
        dc.drawText(x, foot, Graphics.FONT_XTINY, Recorder.km(info != null ? info.elapsedDistance : null) + " km", Paint.CENTRE);
    }

    //! The first of these fonts, largest first, whose figures fit. A figure is
    //! about six tenths of its font's height.
    private function largest(dc as Graphics.Dc, fonts as Array<Graphics.FontDefinition>, wide as Numeric, high as Numeric) as Graphics.FontDefinition {
        for (var i = 0; i < fonts.size(); i++) {
            if (dc.getTextWidthInPixels("88.8", fonts[i]) <= wide && dc.getFontHeight(fonts[i]) * 0.62 <= high) {
                return fonts[i];
            }
        }
        return fonts[fonts.size() - 1];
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
