import type { Firestore } from "firebase-admin/firestore";

export interface DriverRating {
  average: number;
  count: number;
}

export async function fetchDriverRatings(
  adminDb: Firestore,
  driverIds: string[]
): Promise<Record<string, DriverRating>> {
  const uniqueDriverIds = Array.from(new Set(driverIds));
  const ratings: Record<string, DriverRating> = {};

  for (let index = 0; index < uniqueDriverIds.length; index += 10) {
    const batch = uniqueDriverIds.slice(index, index + 10);
    await Promise.all(batch.map(async (driverId) => {
      const snapshot = await adminDb
        .collection("driverReviews")
        .doc(driverId)
        .collection("reviews")
        .get();
      const total = snapshot.docs.reduce((sum, review) => sum + (review.get("rating") || 0), 0);
      ratings[driverId] = {
        average: snapshot.empty ? 0 : total / snapshot.size,
        count: snapshot.size,
      };
    }));
  }

  return ratings;
}
