import { z } from "zod";

export const loginSchema = z.object({
  email: z.string().email("Enter a valid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
  totp_code: z.string().optional(),
});

export const registerSchema = z.object({
  full_name: z.string().min(2, "Name must be at least 2 characters").max(100),
  email: z.string().email("Enter a valid email address"),
  password: z
    .string()
    .min(10, "Password must be at least 10 characters")
    .regex(/[A-Z]/, "Include at least one uppercase letter")
    .regex(/[0-9]/, "Include at least one number"),
});

export const generateItinerarySchema = z.object({
  destination_id: z.string().uuid("Select a valid destination"),
  title: z.string().min(2).max(120).optional(),
  duration_days: z.number().int().min(1).max(21),
  start_date: z.string().optional(),
  travelers_count: z.number().int().min(1).max(30).default(2),
  budget_tier: z.enum(["budget", "moderate", "luxury"]),
  pace: z.enum(["relaxed", "balanced", "packed"]),
  interests: z.array(z.string()).min(1, "Select at least one interest"),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type GenerateItineraryInput = z.infer<typeof generateItinerarySchema>;
