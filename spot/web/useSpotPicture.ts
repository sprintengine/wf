/**
 * A place's satellite picture (satellite.ts), once the list of pictures is
 * read: null until then, and for a place the list has no picture of (or none
 * published yet). The spot report lays the chart's loupe over it
 * (report/PhotoLoupe.tsx).
 */
import { useEffect, useState } from "react";
import {
  loadSpotPictures,
  spotPicture,
  spotPicturesRead,
  type SpotPicture,
} from "../../shared/web/satellite";

export function useSpotPicture(spot: {
  id: string;
  lat: number;
  lon: number;
}): SpotPicture | null {
  const [picture, setPicture] = useState<SpotPicture | null>(() => {
    const pictures = spotPicturesRead();
    return pictures && spotPicture(pictures, spot);
  });
  useEffect(() => {
    let current = true;
    void loadSpotPictures().then((pictures) => {
      if (current) setPicture(pictures && spotPicture(pictures, spot));
    });
    return () => {
      current = false;
    };
  }, [spot]);
  return picture;
}
