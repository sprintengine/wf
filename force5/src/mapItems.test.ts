import { expect, it, vi } from "vitest";
import { mapItems, onMapItems, setMapItems, type MapItem } from "./mapItems";

const item = (id: string): MapItem => ({
  id,
  place: { spotId: "bray" },
  face: { letters: "A", background: "#fff", ink: "#000" },
  title: id,
  detail: "",
  onPress: () => {},
});

it("keeps each source's items apart, and tells of every change", () => {
  const told = vi.fn();
  const stop = onMapItems(told);
  // Nothing there and nothing to put: nothing to tell.
  setMapItems("events", []);
  expect(told).not.toHaveBeenCalled();
  setMapItems("events", [item("1"), item("2")]);
  setMapItems("sessions", [item("1")]);
  expect(mapItems().map((i) => `${i.source}:${i.id}`)).toEqual([
    "events:1",
    "events:2",
    "sessions:1",
  ]);
  setMapItems("events", [item("3")]);
  expect(mapItems().map((i) => i.id)).toEqual(["3", "1"]);
  setMapItems("events", []);
  setMapItems("sessions", []);
  expect(mapItems()).toEqual([]);
  expect(told).toHaveBeenCalledTimes(5);
  stop();
  setMapItems("events", [item("1")]);
  expect(told).toHaveBeenCalledTimes(5);
  setMapItems("events", []);
});
