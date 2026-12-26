import Toybox.Application;
import Toybox.Lang;
import Toybox.Math;
import Toybox.WatchUi;

//! The units that the rider reads the wind and the waves in: knots and feet
//! unless they choose others.
(:glance)
module Units {
    //! The wind in whole knots, in the rider's units.
    function wind(knots as Number) as String {
        switch (chosen("windUnit")) {
            case 1: return Math.round(knots * 1.852).format("%d");
            case 2: return Math.round(knots * 1.15078).format("%d");
            case 3: return Math.round(knots * 0.514444).format("%d");
            case 4: return force(knots).toString();
        }
        return knots.toString();
    }

    function force(knots as Number) as Number {
        // The least knots of each force from 1.
        var least = [1, 4, 7, 11, 17, 22, 28, 34, 41, 48, 56, 64] as Array<Number>;
        var i = 0;
        while (i < least.size() && knots >= least[i]) {
            i++;
        }
        return i;
    }

    //! A wave's face as the site gives it: "3-4ft", "<1ft" or "0.9-1.2m".
    function waves(low as Float, high as Float) as String {
        var metres = chosen("waveUnit") == 1;
        var from = metres ? low.format("%.1f") : Math.round(low * 3.28084).format("%d");
        var to = metres ? high.format("%.1f") : Math.round(high * 3.28084).format("%d");
        if (from.equals("0")) {
            return "<1ft";
        }
        return (from.equals(to) ? from : from + "-" + to) + (metres ? "m" : "ft");
    }

    //! Which of a setting's units is chosen, from 0.
    function chosen(setting as String) as Number {
        var value = Application.Storage.getValue(setting);
        return value instanceof Number ? value : 0;
    }
}

//! The two units, each changed to its next by pressing it.
class UnitsMenu extends WatchUi.Menu2 {
    function initialize() {
        Menu2.initialize({ :title => "Units" });
        addItem(new UnitItem("Wind", "windUnit",
            ["Knots", "km/h", "mph", "m/s", "Force"] as Array<String>));
        addItem(new UnitItem("Waves", "waveUnit", ["Feet", "Metres"] as Array<String>));
    }
}

class UnitItem extends WatchUi.MenuItem {
    private var _setting as String;
    private var _names as Array<String>;

    function initialize(label as String, setting as String, names as Array<String>) {
        MenuItem.initialize(label, names[Units.chosen(setting)], setting, {});
        _setting = setting;
        _names = names;
    }

    function next() as Void {
        var now = (Units.chosen(_setting) + 1) % _names.size();
        Application.Storage.setValue(_setting, now);
        setSubLabel(_names[now]);
    }
}

class UnitsDelegate extends WatchUi.Menu2InputDelegate {
    function initialize() {
        Menu2InputDelegate.initialize();
    }

    function onSelect(item as MenuItem) as Void {
        (item as UnitItem).next();
    }
}
