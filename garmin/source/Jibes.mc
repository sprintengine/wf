import Toybox.Lang;
import Toybox.Math;

//! The jibes in a ride, counted as it goes. It is the site's own rule
//! (sessions/shared/jibes.ts, after withoutBadFixes in track.ts there) one
//! second at a time, so the watch and the site come to the same number. The
//! two change together.
//!
//! A turn is judged by the straights either side of it, so one is counted ten
//! seconds or so after its middle. Which turns were jibes hangs on where the
//! wind is, which is worked out from the whole ride so far, so early in a ride
//! the count can still go down.
class JibeCounter {
    private const KNOTS = 1.94384449;
    private const HALF_TURN = 4;
    private const REACH = 10;
    private const TURN = 90;
    private const FOILING = 5.0;
    private const SPARSE = 8;
    private const ONE_WAY = 0.3;
    private const GAP = 30;
    private const NEVER = 50.0;
    private const CLOSE = 2;
    private const DETOUR = 10.0;
    //! Metres in a millionth of a degree of latitude.
    private const METRES = 0.111195;
    //! How many of the last seconds are kept: enough for any turn.
    private const RING = 256;

    //! The last fix, which the one after it can still show to be a bad one,
    //! and the good one before it: seconds, latitude, longitude.
    private var _new as Array<Number>?;
    private var _old as Array<Number>?;

    //! The stretch being ridden, second by second, in metres from its start.
    private var _from as Array<Number>?;
    private var _across as Float = 0.0;
    private var _second as Number = -1;
    private var _x as Array<Float>;
    private var _y as Array<Float>;
    private var _seen as Array<Boolean>;
    //! The seconds that see the turn being looked at, and the last that saw any.
    private var _first as Number = -1;
    private var _last as Number = -1;
    private var _turned as Number = -1000;

    //! Which way each turn faced half way round, and what tells the wind.
    private var _middleX as Array<Float> = [] as Array<Float>;
    private var _middleY as Array<Float> = [] as Array<Float>;
    private var _straightX as Float = 0.0;
    private var _straightY as Float = 0.0;
    private var _wholeX as Float = 0.0;
    private var _wholeY as Float = 0.0;
    private var _metres as Float = 0.0;

    function initialize() {
        _x = new [RING] as Array<Float>;
        _y = new [RING] as Array<Float>;
        _seen = new [RING] as Array<Boolean>;
    }

    //! A fix: its time in seconds, and its place in millionths of a degree.
    function add(time as Number, lat as Number, lon as Number) as Void {
        var fix = [time, lat, lon] as Array<Number>;
        var waiting = _new;
        if (waiting != null) {
            if (isGood(waiting, fix)) {
                keep(waiting);
            }
        }
        _new = fix;
    }

    //! The ride is over: what was waiting for the next seconds is settled.
    function finish() as Void {
        var waiting = _new;
        if (waiting != null) {
            if (isGood(waiting, null)) {
                keep(waiting);
            }
        }
        _new = null;
        endStretch();
    }

    function count() as Number {
        var far = length(_wholeX, _wholeY) > _metres * ONE_WAY;
        var x = far ? _wholeX : -_straightX;
        var y = far ? _wholeY : -_straightY;
        var jibes = 0;
        for (var i = 0; i < _middleX.size(); i++) {
            if (_middleX[i] * x + _middleY[i] * y > 0) {
                jibes++;
            }
        }
        return jibes;
    }

    private function isGood(fix as Array<Number>, next as Array<Number>?) as Boolean {
        var last = _old;
        if (last == null) {
            return true;
        }
        var seconds = fix[0] - last[0];
        if (seconds <= 0) {
            return false;
        }
        var metres = between(last, fix);
        if (seconds <= GAP && metres / seconds * KNOTS > NEVER) {
            return false;
        }
        return next == null || seconds > CLOSE || next[0] - fix[0] > CLOSE
            || metres + between(fix, next) - between(last, next) <= DETOUR;
    }

    private function between(a as Array<Number>, b as Array<Number>) as Float {
        var across = Math.cos(a[1] / 1000000.0 * Math.PI / 180);
        return length((b[2] - a[2]) * METRES * across, (b[1] - a[1]) * METRES);
    }

    private function length(x as Numeric, y as Numeric) as Float {
        return Math.sqrt(x * x + y * y).toFloat();
    }

    //! A good fix: the seconds up to it are filled in on a straight line.
    private function keep(fix as Array<Number>) as Void {
        var last = _old;
        _old = fix;
        if (last == null || fix[0] - last[0] > GAP) {
            endStretch();
            _from = fix;
            _across = (METRES * Math.cos(fix[1] / 1000000.0 * Math.PI / 180)).toFloat();
            push(0.0, 0.0, false);
            return;
        }
        var from = _from as Array<Number>;
        var seconds = fix[0] - last[0];
        var seen = seconds <= SPARSE;
        if (_second == 0) {
            _seen[0] = seen;
        }
        var x = (last[2] - from[2]) * _across;
        var y = (last[1] - from[1]) * METRES;
        var stepX = (fix[2] - last[2]) * _across / seconds;
        var stepY = (fix[1] - last[1]) * METRES / seconds;
        for (var i = 1; i <= seconds; i++) {
            push((x + stepX * i).toFloat(), (y + stepY * i).toFloat(), seen);
        }
    }

    private function push(x as Float, y as Float, seen as Boolean) as Void {
        _second++;
        var now = _second;
        _x[now % RING] = x;
        _y[now % RING] = y;
        _seen[now % RING] = seen;
        if (now > 0) {
            var moveX = across(now - 1, now);
            var moveY = up(now - 1, now);
            _metres += length(moveX, moveY);
            _wholeX += moveX;
            _wholeY += moveY;
        }
        var middle = now - REACH;
        if (middle >= REACH) {
            if (isTurn(middle)) {
                if (_first < 0) {
                    _first = middle;
                }
                _last = middle;
                _turned = middle;
            } else {
                endTurn();
            }
        }
        // No later turn reaches back to this one.
        settle(now - REACH * 2);
    }

    //! A step that no turn is near is a part of a straight.
    private function settle(second as Number) as Void {
        if (second < 1 || _turned >= second - REACH) {
            return;
        }
        var x = across(second - 1, second);
        var y = up(second - 1, second);
        if (length(x, y) * KNOTS >= FOILING) {
            _straightX += x;
            _straightY += y;
        }
    }

    private function endStretch() as Void {
        endTurn();
        for (var i = _second - REACH * 2 + 1; i <= _second; i++) {
            settle(i);
        }
        _second = -1;
        _turned = -1000;
    }

    private function across(from as Number, to as Number) as Float {
        return _x[to % RING] - _x[from % RING];
    }

    private function up(from as Number, to as Number) as Float {
        return _y[to % RING] - _y[from % RING];
    }

    //! The way from one second to another, in degrees from north.
    private function way(from as Number, to as Number) as Float {
        return (Math.atan2(across(from, to), up(from, to)) * 180 / Math.PI).toFloat();
    }

    private function before(second as Number) as Float {
        return way(second - REACH, second - HALF_TURN);
    }

    private function after(second as Number) as Float {
        return way(second + HALF_TURN, second + REACH);
    }

    //! From one way to another, -180 to 180, clockwise.
    private function round(from as Float, to as Float) as Float {
        var degrees = to - from;
        if (degrees >= 180) {
            degrees -= 360;
        } else if (degrees < -180) {
            degrees += 360;
        }
        return degrees;
    }

    private function isTurn(second as Number) as Boolean {
        return round(before(second), after(second)).abs() >= TURN;
    }

    //! The seconds that saw one turn are over: the middle one sees all of it.
    private function endTurn() as Void {
        if (_first < 0) {
            return;
        }
        var middle = (_first + _last) / 2;
        _first = -1;
        if (middle - REACH <= _second - RING) {
            return;
        }
        for (var i = middle - REACH; i < middle + REACH; i++) {
            if (!_seen[i % RING] || length(across(i, i + 1), up(i, i + 1)) * KNOTS < FOILING) {
                return;
            }
        }
        var facing = before(middle);
        var was = facing;
        var total = 0.0;
        for (var i = middle - HALF_TURN; i < middle + HALF_TURN; i++) {
            var next = way(i, i + 1);
            total += round(was, next);
            was = next;
        }
        total += round(was, after(middle));
        if (total.abs() < TURN) {
            return;
        }
        var half = (facing + total / 2) * Math.PI / 180;
        _middleX.add(Math.sin(half).toFloat());
        _middleY.add(Math.cos(half).toFloat());
    }
}
