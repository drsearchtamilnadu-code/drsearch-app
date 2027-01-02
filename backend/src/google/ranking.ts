import { config } from "../config.js";

/**
 * Google's Business Profile APIs have no ranking figure. This asks Google's official Places API (Text Search) for a
 * keyword near the business and finds the business in the answer. It asks only for place IDs, which Google does not
 * charge for. The result is close to what people see on Maps, but not identical: Maps also looks at who is searching.
 */
export interface RankApi {
  enabled(): boolean;
  /** 1 = first. Null when the business is not in the first 60 results. */
  position(keyword: string, place: { placeId: string; latitude: number | null; longitude: number | null }): Promise<number | null>;
}

const RADIUS_METRES = 5000;

export const placesRankApi: RankApi = {
  enabled: () => !!config.mapsApiKey,
  async position(keyword, place) {
    let seen = 0, pageToken: string | undefined;
    for (let page = 0; page < 3; page++) {
      const res = await fetch("https://places.googleapis.com/v1/places:searchText", {
        method: "POST",
        headers: { "Content-Type": "application/json", "X-Goog-Api-Key": config.mapsApiKey, "X-Goog-FieldMask": "places.id,nextPageToken" },
        body: JSON.stringify({
          textQuery: keyword, languageCode: "en", regionCode: "IN", pageSize: 20, ...(pageToken ? { pageToken } : {}),
          ...(place.latitude != null && place.longitude != null
            ? { locationBias: { circle: { center: { latitude: place.latitude, longitude: place.longitude }, radius: RADIUS_METRES } } } : {}),
        }),
        signal: AbortSignal.timeout(10_000),
      });
      if (!res.ok) throw new Error(`Places API ${res.status}: ${(await res.text()).slice(0, 300)}`);
      const j: any = await res.json();
      const ids: string[] = (j.places ?? []).map((p: any) => p.id);
      const at = ids.indexOf(place.placeId);
      if (at >= 0) return seen + at + 1;
      seen += ids.length;
      pageToken = j.nextPageToken;
      if (!pageToken) break;
    }
    return null;
  },
};
