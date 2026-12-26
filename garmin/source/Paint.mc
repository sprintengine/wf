import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

//! The few marks that the glance and the lists share.
(:glance)
module Paint {
    const PINK = 0xFF5AAE;
    //! The wave stars' green, as pink is the wind's.
    const GREEN = 0x93C96A;
    const SEA = 0x1F6F9F;
    const ALARM = 0xFF7D70;
    const QUIET = 0xAAAAB4;
    //! Where a line starts, as a share of the width: clear of the round edge.
    const MARGIN = 0.13;
    const LEFT = Graphics.TEXT_JUSTIFY_LEFT | Graphics.TEXT_JUSTIFY_VCENTER;
    const CENTRE = Graphics.TEXT_JUSTIFY_CENTER | Graphics.TEXT_JUSTIFY_VCENTER;

    function star(dc as Graphics.Dc, x as Numeric, y as Numeric, r as Numeric) as Void {
        var points = [] as Array<Graphics.Point2D>;
        for (var i = 0; i < 10; i++) {
            var reach = i % 2 == 0 ? r : r * 0.42;
            var angle = Math.PI * i / 5;
            points.add([x + reach * Math.sin(angle), y - reach * Math.cos(angle)]);
        }
        dc.fillPolygon(points);
    }

    //! How wide a row of stars is.
    function starsWidth(count as Number, r as Numeric) as Numeric {
        return count * r * 2.4;
    }

    //! A row of stars from `left`, centred on `y`.
    function stars(dc as Graphics.Dc, left as Numeric, y as Numeric, r as Numeric, count as Number, colour as Number) as Void {
        dc.setColor(colour, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < count; i++) {
            star(dc, left + r * 1.2 + i * r * 2.4, y, r);
        }
    }

    //! An arrow the way that the wind blows, as on the site's map: a west wind,
    //! "W", points east. `r` is half its length.
    function arrow(dc as Graphics.Dc, x as Numeric, y as Numeric, r as Numeric, from as String) as Void {
        var points = ["N", "NNE", "NE", "ENE", "E", "ESE", "SE", "SSE",
            "S", "SSW", "SW", "WSW", "W", "WNW", "NW", "NNW"] as Array<String>;
        var angle = Math.PI * (points.indexOf(from) / 8.0 + 1);
        var sin = Math.sin(angle);
        var cos = Math.cos(angle);
        // Pointing up: the tip, the right barb, the notch and the left barb.
        var shape = [[0, -1], [0.58, 1], [0, 0.6], [-0.58, 1]] as Array<Array<Numeric> >;
        var turned = [] as Array<Graphics.Point2D>;
        for (var i = 0; i < shape.size(); i++) {
            var across = shape[i][0] * r;
            var down = shape[i][1] * r;
            turned.add([x + across * cos - down * sin, y + across * sin + down * cos]);
        }
        dc.fillPolygon(turned);
    }

    //! The wind from `x`: its arrow, its speed and its gust. The words start
    //! `after` along. It returns where they end.
    function wind(dc as Graphics.Dc, x as Numeric, y as Numeric, font as Graphics.FontDefinition, row as Dictionary, after as Numeric) as Numeric {
        var words = Forecast.wind(row);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        arrow(dc, x + after * 0.42, y, dc.getFontHeight(font) * 0.4, row["dir"] as String);
        dc.drawText(x + after, y, font, words, LEFT);
        return x + after + dc.getTextWidthInPixels(words, font);
    }
}
