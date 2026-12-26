import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.Time;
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

//! Three lines of a list, with the wind in the corner's window. What the lines
//! say is the kind of row's own.
class ForecastItem extends WatchUi.CustomMenuItem {
    protected var _row as Dictionary;

    function initialize(id as String?, row as Dictionary) {
        CustomMenuItem.initialize(id, {});
        setIcon(new WindIcon(row));
        _row = row;
    }

    function draw(dc as Graphics.Dc) as Void {
        // Closer than the font sets them, to stay inside the watch's highlight.
        lines(dc, dc.getWidth() * Paint.MARGIN, dc.getHeight() / 2,
            dc.getFontHeight(Graphics.FONT_XTINY) * 0.86);
    }

    //! The lines from `x`, the second at `y`, each `line` from the next.
    protected function lines(dc as Graphics.Dc, x as Numeric, y as Numeric, line as Numeric) as Void {
    }

    //! The first line, larger on the row that the rider is on. It returns
    //! where the next words can start.
    protected function title(dc as Graphics.Dc, x as Numeric, y as Numeric, text as String) as Numeric {
        var font = isFocused() ? Graphics.FONT_TINY : Graphics.FONT_XTINY;
        words(dc, x, y, font, text);
        return x + dc.getTextWidthInPixels(text + " ", font);
    }

    protected function words(dc as Graphics.Dc, x as Numeric, y as Numeric, font as Graphics.FontDefinition, text as String) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, font, text, Paint.LEFT);
    }
}

//! A spot: its name, then its best window's stars and time, then its wind.
class SpotItem extends ForecastItem {
    function initialize(spot as Dictionary) {
        ForecastItem.initialize(spot["id"] as String, spot);
    }

    protected function lines(dc as Graphics.Dc, x as Numeric, y as Numeric, line as Numeric) as Void {
        title(dc, x, y - line, _row["name"] as String);
        var r = line * 0.4;
        var stars = Forecast.number(_row, "stars");
        Paint.stars(dc, x, y, r, stars);
        words(dc, x + Paint.starsWidth(stars, r) + r, y, Graphics.FONT_XTINY,
            Forecast.when(Forecast.number(_row, "from")));
        Paint.wind(dc, x, y + line, Graphics.FONT_XTINY, _row);
    }
}

//! An hour: its time and stars, then its wind and waves, then its weather and
//! which way the tide is going.
class HourItem extends ForecastItem {
    private var _time as String;
    private var _sky as String;

    function initialize(hour as Dictionary, time as String, tide as String?) {
        ForecastItem.initialize(null, hour);
        _time = time;
        var sky = hour["air"] != null ? Forecast.number(hour, "air") + "\u00B0 " : "";
        if (hour["sky"] != null) {
            // The one glyph whose name is not a word on its own.
            sky += (hour["sky"] as String).equals("partly") ? "some cloud" : hour["sky"] as String;
        }
        if (tide != null) {
            sky += (sky.equals("") ? "" : ", ") + tide;
        }
        _sky = sky;
    }

    protected function lines(dc as Graphics.Dc, x as Numeric, y as Numeric, line as Numeric) as Void {
        var after = title(dc, x, y - line, _time);
        Paint.stars(dc, after, y - line, line * 0.4, Forecast.number(_row, "stars"));
        after = Paint.wind(dc, x, y, Graphics.FONT_XTINY, _row);
        var waves = _row["waves"];
        if (waves != null) {
            words(dc, after, y, Graphics.FONT_XTINY, (waves as Numeric).format("%.1f") + " m waves");
        }
        words(dc, x, y + line, Graphics.FONT_XTINY, _sky);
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
            addItem(new SpotItem(spots[i]));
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
        var tides = Forecast.rows(answer, "tides");
        var day = Forecast.day(Time.now().value());
        for (var i = 0; i < hours.size(); i++) {
            var t = Forecast.number(hours[i], "t");
            // The day is said once, on its first hour, and today's not at all.
            var its = Forecast.day(t);
            var time = its.equals(day) ? Forecast.clock(t) : its + " " + Forecast.clock(t);
            day = its;
            addItem(new HourItem(hours[i], time, Forecast.tide(tides, t)));
        }
        if (hours.size() == 0) {
            addItem(new LineItem("No hours left\nin this forecast"));
        }
    }
}
