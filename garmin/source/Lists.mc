import Toybox.Graphics;
import Toybox.Lang;
import Toybox.System;
import Toybox.WatchUi;

typedef BitmapType as WatchUi.BitmapResource or Graphics.BitmapReference;

//! A list's title: its name and its day, and under them what the rider should
//! know about the forecast, if anything.
class ListTitle extends WatchUi.Drawable {
    private var _name as String;
    private var _day as String;
    private var _note as String?;

    function initialize(name as String, day as String, note as String?) {
        Drawable.initialize({});
        _name = name;
        _day = day;
        _note = note;
    }

    function draw(dc as Graphics.Dc) as Void {
        var x = dc.getWidth() * (_note == null ? 0.2 : 0.25);
        var line = dc.getFontHeight(Graphics.FONT_XTINY);
        var note = _note;
        var y = dc.getHeight() * 0.52;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_BLACK);
        dc.clear();
        if (note != null) {
            // The note's two lines stand under the round window.
            y = dc.getHeight() - line * 3.8;
            dc.setColor(Paint.ALARM, Graphics.COLOR_TRANSPARENT);
            dc.drawText(x, dc.getHeight() - line * 1.2, Graphics.FONT_XTINY, note, Paint.LEFT);
        }
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, Graphics.FONT_TINY, _name, Paint.LEFT);
        dc.setColor(Paint.QUIET, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y + line * 1.1, Graphics.FONT_XTINY, _day, Paint.LEFT);
    }
}

//! A line of words: where a list has nothing to show, or the way to the units.
class LineItem extends WatchUi.CustomMenuItem {
    protected var _text as String;

    function initialize(id as Symbol?, text as String) {
        CustomMenuItem.initialize(id, {});
        _text = text;
    }

    function draw(dc as Graphics.Dc) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(dc.getWidth() * Paint.MARGIN, dc.getHeight() / 2, Graphics.FONT_XTINY, _text, Paint.LEFT);
    }
}

//! The way to the next day: its name, and an arrow to the right, where the
//! start button is. Back returns to the day before.
class DayItem extends LineItem {
    function initialize(day as String) {
        LineItem.initialize(:next, day);
    }

    function draw(dc as Graphics.Dc) as Void {
        LineItem.draw(dc);
        var x = dc.getWidth() * Paint.MARGIN + dc.getTextWidthInPixels(_text, Graphics.FONT_XTINY);
        var r = dc.getFontHeight(Graphics.FONT_XTINY) * 0.3;
        var y = dc.getHeight() / 2;
        dc.fillPolygon([[x + r * 2, y - r], [x + r * 3.4, y], [x + r * 2, y + r]] as Array<Graphics.Point2D>);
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
        dc.drawText(x, dc.getHeight() * 0.34, Graphics.FONT_MEDIUM, Units.wind(Forecast.number(_row, "wind")), Paint.CENTRE);
        Paint.arrow(dc, x, dc.getHeight() * 0.74, dc.getHeight() * 0.15, _row["dir"] as String);
    }
}

//! A few lines of a list, with a picture in the corner's window. What the lines
//! say is the kind of row's own.
class ForecastItem extends WatchUi.CustomMenuItem {
    //! From one line to the next, as a share of the font's height.
    private const LINE = 1.16;
    //! A star's size, and where the words after an icon start, in lines.
    protected const STAR = 0.32;
    protected const AFTER = 1.65;
    protected var _row as Dictionary;
    private var _waves as BitmapType?;

    function initialize(id as String?, icon as Drawable, row as Dictionary) {
        CustomMenuItem.initialize(id, {});
        setIcon(icon);
        _row = row;
        if (row["sea"] != null) {
            _waves = WatchUi.loadResource(Rez.Drawables.waves) as BitmapType;
        }
    }

    function draw(dc as Graphics.Dc) as Void {
        lines(dc, dc.getWidth() * Paint.MARGIN, dc.getHeight() / 2,
            dc.getFontHeight(Graphics.FONT_XTINY) * LINE);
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

    //! The wind at `y` and the waves on the next line, each with its stars.
    protected function conditions(dc as Graphics.Dc, x as Numeric, y as Numeric, line as Numeric) as Void {
        var font = Graphics.FONT_XTINY;
        // The figures start in line under each other, and so do the stars.
        var start = line * AFTER;
        var stars = Paint.wind(dc, x, y, font, _row, start);
        var waves = _waves;
        if (waves != null) {
            var sea = _row["sea"] as Dictionary;
            var text = Units.waves((sea["low"] as Numeric).toFloat(), (sea["high"] as Numeric).toFloat());
            if (sea["period"] != null) {
                text += " " + Forecast.number(sea, "period") + "s";
            }
            dc.drawBitmap(x, y + line - waves.getHeight() / 2, waves);
            words(dc, x + start, y + line, font, text);
            var end = x + start + dc.getTextWidthInPixels(text, font);
            stars = end > stars ? end : stars;
            Paint.stars(dc, stars + line * 0.4, y + line, line * STAR, Forecast.number(sea, "stars"), Paint.GREEN);
        }
        Paint.stars(dc, stars + line * 0.4, y, line * STAR, Forecast.number(_row, "stars"), Paint.PINK);
    }

    protected function words(dc as Graphics.Dc, x as Numeric, y as Numeric, font as Graphics.FontDefinition, text as String) as Void {
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(x, y, font, text, Paint.LEFT);
    }
}

//! A spot: its name, then its best window's time and weather, then the wind
//! and the waves of it.
class SpotItem extends ForecastItem {
    private var _sky as BitmapType?;

    function initialize(spot as Dictionary) {
        ForecastItem.initialize(spot["id"] as String, new WindIcon(spot), spot);
        _sky = Sky.icon(spot["sky"] as String?);
    }

    protected function lines(dc as Graphics.Dc, x as Numeric, y as Numeric, line as Numeric) as Void {
        // Four lines about the middle, or three where there are no waves.
        y -= _row["sea"] != null ? line / 2 : 0;
        title(dc, x, y - line, _row["name"] as String);
        var start = x + line * AFTER;
        var sky = _sky;
        if (sky != null) {
            dc.drawBitmap(x, y - sky.getHeight() / 2, sky);
        }
        words(dc, start, y, Graphics.FONT_XTINY, Forecast.clock(Forecast.number(_row, "from"))
            + "-" + Forecast.clock(Forecast.number(_row, "to")));
        conditions(dc, x, y + line, line);
    }
}

//! The site's sky glyphs.
module Sky {
    function icon(name as String?) as BitmapType? {
        var skies = {
            "clear" => Rez.Drawables.clear,
            "partly" => Rez.Drawables.partly,
            "cloudy" => Rez.Drawables.cloudy,
            "fog" => Rez.Drawables.fog,
            "drizzle" => Rez.Drawables.drizzle,
            "rain" => Rez.Drawables.rain,
            "showers" => Rez.Drawables.showers,
            "thunder" => Rez.Drawables.thunder,
            "snow" => Rez.Drawables.snow
        } as Dictionary<Object, ResourceId>;
        var id = name != null ? skies[name] : null;
        return id != null ? WatchUi.loadResource(id) as BitmapType : null;
    }
}

//! An hour: its time and weather, then its wind, then its waves, the last two
//! with their stars. The tide is in the round window.
class HourItem extends ForecastItem {
    private var _time as String;
    private var _sky as BitmapType?;

    function initialize(hour as Dictionary, time as String, tides as Array<Dictionary>) {
        ForecastItem.initialize(null, tides.size() == 0 ? new WindIcon(hour)
            : new TideIcon(tides, Forecast.number(hour, "t")), hour);
        _time = time;
        _sky = Sky.icon(hour["sky"] as String?);
    }

    protected function lines(dc as Graphics.Dc, x as Numeric, y as Numeric, line as Numeric) as Void {
        var font = Graphics.FONT_XTINY;
        var after = title(dc, x, y - line, _time);
        var sky = _sky;
        if (sky != null) {
            dc.drawBitmap(after, y - line - sky.getHeight() / 2, sky);
            after += sky.getWidth() + line * 0.35;
        }
        if (_row["air"] != null) {
            words(dc, after, y - line, font, Forecast.number(_row, "air") + "\u00B0");
        }
        conditions(dc, x, y, line);
    }
}

//! A list with room for a row's `lines`, whatever size the screen is.
class ForecastMenu extends WatchUi.CustomMenu {
    function initialize(name as String, day as String, note as String?, lines as Number) {
        var line = Graphics.getFontHeight(Graphics.FONT_XTINY);
        CustomMenu.initialize((line * (lines * 1.35 + 0.35)).toNumber(), Graphics.COLOR_BLACK, {
            :title => new ListTitle(name, day, note),
            :titleItemHeight => (System.getDeviceSettings().screenHeight * (note != null ? 0.44 : 0.36)).toNumber()
        });
    }
}

//! One day's best spots. `day` counts the days whose light is still to come.
class NearbyMenu extends ForecastMenu {
    function initialize(answer as Dictionary, note as String?, day as Number) {
        var days = Forecast.ahead(Forecast.rows(answer, "days"), "to", 0);
        var its = day < days.size() ? days[day] : {} as Dictionary;
        ForecastMenu.initialize("Nearby", its.isEmpty() ? "" : Forecast.dayName(Forecast.number(its, "from")), note, 4);
        var all = Forecast.rows(its, "spots");
        var spots = Forecast.ahead(all, "to", 0);
        for (var i = 0; i < spots.size(); i++) {
            addItem(new SpotItem(spots[i]));
        }
        if (spots.size() == 0) {
            // An empty list must not read as no wind when a storm emptied it, or
            // when it is an old one whose days have all passed.
            addItem(new LineItem(null, its.isEmpty() ? "This forecast\nhas run out"
                : its["withheld"] as Boolean ? "Warning in force.\nSee wingfoil.ie"
                : Forecast.number(answer, "searched") == 0 ? "No spots near you"
                : all.size() > 0 ? "No more good wind"
                : "No good wind"));
        }
        if (day + 1 < days.size()) {
            addItem(new DayItem(Forecast.dayName(Forecast.number(days[day + 1], "from"))));
        }
        if (day == 0) {
            addItem(new LineItem(:units, "Units"));
        }
    }
}

class NearbyDelegate extends WatchUi.Menu2InputDelegate {
    private var _answer as Dictionary;
    private var _note as String?;
    private var _day as Number;

    function initialize(answer as Dictionary, note as String?, day as Number) {
        Menu2InputDelegate.initialize();
        _answer = answer;
        _note = note;
        _day = day;
    }

    function onSelect(item as MenuItem) as Void {
        var id = item.getId();
        if (id instanceof String) {
            var days = Forecast.ahead(Forecast.rows(_answer, "days"), "to", 0);
            var from = _day < days.size() ? Forecast.number(days[_day], "from") : 0;
            var view = new LoadingView(new SpotLoader(id, from));
            WatchUi.pushView(view, new LoadingDelegate(view), WatchUi.SLIDE_LEFT);
        } else if (id == :next) {
            WatchUi.pushView(new NearbyMenu(_answer, _note, _day + 1),
                new NearbyDelegate(_answer, _note, _day + 1), WatchUi.SLIDE_LEFT);
        } else if (id == :units) {
            WatchUi.pushView(new UnitsMenu(), new UnitsDelegate(), WatchUi.SLIDE_LEFT);
        }
    }
}

//! A spot's light hours on one day: the first that has any from `from` on.
class SpotMenu extends ForecastMenu {
    //! The first hour of the day after, or null.
    var next as Number?;

    function initialize(answer as Dictionary, note as String?, from as Number) {
        var hours = Forecast.ahead(Forecast.rows(answer, "hours"), "t", 3600);
        var tides = Forecast.rows(answer, "tides");
        var items = [] as Array<HourItem>;
        var day = null as String?;
        var after = null as Number?;
        for (var i = 0; i < hours.size() && after == null; i++) {
            var t = Forecast.number(hours[i], "t");
            if (t + 3600 <= from) {
                continue;
            }
            var its = Forecast.dayName(t);
            if (day != null && !day.equals(its)) {
                after = t;
            } else {
                day = its;
                items.add(new HourItem(hours[i], Forecast.clock(t), tides));
            }
        }
        next = after;
        ForecastMenu.initialize(answer["name"] as String, day != null ? day : "", note, 3);
        for (var i = 0; i < items.size(); i++) {
            addItem(items[i]);
        }
        if (items.size() == 0) {
            addItem(new LineItem(null, "No hours left\nin this forecast"));
        }
        if (after != null) {
            addItem(new DayItem(Forecast.dayName(after)));
        }
    }
}

class SpotDelegate extends WatchUi.Menu2InputDelegate {
    private var _answer as Dictionary;
    private var _note as String?;
    private var _next as Number?;

    function initialize(answer as Dictionary, note as String?, next as Number?) {
        Menu2InputDelegate.initialize();
        _answer = answer;
        _note = note;
        _next = next;
    }

    function onSelect(item as MenuItem) as Void {
        var next = _next;
        if (item.getId() == :next && next != null) {
            var menu = new SpotMenu(_answer, _note, next);
            WatchUi.pushView(menu, new SpotDelegate(_answer, _note, menu.next), WatchUi.SLIDE_LEFT);
        }
    }
}
