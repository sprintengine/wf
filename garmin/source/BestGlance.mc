import Toybox.Application;
import Toybox.Graphics;
import Toybox.Lang;
import Toybox.PersistedContent;
import Toybox.Time;
import Toybox.WatchUi;

//! The best spot near the rider, among the watch's glances. It asks
//! for the place that the app last used, and never turns on the GPS.
(:glance)
class BestGlance extends WatchUi.GlanceView {
    private const FRESH = 1800;

    function initialize() {
        GlanceView.initialize();
    }

    function onShow() as Void {
        var place = Application.Storage.getValue("place");
        var fetched = Application.Storage.getValue("fetched");
        var old = !(fetched instanceof Number) || Time.now().value() - fetched > FRESH;
        if (old && place instanceof Array) {
            Forecast.nearby(place as Array<String>, method(:onAnswer));
        }
    }

    function onAnswer(code as Number, data as Dictionary or String or PersistedContent.Iterator or Null) as Void {
        if (code == 200 && data instanceof Dictionary) {
            Application.Storage.setValue("nearby", data as Answer);
            Application.Storage.setValue("fetched", Time.now().value());
            WatchUi.requestUpdate();
        }
    }

    //! The spots of the first day that has any left.
    private function best(answer as Dictionary) as Array<Dictionary> {
        var days = Forecast.rows(answer, "days");
        var spots = [] as Array<Dictionary>;
        for (var i = 0; i < days.size() && spots.size() == 0; i++) {
            spots = Forecast.ahead(Forecast.rows(days[i], "spots"), "to", 0);
        }
        return spots;
    }

    function onUpdate(dc as Graphics.Dc) as Void {
        var font = Graphics.FONT_XTINY;
        var line = dc.getFontHeight(font);
        var middle = dc.getHeight() / 2;
        var answer = Forecast.kept("nearby");
        var spots = answer == null ? [] as Array<Dictionary>
            : best(answer);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        if (spots.size() == 0) {
            dc.drawText(0, middle - line / 2, font, "wingfoil.ie", Paint.LEFT);
            dc.setColor(Paint.QUIET, Graphics.COLOR_TRANSPARENT);
            dc.drawText(0, middle + line / 2, font, "Spots near you", Paint.LEFT);
            return;
        }
        var spot = spots[0];
        dc.drawText(0, middle - line, font, spot["name"] as String, Paint.LEFT);
        var r = line * 0.34;
        var stars = Forecast.number(spot, "stars");
        Paint.stars(dc, 0, middle, r, stars, Paint.PINK);
        dc.setColor(Graphics.COLOR_WHITE, Graphics.COLOR_TRANSPARENT);
        dc.drawText(Paint.starsWidth(stars, r) + r, middle, font,
            Forecast.when(Forecast.number(spot, "from")), Paint.LEFT);
        Paint.wind(dc, 0, middle + line, font, spot, line * 1.4);
    }
}
