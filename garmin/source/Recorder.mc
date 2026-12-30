import Toybox.Activity;
import Toybox.ActivityRecording;
import Toybox.Attention;
import Toybox.Lang;
import Toybox.Position;
import Toybox.Time;
import Toybox.WatchUi;

//! A ride being recorded: into Garmin's own activity, which goes to Garmin
//! Connect like any other, and into a track for the site.
class Recorder {
    var riding as Boolean = false;
    var jibes as Number = 0;
    private var _session as ActivityRecording.Session?;
    private var _track as Track?;
    private var _counter as JibeCounter = new JibeCounter();
    //! The second of the last fix: two can come in one.
    private var _last as Number = 0;
    private var _quality as Position.Quality = Position.QUALITY_NOT_AVAILABLE;

    function initialize() {
    }

    //! The GPS is on from here, so that it is ready when the rider is.
    function listen() as Void {
        Position.enableLocationEvents(Position.LOCATION_CONTINUOUS, method(:onPosition));
    }

    function rest() as Void {
        if (_session == null) {
            Position.enableLocationEvents(Position.LOCATION_DISABLE, method(:onPosition));
        }
    }

    function ready() as Boolean {
        return _quality >= Position.QUALITY_USABLE;
    }

    //! Whether there is a ride, being ridden or paused.
    function open() as Boolean {
        return _session != null;
    }

    function start() as Void {
        var session = _session;
        if (session == null) {
            // Garmin has no wingfoiling: its windsurfing is the nearest.
            session = ActivityRecording.createSession({
                :name => "Wingfoil",
                :sport => Activity.SPORT_WINDSURFING,
                :subSport => Activity.SUB_SPORT_GENERIC
            });
            _session = session;
            _track = new Track(Time.now().value());
            _counter = new JibeCounter();
            jibes = 0;
        }
        riding = session.start();
        buzz(1);
    }

    function pause() as Void {
        var session = _session;
        if (session != null) {
            session.stop();
            riding = false;
            buzz(1);
        }
    }

    //! It says whether there is a ride to send to the site.
    function save() as Boolean {
        var session = _session;
        var track = _track;
        if (session == null || track == null) {
            return false;
        }
        if (riding) {
            session.stop();
        }
        session.save();
        _counter.finish();
        jibes = _counter.count();
        end();
        return track.finish();
    }

    function discard() as Void {
        var session = _session;
        var track = _track;
        if (session != null && track != null) {
            session.discard();
            track.discard();
            end();
        }
    }

    private function end() as Void {
        _session = null;
        _track = null;
        riding = false;
    }

    function onPosition(info as Position.Info) as Void {
        _quality = info.accuracy;
        var position = info.position;
        var track = _track;
        var now = Time.now().value();
        if (riding && track != null && position != null && ready() && now > _last) {
            _last = now;
            // Doubles: a float is only good to about half a metre here.
            var degrees = position.toDegrees();
            var lat = (degrees[0] * 1000000).toNumber();
            var lon = (degrees[1] * 1000000).toNumber();
            track.add(now, lat, lon);
            _counter.add(now, lat, lon);
            var count = _counter.count();
            if (count > jibes) {
                buzz(2);
            }
            jibes = count;
        }
        WatchUi.requestUpdate();
    }

    private function buzz(times as Number) as Void {
        if (Attention has :vibrate) {
            var pattern = [] as Array<Attention.VibeProfile>;
            for (var i = 0; i < times; i++) {
                pattern.add(new Attention.VibeProfile(100, 250));
                pattern.add(new Attention.VibeProfile(0, 150));
            }
            Attention.vibrate(pattern);
        }
    }

    //! "17.4", in knots.
    static function knots(metresPerSecond as Float?) as String {
        return ((metresPerSecond != null ? metresPerSecond : 0.0) * 1.94384449).format("%.1f");
    }

    static function km(metres as Float?) as String {
        return ((metres != null ? metres : 0.0) / 1000).format("%.1f");
    }

    //! "42:07", or "1:42:07".
    static function clock(milliseconds as Number?) as String {
        var seconds = (milliseconds != null ? milliseconds : 0) / 1000;
        var minutes = seconds / 60;
        var rest = ":" + (seconds % 60).format("%02d");
        return minutes < 60 ? minutes + rest
            : (minutes / 60) + ":" + (minutes % 60).format("%02d") + rest;
    }
}
