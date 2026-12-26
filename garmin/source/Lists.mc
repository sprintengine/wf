import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

//! A list's title: a name, and under it why the forecast is an old one, if it
//! is, and when it was made.
class ListTitle extends WatchUi.Drawable {
    private var _name as String;
    private var _old as String?;

    function initialize(name as String, answer as Dictionary, error as String?) {
        Drawable.initialize({});
        _name = name;
        if (error != null || answer["stale"] as Boolean) {
            _old = (error != null ? error : "Old forecast") + "\nFrom " + Forecast.when(Forecast.number(answer, "run"));
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        var x = dc.getWidth() * 0.2;
        var old = _old;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        dc.drawText(x, dc.getHeight() * (old == null ? 0.6 : 0.38), Graphics.FONT_TINY, _name, Paint.LEFT);
        if (old != null) {
            dc.setColor(Paint.ALARM, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x, dc.getHeight() * 0.74, Graphics.FONT_XTINY, old, Paint.LEFT);
        }
    }
}

//! A line of words, where a list has nothing to show.
class LineItem extends WatchUi.CustomMenuItem {
    private var _text as String;

    function initialize(text as String) {
        CustomMenuItem.initialize(null, {});
        _text = text;
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth() * Paint.MARGIN, dc.getHeight() / 2, Graphics.FONT_XTINY, _text, Paint.LEFT);
    }
}

//! The wind in the round window that these watches cut out of a list's corner,
//! for the row that the rider is on.
class WindIcon extends WatchUi.Drawable {
    private var _row as Dictionary;

    function initialize(row as Dictionary) {
        Drawable.initialize({});
        _row = row;
    }

    function draw(dc as Graphics.Dc) as Void {
        var x = dc.getWidth() / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, dc.getHeight() * 0.34, Graphics.FONT_MEDIUM, Forecast.number(_row, "wind").toString(), Paint.CENTRE);
        Paint.arrow(dc, x, dc.getHeight() * 0.74, dc.getHeight() * 0.15, _row["dir"] as String);
    }
}

//! A spot, or an hour: its name, its stars with any words after them, and its
//! wind.
class RatedItem extends WatchUi.CustomMenuItem {
    private var _title as String;
    private var _stars as Number;
    private var _words as String;
    private var _row as Dictionary;

    function initialize(id as String?, title as String, row as Dictionary, words as String) {
        CustomMenuItem.initialize(id, {});
        setIcon(new WindIcon(row));
        _title = title;
        _stars = Forecast.number(row, "stars");
        _words = words;
        _row = row;
    }

    function draw(dc as Graphics.Dc) as Void {
        var x = dc.getWidth() * Paint.MARGIN;
        // Closer than the font sets them, to stay inside the watch's highlight.
        var line = dc.getFontHeight(Graphics.FONT_XTINY) * 0.86;
        var y = dc.getHeight() / 2;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y - line, isFocused() ? Graphics.FONT_TINY : Graphics.FONT_XTINY, _title, Paint.LEFT);
        if (_stars > 0) {
            var r = line * 0.4;
            Paint.stars(dc, x, y, r, _stars);
            dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x + Paint.starsWidth(_stars, r) + r, y, Graphics.FONT_XTINY, _words, Paint.LEFT);
        } else {
            dc.setColor(Paint.QUIET, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x, y, Graphics.FONT_XTINY, "No stars", Paint.LEFT);
        }
        Paint.wind(dc, x, y + line, Graphics.FONT_XTINY, _row);
    }
}

//! A list with room for a row's three lines, whatever size the screen is.
class ForecastMenu extends WatchUi.CustomMenu {
    function initialize(name as String, answer as Dictionary, error as String?) {
        var line = Graphics.getFontHeight(Graphics.FONT_XTINY);
        CustomMenu.initialize((line * 3.2).toNumber(), Graphics.COLOR_BLACK, {
            :title => new ListTitle(name, answer, error),
            :titleItemHeight => (System.getDeviceSettings().screenHeight * 0.36).toNumber()
        });
    }
}

class NearbyMenu extends ForecastMenu {
    function initialize(title as String, answer as Dictionary, error as String?) {
        ForecastMenu.initialize(title, answer, error);
        var all = Forecast.rows(answer, "spots");
        var spots = Forecast.ahead(all, "to", 0);
        for (var i = 0; i < spots.size(); i++) {
            var spot = spots[i];
            addItem(new RatedItem(spot["id"] as String, spot["name"] as String, spot,
                Forecast.when(Forecast.number(spot, "from"))));
        }
        if (spots.size() == 0) {
            // An empty list must not read as no wind when a storm emptied it, or
            // when it is an old one whose times have all passed.
            addItem(new LineItem(answer["withheld"] as Boolean ? "Warning in force.\nSee wingfoil.ie"
                : all.size() > 0 ? "This forecast\nhas run out"
                : Forecast.number(answer, "searched") == 0 ? "No spots near you"
                : "No good wind\nin the next two days"));
        }
    }
}

class NearbyDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as MenuItem) as Void {
        var id = item.getId();
        if (id instanceof String) {
            var view = new LoadingView(new SpotLoader(id));
            WatchUi.pushView(view, new LoadingDelegate(view), WatchUi.SLIDE_LEFT);
        }
    }
}

//! A spot's light hours.
class SpotMenu extends ForecastMenu {
    function initialize(answer as Dictionary, error as String?) {
        ForecastMenu.initialize(answer["name"] as String, answer, error);
        var hours = Forecast.ahead(Forecast.rows(answer, "hours"), "t", 3600);
        for (var i = 0; i < hours.size(); i++) {
            addItem(new RatedItem(null, Forecast.when(Forecast.number(hours[i], "t")), hours[i], ""));
        }
        if (hours.size() == 0) {
            addItem(new LineItem("No hours left\nin this forecast"));
        }
    }
}
