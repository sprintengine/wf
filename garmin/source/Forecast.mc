import Toybox.Application;
import Toybox.Communications;
import Toybox.Lang;
import Toybox.PersistedContent;
import Toybox.Time;
import Toybox.Time.Gregorian;

typedef Answer as Dictionary<Application.Storage.KeyType, Application.Storage.ValueType>;

//! Reading the forecast's answers, and putting them in words. The answers'
//! shape is WatchNearby and WatchSpot in mcp/api/watch.ts.
(:glance)
module Forecast {
    const API = "https://wingfoil.ie/api/watch";

    typedef Callback as Method(code as Number, data as Dictionary or String or PersistedContent.Iterator or Null) as Void;

    function get(path as String, params as Dictionary<Object, Object>, done as Callback) as Void {
        Communications.makeWebRequest(API + path, params, {
            :method => Communications.HTTP_REQUEST_METHOD_GET,
            :responseType => Communications.HTTP_RESPONSE_CONTENT_TYPE_JSON
        }, done);
    }

    function nearby(place as Array<String>, done as Callback) as Void {
        get("/nearby", { "lat" => place[0], "lon" => place[1] }, done);
    }

    //! The last answer kept under a name, or null.
    function kept(name as String) as Dictionary? {
        var value = Application.Storage.getValue(name);
        return value instanceof Dictionary ? value : null;
    }

    function number(row as Dictionary, key as String) as Number {
        var value = row[key];
        return value instanceof Number || value instanceof Float ? value.toNumber() : 0;
    }

    function rows(answer as Dictionary, key as String) as Array<Dictionary> {
        var value = answer[key];
        return value instanceof Array ? value as Array<Dictionary> : [] as Array<Dictionary>;
    }

    //! Rows whose time, plus how long they last, is still to come.
    function ahead(list as Array<Dictionary>, key as String, lasts as Number) as Array<Dictionary> {
        var now = Time.now().value();
        var left = [] as Array<Dictionary>;
        for (var i = 0; i < list.size(); i++) {
            if (number(list[i], key) + lasts > now) {
                left.add(list[i]);
            }
        }
        return left;
    }

    //! "14:00" for today, or "Sun 14:00".
    function when(seconds as Number) as String {
        var its = day(seconds);
        // By the date, since an old forecast can be from this day last week.
        var since = seconds - Time.today().value();
        return (since >= 0 && its.equals(day(Time.now().value())) ? "" : its + " ") + clock(seconds);
    }

    //! "Today", or "Sunday".
    function dayName(seconds as Number) as String {
        return seconds >= Time.today().value() && day(seconds).equals(day(Time.now().value())) ? "Today"
            : Gregorian.info(new Time.Moment(seconds), Time.FORMAT_LONG).day_of_week as String;
    }

    //! "Sun". A forecast covers three days, so no two of its days share a name.
    function day(seconds as Number) as String {
        return Gregorian.info(new Time.Moment(seconds), Time.FORMAT_MEDIUM).day_of_week as String;
    }

    function clock(seconds as Number) as String {
        var time = Gregorian.info(new Time.Moment(seconds), Time.FORMAT_SHORT);
        return time.hour.format("%02d") + ":" + time.min.format("%02d");
    }

    //! "17g28", in the rider's units.
    function wind(row as Dictionary) as String {
        var gust = row["gust"] != null ? "g" + Units.wind(number(row, "gust")) : "";
        return Units.wind(number(row, "wind")) + gust;
    }
}
