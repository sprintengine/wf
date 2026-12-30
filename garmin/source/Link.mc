import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.PersistedContent;
import Toybox.System;
import Toybox.Timer;
import Toybox.WatchUi;

//! Links the watch to a rider's account: it shows a code, which they type on
//! the site, and asks every few seconds whether they have.
class LinkView extends WatchUi.View {
    private const EVERY_MS = 5000;
    private var _timer as Timer.Timer = new Timer.Timer();
    private var _code as String?;
    private var _secret as String?;
    //! When the code stops working, on the watch's own clock.
    private var _until as Number = 0;
    private var _words as String = "Getting a code";
    private var _shown as Boolean = false;

    function initialize() {
        View.initialize();
    }

    function onShow() as Void {
        _shown = true;
        if (Site.secret() != null) {
            _words = "This watch is linked.\nUnlink it on wingfoil.ie";
        } else if (_code == null) {
            begin();
        } else {
            wait();
        }
    }

    function onHide() as Void {
        _shown = false;
        _timer.stop();
    }

    //! Asks for a code, the first or after a failure.
    function begin() as Void {
        if (Site.secret() == null && _code == null) {
            _words = "Getting a code";
            Site.ask("", {} as Dictionary<Object, Object>, null, method(:onCode));
            WatchUi.requestUpdate();
        }
    }

    private function wait() as Void {
        _timer.start(method(:onWaited), EVERY_MS, false);
    }

    function onCode(code as Number, data as Dictionary or String or PersistedContent.Iterator or Null) as Void {
        if (code == 200 && data instanceof Dictionary) {
            _code = data["code"] as String;
            _secret = data["secret"] as String;
            _until = System.getTimer() + (data["seconds"] as Number) * 1000;
            if (_shown) {
                wait();
            }
        } else {
            _words = Site.why(code) + "\nPress start to try again";
        }
        WatchUi.requestUpdate();
    }

    function onWaited() as Void {
        Site.ask("/linked", null, _secret, method(:onLinked));
    }

    function onLinked(code as Number, data as Dictionary or String or PersistedContent.Iterator or Null) as Void {
        if (code == 200 && data instanceof Dictionary && data["linked"] == true) {
            Application.Storage.setValue("secret", _secret as String);
            _code = null;
            _words = "Linked. Your rides will\ngo to wingfoil.ie";
            App.sender().start();
        } else if (code == 401 || System.getTimer() > _until) {
            _code = null;
            if (_shown) {
                begin();
            }
        } else if (_shown) {
            wait();
        }
        WatchUi.requestUpdate();
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        var x = dc.getWidth() / 2;
        var y = dc.getHeight() / 2;
        var code = _code;
        if (code == null) {
            dc.drawText(x, y, Graphics.FONT_TINY, _words, Paint.CENTRE);
            return;
        }
        var line = dc.getFontHeight(Graphics.FONT_XTINY);
        dc.drawText(x, y - line * 2.4, Graphics.FONT_XTINY, "Type this at\nwingfoil.ie/dashboard", Paint.CENTRE);
        dc.setColor(Paint.PINK, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y + line * 0.4, Graphics.FONT_LARGE, code.substring(0, 3) + " " + code.substring(3, 6), Paint.CENTRE);
    }
}

class LinkDelegate extends WatchUi.BehaviorDelegate {
    private var _view as LinkView;

    function initialize(view as LinkView) {
        BehaviorDelegate.initialize();
        _view = view;
    }

    function onSelect() as Boolean {
        _view.begin();
        return true;
    }
}
