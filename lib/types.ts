// Lost & Found Detective — data models.
// All timestamps are ISO 8601 strings; coordinates are [lng, lat] (GeoJSON order).

export type ItemCategory =
  | "electronics" | "jewelry" | "documents" | "keys"
  | "bags" | "clothing" | "pets" | "other";

export type ItemStatus = "open" | "matched" | "claimed" | "closed";

export interface GeoPoint {
  /** Longitude, latitude. */
  coordinates: [number, number];
  /** Human-readable place, e.g. "Terminal 2, Gate B4". */
  label: string;
}

export interface ItemPhoto {
  /** Storage key / URL of the original upload. */
  url: string;
  /** Client-computed 64-bit aHash as 16-char hex (heuristic, not identity). */
  ahash: string;
  /** Normalized 3x8-bin RGB histogram (24 numbers summing to 1). */
  colorHist: number[];
}

interface BaseItem {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  category: ItemCategory;
  /** Dominant color words, e.g. ["black", "red"]. */
  colors: string[];
  brand?: string;
  lostOrFoundAt: string;
  location: GeoPoint;
  photos: ItemPhoto[];
  status: ItemStatus;
  createdAt: string;
}

/** Report filed by someone who lost an item. */
export interface LostItem extends BaseItem {
  kind: "lost";
  /** Contact channel for notifications. */
  contact: string;
}

/** Report filed by someone who found an item. */
export interface FoundItem extends BaseItem {
  kind: "found";
  /** Where the item is held now. */
  custody: string;
}

export type ThresholdTier = "auto_suggest" | "review" | "likely" | "no_match";

export interface MatchExplanation {
  textScore: number;
  categoryBonus: number;
  imageScore: number | null; // null when either side has no photos
  timeScore: number;
  locationScore: number;
  /** Human-readable reasons, e.g. "descriptions share: leather, brown, wallet". */
  reasons: string[];
}

export interface Match {
  id: string;
  lostId: string;
  foundId: string;
  /** Weighted 0..1 confidence. */
  confidence: number;
  tier: ThresholdTier;
  explanation: MatchExplanation;
  createdAt: string;
}

export type VerificationOutcome = "approved" | "rejected";

export interface Verification {
  id: string;
  matchId: string;
  /** Answers to owner-only questions, e.g. "engraving inside lid". */
  answers: Record<string, string>;
  outcome: VerificationOutcome | null;
  verifiedBy: string | null;
  createdAt: string;
}

export type ClaimStatus = "pending" | "verified" | "approved" | "handed_over" | "rejected";

export interface Claim {
  id: string;
  matchId: string;
  verificationId: string;
  claimantId: string;
  status: ClaimStatus;
  createdAt: string;
}

export type NotificationKind =
  | "match_found" | "verification_request"
  | "claim_update" | "handoff_reminder"
  | "report_received" | "quiz_passed" | "quiz_failed_lockout"
  | "approved" | "returned";

export interface Notification {
  id: string;
  userId: string;
  kind: NotificationKind;
  refId: string; // match / verification / claim id
  message: string;
  read: boolean;
  createdAt: string;
}
