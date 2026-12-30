import { describe, expect, it } from "vitest";
import { jibesIn } from "./jibes";
import type { TrackPoint } from "./track";

const RAD = Math.PI / 180;

/** A rider on the water, a fix a second. The wind blows from the north. */
function ride() {
  let lat = 53.36;
  let lon = -6.14;
  let time = 0;
  let heading = 90;
  const points: TrackPoint[] = [{ lat, lon, time }];
  const move = (metres: number, to = heading) => {
    heading = to;
    lat += (metres * Math.cos(heading * RAD)) / 111195;
    lon += (metres * Math.sin(heading * RAD)) / (111195 * Math.cos(lat * RAD));
    time += 1000;
    points.push({ lat, lon, time });
  };
  const me = {
    points,
    reach(to: number, seconds = 60) {
      for (let i = 0; i < seconds; i++) move(7, to);
      return me;
    },
    /** Round to the new course, clockwise where `degrees` is over 0. */
    turn(degrees: number, seconds = 6, metresPerSecond = 5) {
      const from = heading;
      for (let i = 1; i <= seconds; i++)
        move(metresPerSecond, from + (degrees * i) / seconds);
      return me;
    },
    wait(seconds: number) {
      for (let i = 0; i < seconds; i++) move(0.2, 180);
      return me;
    },
  };
  return me;
}

/** Out and back a little upwind each way, with a jibe at each end. */
function jibing(times: number) {
  const me = ride();
  // 80 is a little north of east; 280, a little north of west.
  for (let i = 0; i < times; i++)
    if (i % 2) me.reach(280).turn(-200);
    else me.reach(80).turn(200);
  return me.reach(times % 2 ? 280 : 80);
}

describe("jibes", () => {
  it("counts the turns that go round with the wind behind", () => {
    expect(jibesIn([jibing(6).points])).toBe(6);
    expect(jibesIn([jibing(1).points])).toBe(1);
  });

  it("does not count a tack", () => {
    // Four jibes, then two turns through the wind.
    const me = jibing(4).turn(-160).reach(280).turn(160).reach(80);
    expect(jibesIn([me.points])).toBe(4);
  });

  it("does not count one the rider fell from, or came off the foil in", () => {
    const fell = jibing(2).turn(100, 3).wait(20).turn(100, 3).reach(280);
    expect(jibesIn([fell.points])).toBe(2);
    const slow = jibing(2).turn(200, 8, 1.5).reach(280);
    expect(jibesIn([slow.points])).toBe(2);
  });

  it("counts one ridden slowly, on the foil all the way", () => {
    // 2.8 m/s is 5.4 knots.
    const gentle = jibing(2).turn(200, 8, 2.8).reach(280);
    expect(jibesIn([gentle.points])).toBe(3);
  });

  it("counts them on the way down the coast", () => {
    const me = ride().reach(130).turn(100).reach(230).turn(-100).reach(130);
    expect(jibesIn([me.points])).toBe(2);
  });

  it("does not count a change of course, or a straight line", () => {
    const me = ride().reach(80).turn(60).reach(140).turn(-60).reach(80);
    expect(jibesIn([me.points])).toBe(0);
    expect(jibesIn([])).toBe(0);
  });

  it("counts none where the watch looked too seldom to see one", () => {
    const seldom = jibing(6).points.filter((_, i) => i % 12 === 0);
    expect(jibesIn([seldom])).toBe(0);
  });

  it("still counts them from a watch that looks every few seconds, shaking a little", () => {
    const shaken = jibing(6)
      .points.filter((_, i) => i % 2 === 0)
      .map((p, i) => ({ ...p, lat: p.lat + ((i * 7) % 5) * 4e-6 }));
    expect(jibesIn([shaken])).toBe(6);
  });
});
