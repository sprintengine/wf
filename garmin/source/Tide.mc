import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

//! The tide at an hour, in the round window: the window fills with the sea, to
//! the top at high water, behind an arrow that points up as the tide comes in.
class TideIcon extends WatchUi.Drawable {
    //! From a low water to the next high one, or back, in seconds.
    private const HALF = 22360;
    private var _level as Float = 0.0;
    private var _rising as Boolean = false;

    //! `tides` are the high and low waters round the time, and never empty.
    function initialize(tides as Array<Dictionary>, seconds as Number) {
        Drawable.initialize({});
        var i = 0;
        while (i < tides.size() && Forecast.number(tides[i], "t") <= seconds) {
            i++;
        }
        var from = i > 0 ? Forecast.number(tides[i - 1], "t") : Forecast.number(tides[0], "t") - HALF;
        var to = i < tides.size() ? Forecast.number(tides[i], "t") : from + HALF;
        var high = tides[i < tides.size() ? i : i - 1]["high"] == true ? true : false;
        _rising = (i < tides.size()) == high;
        // The tide runs slowly at either end and fast in the middle.
        var share = (1 - Math.cos(Math.PI * (seconds - from) / (to - from))) / 2;
        _level = (_rising ? share : 1 - share).toFloat();
    }

    function draw(dc as Graphics.Dc) as Void {
        var x = dc.getWidth() / 2;
        var y = dc.getHeight() / 2;
        var r = (x < y ? x : y).toFloat();
        // The sea is the part of the circle below its level.
        var reach = Math.acos(1 - 2 * _level);
        var sea = [] as Array<Graphics.Point2D>;
        for (var i = -16; i <= 16; i++) {
            var angle = reach * i / 16;
            sea.add([x + r * Math.sin(angle), y + r * Math.cos(angle)]);
        }
        dc.setColor(Paint.SEA, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon(sea);
        var up = _rising ? -r : r;
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.fillPolygon([
            [x, y + up * 0.55], [x + r * 0.4, y + up * 0.08], [x + r * 0.13, y + up * 0.08],
            [x + r * 0.13, y - up * 0.5], [x - r * 0.13, y - up * 0.5],
            [x - r * 0.13, y + up * 0.08], [x - r * 0.4, y + up * 0.08]
        ] as Array<Graphics.Point2D>);
    }
}
