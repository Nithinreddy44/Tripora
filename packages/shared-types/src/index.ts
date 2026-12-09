export type RoleName =
  | "customer"
  | "support_agent"
  | "moderator"
  | "content_manager"
  | "admin"
  | "super_admin";

export type VerificationStatus =
  | "pending"
  | "pending_review"
  | "verified"
  | "rejected"
  | "archived";

export interface UserSummary {
  id: string;
  email: string;
  full_name: string;
  avatar_url?: string | null;
  bio?: string | null;
  home_country_code?: string | null;
  home_city?: string | null;
  profile_visibility?: "private" | "public";
  roles: RoleName[];
  is_verified: boolean;
  is_active: boolean;
  preferred_language: string;
  preferred_currency: string;
  unit_system: "metric" | "imperial";
  default_budget_tier?: string;
  default_pace?: string;
  preferred_transportation?: string | null;
  preferred_accommodation?: string | null;
  travel_style?: string | null;
  track_activity?: boolean;
  created_at: string;
}

export interface DestinationSummary {
  id: string;
  slug: string;
  name: string;
  country_name: string;
  country_code: string;
  continent?: string;
  region_name?: string | null;
  destination_type?: string;
  tagline?: string | null;
  summary: string;
  latitude: number;
  longitude: number;
  recommended_days_min: number;
  recommended_days_max: number;
  best_season: string;
  estimated_daily_budget_usd?: number | null;
  estimated_daily_budget_min?: number | null;
  estimated_daily_budget_max?: number | null;
  default_currency?: string;
  view_count?: number;
  travel_styles: string[];
  hero_image_url?: string | null;
  verification_status: VerificationStatus;
  is_published: boolean;
  is_featured: boolean;
  is_seed_data: boolean;
  source_name?: string | null;
  distance_km?: number | null;
}

export interface MediaGalleryItem {
  url: string;
  alt_text: string;
  attribution?: string | null;
  source_page_url?: string | null;
  licence_name?: string | null;
  licence_code?: string | null;
  is_hero?: boolean;
}

export interface ExperienceItem {
  id: string;
  title: string;
  category: string;
  location: string;
  description: string;
  image_url?: string | null;
  href: string;
  duration?: string | null;
}

export interface AttractionSummary {
  id: string;
  destination_id: string;
  slug: string;
  name: string;
  category: string;
  description: string;
  latitude: number;
  longitude: number;
  recommended_duration_minutes: number;
  estimated_entry_fee?: number | null;
  currency_code?: string | null;
  entry_fee_notes?: string | null;
  opening_hours_notes?: string | null;
  website_url?: string | null;
  accessibility_notes?: string | null;
  image_url?: string | null;
  image_attribution?: string | null;
  verification_status: VerificationStatus;
  is_published: boolean;
  is_seed_data: boolean;
  source_name?: string | null;
  distance_km?: number | null;
  destination_slug?: string | null;
  destination_name?: string | null;
  verified_rating?: number | null;
  review_count?: number;
}

export interface DataQualitySummary {
  score: number;
  grade: string;
  editorial_status: string;
  verification_status: string;
  missing_fields: string[];
  last_updated_at?: string | null;
  verified_at?: string | null;
}

export interface DestinationEvent {
  name: string;
  season_or_months: string;
  description: string;
  source_url?: string | null;
  verification_status: string;
}

export interface AttractionDetail extends AttractionSummary {
  country_name?: string | null;
  category_name?: string | null;
  licence_name?: string | null;
  source_page_url?: string | null;
  travel_tips: string[];
  updated_at?: string | null;
  gallery: MediaGalleryItem[];
  nearby_attractions: AttractionSummary[];
  related_attractions: AttractionSummary[];
  subcategory?: string | null;
  address_text?: string | null;
  history_significance?: string;
  best_season?: string | null;
  visitor_rules?: string;
  photography_rules?: string;
  facilities?: string[];
  safety_guidance?: string;
  quality_summary?: DataQualitySummary | null;
}

export interface TransitModeOption {
  mode: string;
  hub_name: string;
  hub_code?: string | null;
  summary: string;
  estimated_transfer?: string | null;
}

export interface TransitDetails {
  flights: TransitModeOption[];
  trains: TransitModeOption[];
  buses: TransitModeOption[];
  local_notes?: string | null;
}

export interface DestinationDetail extends DestinationSummary {
  why_visit: string[];
  local_experiences: string[];
  food_and_cuisine: string[];
  culture_and_traditions: string;
  transportation_info: string;
  transit_details?: TransitDetails;
  travel_tips: string[];
  budget_assumptions?: string | null;
  local_language?: string | null;
  local_currency?: string | null;
  timezone?: string | null;
  updated_at?: string | null;
  gallery?: MediaGalleryItem[];
  attractions: AttractionSummary[];
  nearby_destinations: DestinationSummary[];
  faqs: Array<{ question: string; answer: string }>;
  local_name?: string | null;
  aliases?: string[];
  historical_background?: string;
  geography_notes?: string;
  languages_spoken?: string[];
  customs_notes?: string;
  safety_advisory?: string;
  official_website_url?: string | null;
  population_estimate?: number | null;
  events_and_festivals?: DestinationEvent[];
  quality_summary?: DataQualitySummary | null;
}

export interface ItineraryStop {
  id: string;
  attraction_id?: string | null;
  title: string;
  custom_activity_name?: string | null;
  stop_type?: "attraction" | "custom" | "rest";
  time_of_day: "morning" | "afternoon" | "evening";
  start_time?: string | null;
  end_time?: string | null;
  duration_minutes: number;
  travel_minutes_from_prev?: number | null;
  travel_distance_km?: number | null;
  transport_mode?: string | null;
  route_status?: string;
  estimated_cost_usd?: number | null;
  notes?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  order_index: number;
}

export interface ItineraryDay {
  id: string;
  day_number: number;
  date?: string | null;
  title: string;
  summary?: string | null;
  estimated_cost_usd?: number | null;
  stops: ItineraryStop[];
}

export interface BudgetBreakdown {
  currency_code: string;
  budget_tier: string;
  group_profile: string;
  estimated_total_usd: number;
  confirmed_total_usd: number;
  unknown_fee_attractions_count: number;
  custom_budget_usd?: number | null;
  categories: Array<{
    category: string;
    amount_usd: number;
    expense_type: "confirmed" | "estimated" | "unknown";
  }>;
  disclaimer: string;
}

export interface TripExpense {
  id: string;
  trip_id: string;
  itinerary_day_id?: string | null;
  category: string;
  title: string;
  amount_usd: number;
  original_currency: string;
  original_amount: number;
  expense_type: "confirmed" | "user_entered" | "estimated" | "unknown";
  notes?: string | null;
  created_at: string;
}

export interface TripDetail {
  id: string;
  title: string;
  destination_id: string;
  destination_name: string;
  destination_slug: string;
  country_name?: string;
  timezone?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  duration_days: number;
  travelers_count: number;
  adults_count?: number;
  children_count?: number;
  infants_count?: number;
  budget_tier: "budget" | "moderate" | "standard" | "premium" | "luxury";
  currency_code?: string;
  custom_budget_usd?: number | null;
  estimated_total_usd?: number | null;
  budget_breakdown?: BudgetBreakdown | null;
  pace: "relaxed" | "balanced" | "packed";
  interests: string[];
  transport_modes?: string[];
  warnings?: string[];
  status: "planning" | "draft" | "planned" | "upcoming" | "ongoing" | "active" | "completed" | "archived";
  share_token?: string | null;
  is_public: boolean;
  notes?: string | null;
  days: ItineraryDay[];
  created_at: string;
  updated_at: string;
}

export interface ApiProviderStatus {
  id: string;
  provider_key: string;
  display_name: string;
  category: string;
  is_enabled: boolean;
  is_configured: boolean;
  status: "healthy" | "degraded" | "unconfigured" | "error";
  last_success_at?: string | null;
  request_count_24h: number;
  error_rate_24h: number;
  avg_latency_ms?: number | null;
  estimated_cost_usd_24h: number;
  notes?: string | null;
}

export interface SearchSuggestionItem {
  type: "destination" | "attraction" | "country" | "region" | "external";
  slug: string | null;
  attraction_slug?: string | null;
  label: string;
  subtitle?: string | null;
  destination_type?: string;
  country_name?: string | null;
  image_url?: string | null;
  latitude: number;
  longitude: number;
}

export interface RecentSearchItem {
  id: string;
  query: string;
  destination_slug?: string | null;
  created_at: string;
}

export interface CountrySummary {
  id: string;
  iso_code: string;
  iso2?: string | null;
  name: string;
  official_name?: string | null;
  capital?: string | null;
  continent: string;
  default_currency: string;
  default_language: string;
  destination_count: number;
}

export interface AISourceCitation {
  type: "destination" | "attraction" | "knowledge_doc" | "external";
  id: string;
  name: string;
  source_name: string;
  source_url?: string | null;
  licence_name?: string | null;
  verification_status: string;
  last_verified_at?: string | null;
  is_seed_data?: boolean;
}

export interface AIDestinationRef {
  id: string;
  slug: string;
  name: string;
  country_name: string;
  region_name?: string | null;
  summary: string;
  best_season: string;
  recommended_days_min: number;
  recommended_days_max: number;
  estimated_daily_budget_usd?: number | null;
  hero_image_url?: string | null;
  reason: string;
}

export interface AIAttractionRef {
  id: string;
  slug: string;
  destination_slug?: string | null;
  destination_name?: string | null;
  name: string;
  category: string;
  description: string;
  image_url?: string | null;
  recommended_duration_minutes: number;
  opening_hours_notes?: string | null;
  entry_fee_notes?: string | null;
  estimated_entry_fee?: number | null;
  reason: string;
}

export interface AIBudgetEstimateSummary {
  destination_name: string;
  currency_code: string;
  confirmed_entry_fees_usd: number;
  provider_baseline_daily_usd?: number | null;
  estimated_total_usd?: number | null;
  days: number;
  travelers: number;
  budget_tier: string;
  disclaimer: string;
}

export interface PlannerActionProposal {
  action_type:
    | "generate_itinerary"
    | "add_stop"
    | "remove_stop"
    | "relax_day"
    | "adjust_budget"
    | "add_rest_break";
  requires_confirmation: boolean;
  summary: string;
  destination_id?: string | null;
  destination_slug?: string | null;
  trip_id?: string | null;
  day_number?: number | null;
  attraction_id?: string | null;
  attraction_slug?: string | null;
  stop_id?: string | null;
  duration_days?: number | null;
  pace?: string | null;
  budget_tier?: string | null;
  interests?: string[];
  status: "proposed" | "confirmed" | "failed";
}

export interface AIServiceRef {
  id: string;
  provider_key: string;
  provider_name: string;
  service_category: string;
  name: string;
  destination_slug?: string | null;
  price?: number | null;
  currency?: string | null;
  pricing_is_estimate: boolean;
  availability_status: string;
  booking_url?: string | null;
}

export interface AIChatResponse {
  conversation_id: string;
  message_id?: string;
  destination_slug?: string | null;
  response_type: string;
  answer: string;
  llm_configured: boolean;
  provider: string;
  model: string;
  confidence: string;
  freshness_note?: string | null;
  destinations: AIDestinationRef[];
  attractions: AIAttractionRef[];
  service_recommendations?: AIServiceRef[];
  budget_estimate?: AIBudgetEstimateSummary | null;
  sources: AISourceCitation[];
  follow_up_questions: string[];
  proposed_action?: PlannerActionProposal | null;
}

export interface AIConversationSummary {
  id: string;
  title: string;
  created_at: string;
  updated_at?: string;
}

export interface AIHealthStatus {
  ai_enabled: boolean;
  provider: string;
  model: string;
  llm_configured: boolean;
  knowledge_chunks_indexed: number;
}

export interface SavedCollectionSummary {
  id: string;
  name: string;
  description?: string | null;
  is_public: boolean;
  item_ids: string[];
  items_count: number;
  created_at?: string;
}

export interface CommunityPostItem {
  id: string;
  post_type: "experience" | "tip" | "discussion";
  title: string;
  body: string;
  tips: string[];
  tags: string[];
  photos: string[];
  visibility: "private" | "public";
  moderation_status: string;
  likes_count: number;
  saves_count: number;
  viewer_liked: boolean;
  viewer_saved: boolean;
  is_owner: boolean;
  is_verified_tripora: boolean;
  contribution_label: string;
  trip_id?: string | null;
  destination?: { id: string; slug: string; name: string } | null;
  author: {
    id?: string | null;
    display_name: string;
    avatar_url?: string | null;
    public_profile_enabled: boolean;
  };
  created_at: string;
  updated_at?: string;
}

export interface NotificationItem {
  id: string;
  kind: string;
  title: string;
  body: string;
  link_url?: string | null;
  is_read: boolean;
  created_at: string;
}

export interface NormalizedTravelService {
  id: string;
  provider_key: string;
  provider_name: string;
  provider_listing_id: string;
  service_category: string;
  subcategory?: string | null;
  name: string;
  description: string;
  destination_slug?: string | null;
  destination_name?: string | null;
  location_label?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  distance_km?: number | null;
  price?: number | string | null;
  currency?: string | null;
  taxes_and_fees?: number | string | null;
  total_price?: number | string | null;
  converted_price?: number | string | null;
  converted_currency?: string | null;
  exchange_rate_source?: string | null;
  exchange_rate_timestamp?: string | null;
  pricing_is_estimate: boolean;
  availability_status: string;
  rating?: number | null;
  rating_source?: string | null;
  images: string[];
  amenities: string[];
  cancellation_policy?: string | null;
  is_refundable?: boolean;
  supports_direct_checkout?: boolean;
  fulfilment_mode?: string;
  duration_minutes?: number | null;
  departure_info?: string | null;
  arrival_info?: string | null;
  timezone_note?: string | null;
  stops?: number | null;
  baggage_info?: string | null;
  booking_url?: string | null;
  data_source: string;
  data_freshness: string;
  last_updated: string;
}

export interface ProviderNotice {
  provider_key: string;
  provider_name: string;
  status: string;
  message: string;
}

export interface ServiceSearchResponse {
  service_category: string;
  total: number;
  limit: number;
  offset: number;
  has_live_inventory: boolean;
  partial_failure: boolean;
  pricing_disclaimer: string;
  provider_notices: ProviderNotice[];
  items: NormalizedTravelService[];
}

export interface BookingRecordItem {
  id: string;
  trip_id?: string | null;
  service_category: string;
  provider_key: string;
  provider_name: string;
  provider_listing_id?: string | null;
  title: string;
  destination_slug?: string | null;
  destination_name?: string | null;
  status: string;
  fulfilment_mode?: string;
  travelers_count?: number;
  booking_reference?: string | null;
  cancellation_policy_summary?: string | null;
  is_refundable?: boolean;
  provider_support_contact?: string | null;
  confirmation_reference_masked?: string | null;
  check_in_date?: string | null;
  check_out_date?: string | null;
  amount?: number | null;
  currency_code: string;
  estimated_amount_usd?: number | null;
  pricing_is_estimate: boolean;
  redirect_url?: string | null;
  notes?: string | null;
  created_at: string;
  updated_at: string;
}

export interface PaymentGatewayStatus {
  provider_key: string;
  display_name: string;
  supported_countries: string[];
  supported_currencies: string[];
  payment_capabilities: string[];
  refund_capabilities: string[];
  supports_webhooks: boolean;
  supports_partial_refund: boolean;
  supports_manual_capture: boolean;
  credentials_required: string[];
  configured: boolean;
  webhook_secret_configured: boolean;
  environment: string;
  sandbox_tested: boolean;
  live_tested: boolean;
  approval_requirements: string;
  refund_timeline_note: string;
}

export interface FinancialBreakdown {
  base_amount: number;
  taxes_amount: number;
  provider_fee_amount: number;
  platform_fee_amount: number;
  discount_amount: number;
  total_amount: number;
  refunded_amount: number;
  currency_code: string;
  original_provider_amount?: number | null;
  original_provider_currency?: string | null;
  fx_rate_used?: number | null;
  fx_rate_source?: string | null;
  fx_rate_timestamp?: string | null;
  pricing_is_estimate: boolean;
}

export interface OrderSummary {
  id: string;
  order_number: string;
  booking_record_id: string;
  trip_id?: string | null;
  status: string;
  payment_status: string;
  booking_status: string;
  fulfilment_model: string;
  merchant_of_record: string;
  provider_key: string;
  provider_name: string;
  service_category: string;
  destination_slug?: string | null;
  destination_name?: string | null;
  travel_start_date?: string | null;
  travel_end_date?: string | null;
  travelers_count: number;
  breakdown: FinancialBreakdown;
  cancellation_policy?: string | null;
  is_refundable: boolean;
  terms_accepted: boolean;
  offer_expires_at?: string | null;
  provider_booking_reference?: string | null;
  failure_reason?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface PaymentRecordOut {
  id: string;
  order_id: string;
  payment_gateway: string;
  status: string;
  amount: number;
  currency_code: string;
  authorized_amount?: number | null;
  captured_amount?: number | null;
  gateway_order_id?: string | null;
  gateway_session_id?: string | null;
  gateway_payment_id?: string | null;
  checkout_url?: string | null;
  payment_method_type?: string | null;
  verified_at?: string | null;
  failure_code?: string | null;
  failure_message?: string | null;
  created_at?: string | null;
}

export interface RefundRecordOut {
  id: string;
  order_id: string;
  payment_id: string;
  cancellation_request_id?: string | null;
  payment_gateway: string;
  gateway_refund_id?: string | null;
  refund_type: string;
  amount: number;
  currency_code: string;
  status: string;
  reason?: string | null;
  processed_at?: string | null;
  failure_message?: string | null;
  created_at?: string | null;
}

export interface InvoiceSummaryOut {
  id: string;
  invoice_number: string;
  document_type: string;
  total_amount: number;
  currency_code: string;
}

export interface UnifiedBookingItem extends BookingRecordItem {
  order?: OrderSummary | null;
  payments: PaymentRecordOut[];
  refunds: RefundRecordOut[];
  invoice?: InvoiceSummaryOut | null;
  cancellation_eligibility?: {
    eligibility_status: string;
    eligible_refund_amount: number;
    policy_note: string;
  } | null;
}

export interface CheckoutContextResponse {
  eligible_for_checkout: boolean;
  ineligible_reason?: string | null;
  booking: BookingRecordItem;
  order?: OrderSummary | null;
  payments: PaymentRecordOut[];
  gateways: PaymentGatewayStatus[];
}
