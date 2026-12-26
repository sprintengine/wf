import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.PersistedContent;
import Toybox.Position;
import Toybox.Time;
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

    //! The list for an answer; `error` is why it is an old one, or null.
    function open(answer as Dictionary, error as String?) as Void {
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
        var why = code == -104 ? "No phone connection" : "No forecast (" + code + ")";
        var old = last();
        if (old != null) {
            open(old, why);
        } else {
            view.fail(why);
        }
    }
}

class NearbyLoader extends Loader {
    function initialize() {
        Loader.initialize();
    }

    function start() as Void {
        var info = Position.getInfo();
        if (info.accuracy != Position.QUALITY_NOT_AVAILABLE && info.position != null) {
            onPosition(info);
            return;
        }
        // The GPS is slow and costs battery, so it is the last resort.
        var place = Application.Storage.getValue("place");
        if (place instanceof Array) {
            Forecast.nearby(place as Array<String>, method(:onAnswer));
            return;
        }
        (_view as LoadingView).say("Finding where you are.\nStay outside.");
        Position.enableLocationEvents(Position.LOCATION_ONE_SHOT, method(:onPosition));
    }

    function onPosition(info as Position.Info) as Void {
        var view = _view;
        var position = info.position;
        if (view == null || !view.shown || position == null) {
            return;
        }
        // Two decimal places, about a kilometre: no more leaves the watch.
        var degrees = position.toDegrees();
        var place = [degrees[0].format("%.2f"), degrees[1].format("%.2f")] as Array<String>;
        Application.Storage.setValue("place", place as Array<Application.Storage.ValueType>);
        view.say("Getting the forecast");
        Forecast.nearby(place, method(:onAnswer));
    }

    function keep(answer as Answer) as Void {
        Application.Storage.setValue("nearby", answer);
        Application.Storage.setValue("fetched", Time.now().value());
    }

    function last() as Dictionary? {
        return Forecast.kept("nearby");
    }

    function open(answer as Dictionary, error as String?) as Void {
        WatchUi.switchToView(new NearbyMenu(answer, error), new NearbyDelegate(), WatchUi.SLIDE_IMMEDIATE);
    }
}

class SpotLoader extends Loader {
    private var _id as String;

    function initialize(id as String) {
        Loader.initialize();
        _id = id;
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
        WatchUi.switchToView(new SpotMenu(answer, error), new Menu2InputDelegate(), WatchUi.SLIDE_IMMEDIATE);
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
