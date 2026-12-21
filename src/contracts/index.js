/**
 * Shared types and Zod schemas for the IMAXX TV demo.
 * These are LOCAL demo contracts. They are not the future IMAXX backend API.
 */
import { z } from "zod";

/* ───────────── primitives ───────────── */

export const AGE_RATINGS = [0, 7, 13, 16, 18] ;
export const ageLabel = (age) => (age === 0 ? "U" : `${age}+`);
export const LANGUAGES = ["Hindi", "English", "Tamil", "Telugu", "Bengali", "Marathi"] ;
export const GENRES = [
  "Drama", "Thriller", "Sci-Fi", "Romance", "Action", "Comedy", "Horror", "Animation", "Music", "Documentary", "Crime", "Family",
] ;
export const QUALITIES = ["360p", "480p", "720p", "1080p"] ;

/* ───────────── admin ───────────── */
export const PERMISSIONS = [
  "content.read", "content.write", "content.publish", "media.write", "home.write", "moderation.write", "creators.write",
  "users.read", "users.write", "roles.write", "pricing.write", "finance.read", "rewards.write", "support.write", "live.write",
  "analytics.read", "settings.read",
] ;

/* ───────────── input schemas (forms + server validation) ───────────── */
const email = z.string().trim().toLowerCase().email("Enter a valid email address");
export const SignupInput = z.object({
  name: z.string().trim().min(2, "Enter your name"), email, password: z.string().min(8, "Use at least 8 characters"),
  referralCode: z.string().trim().optional(),
});
export const LoginInput = z.object({ email, password: z.string().min(1, "Enter your password") });
export const OtpInput = z.object({ challengeId: z.string(), code: z.string().trim().length(6, "Enter the 6-digit code") });
export const ProfileInput = z.object({
  name: z.string().trim().min(1, "Enter a name").max(24), kids: z.boolean().default(false), maxAge: z.number().int().min(0).max(18).default(18),
  color: z.string().default("#FFB33C"), language: z.string().default("English"), pin: z.string().regex(/^\d{4}$/, "PIN must be 4 digits").optional().or(z.literal("")),
  pinLocked: z.boolean().default(false), dailyLimitMin: z.number().int().min(0).max(720).nullable().optional(), blockedTitleIds: z.array(z.string()).optional(),
  interests: z.array(z.string()).optional(),
});
export const ReviewInput = z.object({ titleId: z.string(), rating: z.number().int().min(1).max(5), body: z.string().trim().min(3, "Write at least a few words").max(600) });
export const ReportInput = z.object({
  targetKind: z.enum(["title", "review"]), targetId: z.string(), reason: z.string().min(1, "Choose a reason"), details: z.string().max(500).default(""),
});
export const TicketInput = z.object({
  subject: z.string().trim().min(4, "Add a short subject"), category: z.enum(["login", "payments", "playback", "other"]), body: z.string().trim().min(5, "Describe the problem"),
});
export const CheckoutInput = z.object({
  kind: z.enum(["plan", "rent", "buy"]), targetId: z.string(), couponCode: z.string().trim().optional(), autopay: z.boolean().optional(), useCoins: z.number().int().min(0).optional(),
});
export const TitleInput = z.object({
  type: z.enum(["movie", "series"]), name: z.string().trim().min(2, "Name is required"), tagline: z.string().default(""), synopsis: z.string().trim().min(10, "Add a short synopsis"),
  year: z.number().int().min(1900).max(2100), runtimeMin: z.number().int().min(0).max(1000), ageRating: z.number().int().refine((n) => [0, 7, 13, 16, 18].includes(n), "Pick an age rating"),
  genres: z.array(z.string()).min(1, "Pick at least one genre"), language: z.string().min(1), audioLanguages: z.array(z.string()).default([]), subtitleLanguages: z.array(z.string()).default([]),
  director: z.string().default(""), kids: z.boolean().default(false), access: z.enum(["free", "subscription", "rent_buy"]), rentPrice: z.number().min(0).optional(), buyPrice: z.number().min(0).optional(),
  rentHours: z.number().int().min(1).max(720).default(48), downloadable: z.boolean().default(false), aspectRatios: z.array(z.string()).default(["16:9"]), audioTypes: z.array(z.string()).default(["Stereo"]),
  artHue: z.number().int().min(0).max(360).default(210), artStyle: z.enum(["rain", "city", "desert", "sea", "abstract", "kids", "noir"]).default("abstract"),
  mediaId: z.string().optional(), trailerMediaId: z.string().optional(), introStartSec: z.number().min(0).optional(), introEndSec: z.number().min(0).optional(),
  releaseDate: z.string().optional(), comingSoon: z.boolean().default(false), poster: z.string().optional(), backdrop: z.string().optional(),
  cast: z.array(z.object({ name: z.string(), role: z.string(), photo: z.string().optional() })).default([]),
});
export const LoginStaffInput = z.object({ email, password: z.string().min(1) });

