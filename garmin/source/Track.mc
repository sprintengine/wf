import Toybox.Application;
import Toybox.Lang;

//! The rides kept on the watch until the site has them. Each is in parts, as
//! sessions/shared/watch.ts reads them, under "ride.<start>.<part>".
module Rides {
    //! A quarter of an hour, at a point a second. A part has to fit in one
    //! message to the phone, and it is what a flat battery can lose.
    const PART = 900;

    function key(ride as Number, part as Number) as String {
        return "ride." + ride + "." + part;
    }

    //! The rides that are over and not sent, the oldest first: the start of
    //! each and how many parts it is in.
    function waiting() as Array<Array<Number> > {
        var kept = Application.Storage.getValue("rides");
        return kept instanceof Array ? kept as Array<Array<Number> > : [] as Array<Array<Number> >;
    }

    function wait(ride as Number, parts as Number) as Void {
        var rides = waiting();
        rides.add([ride, parts] as Array<Number>);
        Application.Storage.setValue("rides", rides as Array<Application.Storage.ValueType>);
        Application.Storage.deleteValue("riding");
    }

    //! Forgets a ride: the site has it, or the rider threw it away.
    function drop(ride as Number, parts as Number) as Void {
        var left = [] as Array<Array<Number> >;
        var rides = waiting();
        for (var i = 0; i < rides.size(); i++) {
            if (rides[i][0] != ride) {
                left.add(rides[i]);
            }
        }
        Application.Storage.setValue("rides", left as Array<Application.Storage.ValueType>);
        for (var i = 0; i < parts; i++) {
            Application.Storage.deleteValue(key(ride, i));
        }
    }

    //! A ride that the battery or a crash cut short is sent as far as it got.
    function rescue() as Void {
        var riding = Application.Storage.getValue("riding");
        if (riding instanceof Array) {
            wait(riding[0] as Number, riding[1] as Number);
        }
    }
}

//! Writes one ride down as it goes.
class Track {
    private const CHARACTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    private const HALF = 2048;

    private var _characters as Array<Char>;
    private var _ride as Number;
    private var _parts as Number = 0;
    private var _points as Number = 0;
    //! Whether the watch has run out of room: the ride is then not sent.
    private var _full as Boolean = false;
    //! The stretch being written: where it starts, and the points after.
    private var _start as Array<Number>?;
    private var _rest as String = "";
    private var _stretches as Array<Array<Application.Storage.ValueType> > = [] as Array<Array<Application.Storage.ValueType> >;
    private var _time as Number = 0;
    private var _lat as Number = 0;
    private var _lon as Number = 0;

    function initialize(ride as Number) {
        _ride = ride;
        _characters = CHARACTERS.toCharArray();
    }

    //! A fix: its time in seconds, and its place in millionths of a degree.
    function add(time as Number, lat as Number, lon as Number) as Void {
        if (_full || time <= _time) {
            return;
        }
        var after = time - _time;
        var up = lat - _lat + HALF;
        var across = lon - _lon + HALF;
        if (_start != null && after < 64 && up >= 0 && up < HALF * 2 && across >= 0 && across < HALF * 2) {
            _rest += _characters[after].toString() + two(up) + two(across);
        } else {
            endStretch();
            _start = [time - _ride, lat, lon] as Array<Number>;
        }
        _time = time;
        _lat = lat;
        _lon = lon;
        _points++;
        if (_points >= Rides.PART) {
            keep();
        }
    }

    //! The ride is over. It says whether there is anything to send.
    function finish() as Boolean {
        keep();
        if (_full || _parts == 0) {
            discard();
            return false;
        }
        Rides.wait(_ride, _parts);
        return true;
    }

    function discard() as Void {
        Rides.drop(_ride, _parts);
        Application.Storage.deleteValue("riding");
    }

    private function two(value as Number) as String {
        return _characters[value / 64].toString() + _characters[value % 64].toString();
    }

    private function endStretch() as Void {
        var start = _start;
        if (start != null) {
            _stretches.add([start[0], start[1], start[2], _rest] as Array<Application.Storage.ValueType>);
        }
        _start = null;
        _rest = "";
    }

    private function keep() as Void {
        endStretch();
        if (_stretches.size() == 0) {
            return;
        }
        try {
            Application.Storage.setValue(Rides.key(_ride, _parts), _stretches as Array<Application.Storage.ValueType>);
            _parts++;
            Application.Storage.setValue("riding", [_ride, _parts] as Array<Application.Storage.ValueType>);
        } catch (error) {
            _full = true;
        }
        _stretches = [] as Array<Array<Application.Storage.ValueType> >;
        _points = 0;
    }
}
