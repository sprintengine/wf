import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.PersistedContent;
import Toybox.WatchUi;

//! The rider's account on the site, as sessions/api/watches.ts answers.
module Site {
    const API = "https://api.wingfoil.ie/api/sessions/watches";

    typedef Callback as Method(code as Number, data as Dictionary or String or PersistedContent.Iterator or Null) as Void;

    //! What the site knows this watch by, once a rider has typed its code.
    function secret() as String? {
        var kept = Application.Storage.getValue("secret");
        return kept instanceof String ? kept : null;
    }

    function ask(path as String, body as Dictionary<Object, Object>?, secret as String?, done as Callback) as Void {
        var headers = {} as Dictionary<Object, Object>;
        if (body != null) {
            headers["Content-Type"] = Communications.REQUEST_CONTENT_TYPE_JSON;
        }
        if (secret != null) {
            headers["Watch-Secret"] = secret;
        }
        Communications.makeWebRequest(API + path, body, {
            :method => body != null ? Communications.HTTP_REQUEST_METHOD_POST : Communications.HTTP_REQUEST_METHOD_GET,
            :headers => headers,
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        }, done);
    }

    //! Why the site did not answer.
    function why(code as Number) as String {
        return code == Communications.BLE_CONNECTION_UNAVAILABLE ? "No phone"
            : code == 404 ? "Not open yet"
            : "Error " + code;
    }
}

//! Sends the rides that are waiting, one part at a time. The site says which
//! part it wants next, so a ride that was cut off goes on from there, and one
//! that the site has lost the start of starts again.
class Sender {
    //! What to tell the rider, or null with nothing to say.
    var says as String?;
    private var _busy as Boolean = false;
    //! How many more parts to try before giving up until the next time.
    private var _tries as Number = 0;

    function initialize() {
    }

    function start() as Void {
        var rides = Rides.waiting();
        if (_busy || rides.size() == 0) {
            return;
        }
        if (Site.secret() == null) {
            say("Link to send your ride");
            return;
        }
        _tries = rides[0][1] * 3;
        send(0);
    }

    private function say(words as String?) as Void {
        says = words;
        WatchUi.requestUpdate();
    }

    private function send(part as Number) as Void {
        var ride = Rides.waiting()[0];
        var stretches = Application.Storage.getValue(Rides.key(ride[0], part));
        if (stretches == null || part >= ride[1]) {
            // It cannot be made whole any more.
            Rides.drop(ride[0], ride[1]);
            say("Ride not sent");
            return;
        }
        _busy = true;
        _tries--;
        say("Sending your ride");
        Site.ask("/rides", {
            "ride" => ride[0],
            "part" => part,
            "of" => ride[1],
            "stretches" => stretches
        } as Dictionary<Object, Object>, Site.secret(), method(:onSent));
    }

    function onSent(code as Number, data as Dictionary or String or PersistedContent.Iterator or Null) as Void {
        _busy = false;
        if (code == 200 && data instanceof Dictionary) {
            var next = data["next"];
            if (next instanceof Number) {
                if (_tries > 0) {
                    send(next);
                } else {
                    say("Will try again later");
                }
                return;
            }
            var ride = Rides.waiting()[0];
            Rides.drop(ride[0], ride[1]);
            say(data["saved"] == true ? "On wingfoil.ie" : "Too short to keep");
            if (Rides.waiting().size() > 0) {
                start();
            }
            return;
        }
        if (code == 401) {
            // Its rider unlinked it on the site.
            Application.Storage.deleteValue("secret");
            say("Link to send your ride");
        } else if (code == 400) {
            // The site will never take it. Garmin Connect has it all the same.
            var ride = Rides.waiting()[0];
            Rides.drop(ride[0], ride[1]);
            say("Ride not sent");
        } else {
            say(Site.why(code) + ". Will send later");
        }
    }
}
