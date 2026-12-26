import Toybox.Application;
import Toybox.Communications;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.PersistedContent;
import Toybox.Position;
import Toybox.Time;
import Toybox.Timer;
import Toybox.WatchUi;

//! Something to fetch: it says what it is doing through its view, and opens
//! its own list when it has an answer.
class Loader {
    protected var _view as LoadingView?;

    function begin(view as LoadingView) as Void {
        _view = view;
        start();
    }

    function start() as Void {
    }

    //! The rider has left, or the list is open.
    function stop() as Void {
    }

    //! The list for an answer; `error` is why it is an old one, or null.
    function open(answer as Dictionary, error as String?) as Void {
    }

    //! What to say of an answer: why it is not what was asked for, and its age.
    protected function noteOn(answer as Dictionary, why as String?) as String? {
        if (why == null && answer["stale"] != true) {
            return null;
        }
        return (why != null ? why : "Old forecast") + "\nFrom " + Forecast.when(Forecast.number(answer, "run"));
    }

    //! The last answer kept, for when there is no new one.
    function last() as Dictionary? {
        return null;
    }

    function keep(answer as Answer) as Void {
    }

    function onAnswer(code as Number, data as Dictionary or String or PersistedContent.Iterator or Null) as Void {
        var view = _view;
        if (view == null || !view.shown) {
            return;
        }
        if (code == 200 && data instanceof Dictionary) {
            keep(data as Answer);
            open(data, null);
            return;
        }
        var why = code == Communications.BLE_CONNECTION_UNAVAILABLE ? "No phone" : "Error " + code;
        var old = last();
        if (old != null) {
            open(old, why);
        } else {
            view.fail(why);
        }
    }
}

//! Asks for the spots near the rider. A place that is over an hour old may be
//! the coast that they have since driven away from, so the GPS is then given a
//! few seconds; without it the last place is used, and the list says so.
class NearbyLoader extends Loader {
    private const RECENT = 3600;
    private const PATIENCE_MS = 15000;
    private var _timer as Timer.Timer = new Timer.Timer();
    //! Whether the list is for where the rider was, not where they are.
    private var _lost as Boolean = false;

    function initialize() {
        Loader.initialize();
    }

    function start() as Void {
        var info = Position.getInfo();
        var when = info.when;
        if (placeOf(info) != null && when != null && Time.now().value() - when.value() < RECENT) {
            onPosition(info);
            return;
        }
        (_view as LoadingView).say("Finding where you are");
        Position.enableLocationEvents(Position.LOCATION_ONE_SHOT, method(:onPosition));
        if (lastPlace() != null) {
            _timer.start(method(:onWaited), PATIENCE_MS, false);
        }
    }

    function stop() as Void {
        _timer.stop();
        Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:onPosition));
    }

    //! Two decimal places, about a kilometre: no more leaves the watch.
    private function placeOf(info as Position.Info) as Array<String>? {
        var position = info.position;
        if (info.accuracy == Position.QUALITY_NOT_AVAILABLE || position == null) {
            return null;
        }
        var degrees = position.toDegrees();
        return [degrees[0].format("%.2f"), degrees[1].format("%.2f")] as Array<String>;
    }

    private function lastPlace() as Array<String>? {
        var place = placeOf(Position.getInfo());
        var kept = Application.Storage.getValue("place");
        return place != null ? place : kept instanceof Array ? kept as Array<String> : null;
    }

    function onPosition(info as Position.Info) as Void {
        var place = placeOf(info);
        if (place != null) {
            ask(place, false);
        }
    }

    function onWaited() as Void {
        var place = lastPlace();
        if (place != null) {
            ask(place, true);
        }
    }

    private function ask(place as Array<String>, lost as Boolean) as Void {
        var view = _view;
        stop();
        if (view == null || !view.shown) {
            return;
        }
        _lost = lost;
        Application.Storage.setValue("place", place as Array<Application.Storage.ValueType>);
        view.say("Getting the forecast");
        Forecast.nearby(place, method(:onAnswer));
    }

    function keep(answer as Answer) as Void {
        Application.Storage.setValue("nearby", answer);
        Application.Storage.setValue("fetched", Time.now().value());
    }

    function last() as Dictionary? {
        // It was kept wherever the rider last had a signal.
        _lost = true;
        return Forecast.kept("nearby");
    }

    function open(answer as Dictionary, error as String?) as Void {
        var note = noteOn(answer, _lost ? "Last place" : null);
        WatchUi.switchToView(new NearbyMenu(answer, note, 0), new NearbyDelegate(answer, note, 0), WatchUi.SLIDE_IMMEDIATE);
    }
}

class SpotLoader extends Loader {
    private var _id as String;
    private var _from as Number;

    //! `from` is in the day to open.
    function initialize(id as String, from as Number) {
        Loader.initialize();
        _id = id;
        _from = from;
    }

    function start() as Void {
        Forecast.get("/spots/" + _id, {}, method(:onAnswer));
    }

    //! One spot is kept, the last one opened.
    function keep(answer as Answer) as Void {
        Application.Storage.setValue("spot", answer);
    }

    function last() as Dictionary? {
        var kept = Forecast.kept("spot");
        return kept != null && _id.equals(kept["id"] as String) ? kept : null;
    }

    function open(answer as Dictionary, error as String?) as Void {
        var note = noteOn(answer, error);
        var menu = new SpotMenu(answer, note, _from);
        WatchUi.switchToView(menu, new SpotDelegate(answer, note, menu.next), WatchUi.SLIDE_IMMEDIATE);
    }
}

//! A line in the middle of the screen while a loader works, or why it failed.
class LoadingView extends WatchUi.View {
    //! Whether the rider is still here: an answer that comes later is dropped.
    var shown as Boolean = false;
    private var _loader as Loader;
    private var _text as String = "Getting the forecast";
    private var _failed as Boolean = false;

    function initialize(loader as Loader) {
        View.initialize();
        _loader = loader;
    }

    function onShow() as Void {
        shown = true;
        _loader.begin(self);
    }

    function onHide() as Void {
        shown = false;
        _loader.stop();
    }

    function say(text as String) as Void {
        _text = text;
        WatchUi.requestUpdate();
    }

    function fail(why as String) as Void {
        _failed = true;
        say(why + "\nPress start to try again");
    }

    function retry() as Void {
        if (_failed) {
            _failed = false;
            say("Getting the forecast");
            _loader.begin(self);
        }
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var words = Graphics.fitTextToArea(_text, Graphics.FONT_SMALL,
            dc.getWidth() * 8 / 10, dc.getHeight() / 2, true);
        dc.drawText(dc.getWidth() / 2, dc.getHeight() / 2, Graphics.FONT_SMALL,
            words != null ? words : _text, Paint.CENTRE);
    }
}

class LoadingDelegate extends WatchUi.BehaviorDelegate {
    private var _view as LoadingView;

    function initialize(view as LoadingView) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onSelect() as Boolean {
        _view.retry();
        return true;
    }
}
