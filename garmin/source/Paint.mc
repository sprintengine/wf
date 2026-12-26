import Toybox.Graphics;
import Toybox.Lang;
import Toybox.Math;

//! The few marks that the glance and the lists share.
(:glance)
module Paint {
    const PINK = 0xFF5AAE;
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
    function stars(dc as Graphics.Dc, left as Numeric, y as Numeric, r as Numeric, count as Number) as Void {
        dc.setColor(PINK, Graphics.COLOR_TRANSPARENT);
        for (var i = 0; i < count; i++) {
            star(dc, left + r * 1.2 + i * r * 2.4, y, r);
        }
    }
}
