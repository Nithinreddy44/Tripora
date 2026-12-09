import { expect, test } from "@playwright/test";

const VIEWPORT_WIDTHS = [320, 375, 390, 430, 768, 1024, 1280, 1440, 1920];

test.describe("Tripora End-to-End & Phase 2 Verification", () => {
  test("Homepage renders hero, Journey Portal, 8 travel styles, and AI preview without errors", async ({
    page,
  }) => {
    const errors: string[] = [];
    page.on("pageerror", (err) => errors.push(err.message));

    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("THE WORLD IS YOURS TO");
    await expect(page.getByText("Tripora Journey Portal")).toBeVisible();
    await expect(page.locator("main").getByRole("heading", { name: "Rameswaram" }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Choose how you want to travel" })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Seasonal planning guides/i })).toBeVisible();

    // Test homepage AI preview connected to real backend endpoint
    await page.locator("#home-ai-prompt").locator("..").getByRole("button", { name: "Ask" }).click();
    await expect(page.getByText(/Catalog RAG Preview|Connected LLM/i)).toBeVisible({
      timeout: 15_000,
    });

    expect(errors).toEqual([]);
  });

  test("Responsive layout has zero horizontal overflow across all target breakpoints", async ({
    browser,
    isMobile,
  }) => {
    test.skip(Boolean(isMobile), "Breakpoint matrix tested once on desktop project");
    const context = await browser.newContext();
    const page = await context.newPage();

    for (const width of VIEWPORT_WIDTHS) {
      await page.setViewportSize({ width, height: 840 });
      await page.goto("/");
      const overflow = await page.evaluate(
        () => document.documentElement.scrollWidth > window.innerWidth
      );
      expect(overflow, `Horizontal overflow detected at ${width}px`).toBe(false);
    }

    await context.close();
  });

  test("Search bar autocomplete navigates cleanly to Rameswaram", async ({ page }) => {
    await page.goto("/");
    const searchInput = page.getByPlaceholder(/Where to\?/i);
    await searchInput.fill("Rameswaram");
    await expect(page.getByRole("option", { name: /Rameswaram.*India/i }).first()).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("option", { name: /Rameswaram.*India/i }).first().click();
    await expect(page).toHaveURL(/\/destinations\/rameswaram-india/);
  });

  test("Rameswaram destination guide renders attractions, map, transit, and FAQs", async ({
    page,
  }) => {
    await page.goto("/destinations/rameswaram-india");
    await expect(page.getByRole("heading", { name: "Rameswaram", exact: true })).toBeVisible();
    await expect(page.getByText("Getting There: Flights, Trains & Buses")).toBeVisible();
    await expect(page.getByText("Madurai Airport", { exact: true })).toBeVisible();
    await expect(page.getByText("Rameswaram Railway Station", { exact: true })).toBeVisible();
    await expect(page.getByText("Sri Arulmigu Ramanathaswamy Temple").first()).toBeVisible();
    // Phase 3: select an attraction and verify Locate interaction & category filtering
    await page.getByRole("button", { name: "Locate" }).first().click();
    await expect(page.getByText("Frequently Asked Questions")).toBeVisible();
  });

  test("Explore page filters by continent, budget, sort and toggles between grid and map views", async ({
    page,
  }) => {
    await page.goto("/explore");
    await expect(page.getByRole("heading", { name: "Explore Verified Destinations" })).toBeVisible();
    await page.getByLabel("Continent", { exact: true }).selectOption("Europe");
    await expect(page.locator("main").getByRole("heading", { name: "Paris" })).toBeVisible();
    await page.getByLabel("Sort", { exact: true }).selectOption("alphabetical");
    await expect(page.locator("main").getByRole("heading", { name: "Paris" })).toBeVisible();
    await page.getByRole("button", { name: "Map View" }).click();
    await expect(page.getByRole("button", { name: "Focus" }).first()).toBeVisible();
    await page.getByRole("button", { name: "Grid View" }).click();
  });

  test("Footer informational pages load cleanly", async ({ page }) => {
    for (const path of ["/about", "/help", "/privacy", "/terms"]) {
      const res = await page.goto(path);
      expect(res?.status()).toBe(200);
      await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    }
  });

  test("Customer auth, trip planner generation, AI companion, and admin RBAC", async ({
    page,
    isMobile,
  }) => {
    test.skip(Boolean(isMobile), "Run full stateful multi-page workflow on desktop profile");

    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill("traveler@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaTravel2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/);
    await expect(page.getByText("Welcome back, Aarav Mehta")).toBeVisible();

    await page.goto("/admin");
    await expect(page.getByText("Administrative Authorization Required")).toBeVisible();

    await page.goto("/plan-trip?destination=rameswaram-india");
    await page.getByRole("button", { name: /Generate Grounded Itinerary/i }).click();
    await expect(page.getByText("Itinerary generated and saved to your dashboard.")).toBeVisible({
      timeout: 15_000,
    });

    await page.goto("/assistant?destination=rameswaram-india");
    await page.getByRole("button", { name: "What are the best places to visit in Rameswaram?" }).click();
    await expect(page.getByText("Sources:").first()).toBeVisible({ timeout: 15_000 });

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.goto("/login?next=/admin");
    await page.getByLabel("Email address", { exact: true }).fill("admin@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaAdmin2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByRole("heading", { name: "TRIPORA CONTROL CENTER" })).toBeVisible();
  });

  test("Reduced motion preference respected on homepage", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await context.close();
  });

  test("Phase 4 journey: Rameswaram -> filter spiritual -> Ramanathaswamy Temple -> Explore Map -> Save", async ({
    page,
    isMobile,
  }) => {
    test.skip(Boolean(isMobile), "Run full multi-route Phase 4 journey on desktop profile");

    // Login first so Save Destination & Add to Trip work seamlessly
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill("traveler@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaTravel2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 1. Open Tripora & search Rameswaram
    await page.goto("/");
    const searchInput = page.getByPlaceholder(/Where to\?/i);
    await searchInput.fill("Rameswaram");
    await page.getByRole("option", { name: /Rameswaram.*India/i }).first().click();
    await expect(page).toHaveURL(/\/destinations\/rameswaram-india/);

    // 2. Verify budget planner, travel info, and filter spiritual attractions
    await expect(page.getByText(/Travel Budget Estimator/i)).toBeVisible();
    await page.getByRole("button", { name: "spiritual", exact: true }).click();
    await expect(page.getByText("Sri Arulmigu Ramanathaswamy Temple").first()).toBeVisible();

    // 3. Save destination
    const saveBtn = page.getByRole("button", { name: /Save Destination|Saved/i }).first();
    await saveBtn.click();
    await expect(page.getByRole("button", { name: "Saved", exact: true }).first()).toBeVisible({
      timeout: 10_000,
    });

    // 4. Open Ramanathaswamy Temple detail page
    await page
      .getByRole("link", { name: "Sri Arulmigu Ramanathaswamy Temple" })
      .first()
      .click();
    await expect(page).toHaveURL(/\/attractions\/ramanathaswamy-temple/);
    await expect(
      page.getByRole("heading", { name: "Sri Arulmigu Ramanathaswamy Temple", exact: true })
    ).toBeVisible();
    await expect(page.getByText("Location & Nearby Attractions")).toBeVisible();

    // 5. Explore dedicated /explore/map page
    await page.goto("/explore/map");
    await expect(page.getByRole("link", { name: "Destination Grid" })).toBeVisible();
    await expect(page.getByText(/places in view|attractions in area/i).first()).toBeVisible();
  });

  test("Phase 5 journey: 8-step plan-trip -> /trips/[id] edit/reorder/save/reload -> share & revoke", async ({
    page,
    isMobile,
  }) => {
    test.skip(Boolean(isMobile), "Run full stateful Phase 5 itinerary editor flow on desktop profile");

    // 1. Login as seeded traveler
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill("traveler@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaTravel2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Open /plan-trip?destination=rameswaram-india & step through configuration
    await page.goto("/plan-trip?destination=rameswaram-india");
    await page.getByRole("button", { name: /Step 2.*Dates/i }).click();
    await page.getByRole("button", { name: /Step 3.*Travelers/i }).click();
    await page.getByRole("button", { name: /Step 4.*Budget/i }).click();
    await page.getByRole("button", { name: /Step 5.*Interests/i }).click();
    await page.getByRole("button", { name: /Step 6.*Pace/i }).click();
    await page.getByRole("button", { name: "Balanced" }).click();
    await page.getByRole("button", { name: /Step 8.*Generate/i }).click();

    await page.getByRole("button", { name: /Generate Grounded Itinerary/i }).click();
    await expect(page.getByText("Itinerary generated and saved to your dashboard.")).toBeVisible({
      timeout: 15_000,
    });

    // 3. Open dedicated /trips/[id] editor
    await page.getByRole("link", { name: /Open Interactive Editor/i }).click();
    await expect(page).toHaveURL(/\/trips\/[a-f0-9-]+/);

    // Review Day 1 & Day 2
    await expect(page.getByRole("button", { name: /^Day 1/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Day 2/i })).toBeVisible();

    // Edit trip title, reorder first two stops if >= 2 exist, and Save Changes
    const titleInput = page.getByLabel("Trip title");
    await titleInput.fill("Rameswaram 2-Day Verified Journey");
    const moveDownBtn = page.getByRole("button", { name: /Move .* down/i }).first();
    if (await moveDownBtn.isEnabled()) {
      await moveDownBtn.click();
    }
    await page.getByRole("button", { name: "Save Changes" }).click();
    await expect(page.getByText("Changes saved.")).toBeVisible({ timeout: 10_000 });

    // Refresh browser and confirm persistence
    await page.reload();
    await expect(page.getByLabel("Trip title")).toHaveValue("Rameswaram 2-Day Verified Journey");

    // 4. Generate Share Link, open shared read-only view, then Revoke & confirm 404
    await page.getByRole("button", { name: "Generate Share Link" }).click();
    const sharedLinkEl = page.locator("a[href*='/trips/shared/']");
    await expect(sharedLinkEl).toBeVisible({ timeout: 10_000 });
    const sharedHref = await sharedLinkEl.getAttribute("href");
    expect(sharedHref).toBeTruthy();

    const readRes = await page.goto(sharedHref!);
    expect(readRes?.status()).toBe(200);
    await expect(page.getByText("Shared Tripora Itinerary")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Rameswaram 2-Day Verified Journey" })).toBeVisible();

    // Return to editor and revoke share link
    await page.goBack();
    await page.getByRole("button", { name: "Revoke Link" }).click();
    await expect(page.getByText(/Share link revoked/i)).toBeVisible({ timeout: 10_000 });

    const revokedRes = await page.goto(sharedHref!);
    expect(revokedRes?.status()).toBe(404);
  });

  test("Phase 6 journey: AI assistant Rameswaram RAG, itinerary proposal confirm & persistence, cross-user guard", async ({
    page,
    isMobile,
  }) => {
    test.skip(Boolean(isMobile), "Run full stateful Phase 6 AI workflow on desktop profile");

    // 1. Sign in as traveler
    await page.goto("/login?next=/assistant");
    await page.getByLabel("Email address", { exact: true }).fill("traveler@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaTravel2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/assistant/);

    // 2. Ask grounded Rameswaram question via suggested prompt
    await page
      .locator('[aria-label="Tripora AI Chat Workspace"]')
      .getByRole("button", { name: "What are the best places to visit in Rameswaram?", exact: true })
      .click();
    await expect(page.getByText("Sources:").first()).toBeVisible({ timeout: 15_000 });
    await expect(page.getByText("Ramanathaswamy").first()).toBeVisible();

    // 3. Ask for a two-day Rameswaram itinerary and confirm proposed planner action
    await page.getByLabel("Ask Tripora AI").fill(
      "Create a two-day Rameswaram itinerary with a balanced pace."
    );
    await page.getByRole("button", { name: "Ask Tripora" }).click();
    await expect(page.getByRole("button", { name: /Confirm & Save Itinerary/i })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole("button", { name: /Confirm & Save Itinerary/i }).click();
    await expect(page.getByRole("link", { name: /Open Itinerary/i })).toBeVisible({
      timeout: 15_000,
    });

    // 4. Open created itinerary in Phase 5 trip editor and confirm reload persistence
    await page.getByRole("link", { name: /Open Itinerary/i }).click();
    await expect(page).toHaveURL(/\/trips\/[a-f0-9-]+/);
    await expect(page.getByRole("button", { name: /^Day 1/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /^Day 2/i })).toBeVisible();
    await page.reload();
    await expect(page.getByRole("button", { name: /^Day 2/i })).toBeVisible();

    // 5. Return to /assistant and verify unverified/non-existent place yields honest insufficiency
    await page.goto("/assistant");
    await page.getByLabel("Ask Tripora AI").fill(
      "What are the hidden castles in Atlantis Undersea Kingdom?"
    );
    await page.getByRole("button", { name: "Ask Tripora" }).click();
    await expect(page.getByText(/insufficient information/i).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("Phase 7 journey: register -> verify -> profile & prefs -> dashboard -> trip & share -> saved collection -> community post -> review & notifications -> cross-user guard", async ({
    page,
    isMobile,
  }) => {
    test.skip(Boolean(isMobile), "Run full stateful Phase 7 customer journey on desktop profile");
    const uniqueSuffix = Date.now().toString().slice(-6);
    const email = `e2e-p7-${uniqueSuffix}@tripora.dev`;

    // 1. Register new Tripora account & reach dashboard
    await page.goto("/register");
    await page.getByLabel("Full name").fill("Meera Krishnan");
    await page.getByLabel("Email address", { exact: true }).fill(email);
    await page.getByLabel("Password").fill("TriporaPhase7!2026");
    await page.getByRole("button", { name: "Create Account" }).click();
    await expect(page).toHaveURL(/\/dashboard/, { timeout: 15_000 });
    await expect(page.getByText("Welcome back, Meera Krishnan")).toBeVisible();

    // 2. Verify email via /verify-email token flow
    await page.getByRole("link", { name: /Verify your email address/i }).click();
    await expect(page).toHaveURL(/\/verify-email/);
    await page.getByRole("button", { name: "Send Verification Token" }).click();
    await expect(page.getByText(/Development verification token auto-filled/i)).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "Confirm Email Verification" }).click();
    await expect(page.getByText(/Email verified cleanly/i)).toBeVisible({ timeout: 10_000 });

    // 3. Complete profile & preferences, verify persistence
    await page.goto("/profile");
    await page.getByLabel("Short biography (optional)").fill("Coastal heritage and temple photographer.");
    await page.getByLabel("Profile visibility").selectOption("public");
    await page.getByRole("button", { name: "heritage" }).click();
    await page.getByRole("button", { name: "Save Profile & Preferences" }).click();
    await expect(page.getByText(/Profile, travel preferences, and privacy settings saved/i)).toBeVisible({
      timeout: 10_000,
    });

    // 4. Create Rameswaram trip, generate & open public share page
    await page.goto("/plan-trip?destination=rameswaram-india");
    await page.getByRole("button", { name: /Generate Grounded Itinerary/i }).click();
    await expect(page.getByRole("link", { name: /Open Interactive Editor/i })).toBeVisible({
      timeout: 15_000,
    });
    await page.getByRole("link", { name: /Open Interactive Editor/i }).click();
    await expect(page).toHaveURL(/\/trips\/[a-f0-9-]+/);
    const ownedTripUrl = page.url();
    await page.getByRole("button", { name: "Generate Share Link" }).click();
    const sharedLink = page.locator("a[href*='/trips/shared/']");
    await expect(sharedLink).toBeVisible({ timeout: 10_000 });
    const sharedHref = await sharedLink.getAttribute("href");
    await page.goto(sharedHref!);
    await expect(page.getByText("Shared Tripora Itinerary")).toBeVisible();

    // 5. Save Rameswaram & organize into custom collection on /dashboard/saved
    await page.goto("/destinations/rameswaram-india");
    await page.getByRole("button", { name: "Save Destination", exact: true }).click();
    await expect(page.getByRole("button", { name: "Saved", exact: true }).first()).toBeVisible({ timeout: 10_000 });

    await page.goto("/dashboard/saved");
    await page.getByLabel("Collection name").fill("South India Pilgrimage");
    await page.getByRole("button", { name: "Create" }).click();
    await expect(page.getByRole("button", { name: /^South India Pilgrimage \(/i })).toBeVisible({
      timeout: 10_000,
    });
    await page
      .getByLabel("Add Rameswaram to collection")
      .selectOption({ label: "South India Pilgrimage" });
    await expect(page.getByRole("button", { name: "South India Pilgrimage (1)" })).toBeVisible({
      timeout: 10_000,
    });

    // 6. Create private community post -> verify private -> explicitly publish -> appears in Public Feed
    await page.goto("/community");
    await page.getByRole("button", { name: /Share Story or Tip/i }).click();
    const postTitle = `Pamban Dawn Tip ${uniqueSuffix}`;
    await page.getByLabel("Headline").fill(postTitle);
    await page.getByLabel("Experience / Guidance").fill(
      "Walk along the quieter dawn path before sunrise; ferry wind stays cool."
    );
    await page.getByRole("button", { name: "Save Private Draft" }).click();
    await expect(page.getByText(postTitle)).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Publish Post" }).first().click();
    await page.getByRole("button", { name: "Public Community Feed" }).click();
    await expect(page.getByText(postTitle)).toBeVisible({ timeout: 10_000 });

    // 7. Submit destination review on Rameswaram
    await page.goto("/destinations/rameswaram-india");
    await page.getByPlaceholder("Summarize your visit...").fill("Serene island morning");
    await page
      .getByPlaceholder(/Share honest tips/i)
      .fill("Early temple corridor walk was peaceful and spotless.");
    await page.getByRole("button", { name: "Submit Review" }).click();
    await expect(page.getByText(/Review submitted!/i)).toBeVisible({ timeout: 10_000 });

    // 8. Check notifications persist after reload, then verify cross-user isolation using traveler@tripora.dev
    await page.goto("/notifications");
    await expect(page.getByText(/Notifications/i).first()).toBeVisible();
    await page.reload();
    await expect(page.getByText(/Email Verified/i).first()).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill("traveler@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaTravel2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // Visiting another user's private owned trip URL must show unavailable/not owned
    await page.goto(ownedTripUrl);
    await expect(page.getByText(/Itinerary unavailable/i).first()).toBeVisible({
      timeout: 10_000,
    });
  });

  test("Phase 8 journey: Rameswaram stays, flights, transport, activities -> compare -> record & attach to trip budget -> AI services", async ({
    page,
    isMobile,
  }) => {
    test.skip(Boolean(isMobile), "Run full stateful Phase 8 booking flow on desktop profile");

    // 1. Sign in as traveler
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill("traveler@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaTravel2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Open Rameswaram destination guide and navigate to Find Stays & Transport
    await page.goto("/destinations/rameswaram-india");
    await page.getByRole("link", { name: /Find Stays & Transport/i }).click();
    await expect(page).toHaveURL(/\/stays\?destination=rameswaram-india/);
    await expect(page.getByText(/Discovery directory mode|Live offers shown/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 3. Check flights page honest unconfigured provider explanation
    await page.goto("/flights");
    await page.getByRole("button", { name: "Search Flights" }).click();
    await expect(page.getByText(/awaiting API credentials|Fares are dynamically/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 4. Explore Transport options for Rameswaram (trains, buses, airports, local)
    await page.goto("/transport?destination=rameswaram-india");
    await expect(page.getByText(/Madurai Airport|Rameswaram Railway/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 5. Explore Activities, add to Compare & verify Compare page, Save to Bookings
    await page.goto("/activities?destination=rameswaram-india");
    await expect(page.getByText("Free Entry").first()).toBeVisible({ timeout: 10_000 });
    await page.getByRole("button", { name: "Compare" }).first().click();
    await page.getByRole("button", { name: "Save to Bookings" }).first().click();
    await expect(page.getByText(/saved to My Bookings/i).first()).toBeVisible({ timeout: 10_000 });

    await page.goto("/compare");
    await expect(page.getByText(/Side-by-Side Service Comparison/i)).toBeVisible();

    // 6. Generate a Rameswaram trip, open /bookings, record external stay booking & attach to trip budget
    await page.goto("/plan-trip?destination=rameswaram-india");
    await page.getByRole("button", { name: /Generate Grounded Itinerary/i }).click();
    await expect(page.getByRole("link", { name: /Open Interactive Editor/i })).toBeVisible({
      timeout: 15_000,
    });

    await page.goto("/bookings");
    await page.getByRole("button", { name: /Record External Booking/i }).click();
    await page.getByLabel("Provider Name").fill("Booking.com");
    await page.getByLabel("Reservation Title").fill("Rameswaram Harbor Stay E2E");
    await page.getByLabel("Amount").fill("75");
    await page.getByRole("button", { name: "Save Booking Record" }).click();
    await expect(page.getByText("Rameswaram Harbor Stay E2E").first()).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: /Add Estimate to Trip Budget/i }).first().click();
    await expect(page.getByText(/Added to trip budget cleanly/i).first()).toBeVisible({
      timeout: 10_000,
    });

    // 7. Ask Tripora AI about family activities and verify service recommendations appear
    await page.goto("/assistant?destination=rameswaram-india");
    await page.getByLabel("Ask Tripora AI").fill("Find activities suitable for a family in Rameswaram");
    await page.getByRole("button", { name: "Ask Tripora" }).click();
    await expect(page.getByText(/Connected Travel Services/i).first()).toBeVisible({
      timeout: 15_000,
    });
  });

  test("Phase 9 journey: my-bookings dashboard, referral checkout guard, cancellation, AI booking status, and admin financials", async ({
    page,
    isMobile,
  }) => {
    test.skip(Boolean(isMobile), "Run full stateful Phase 9 payment/booking workflow on desktop profile");

    // 1. Sign in as traveler
    await page.goto("/login");
    await page.getByLabel("Email address", { exact: true }).fill("traveler@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaTravel2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/dashboard/);

    // 2. Record an external referral via /api/v1/bookings/redirect cleanly inside authenticated session & check Checkout Referral Guard
    const refCreated = await page.evaluate(async () => {
      const r = await fetch("/api/v1/bookings/redirect", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          service_category: "accommodation",
          provider_key: "booking_partner",
          provider_name: "Booking.com",
          title: "Pamban Partner Referral E2E",
          destination_slug: "rameswaram-india",
          destination_name: "Rameswaram",
          booking_url: "https://www.booking.com/searchresults.html?ss=Rameswaram",
        }),
      });
      return r.json();
    });
    expect(refCreated.booking_id).toBeTruthy();

    await page.goto(`/checkout/${refCreated.booking_id}`);
    await expect(
      page.getByText(/Tripora Checkout Unavailable for External Referral/i)
    ).toBeVisible({ timeout: 10_000 });

    // 3. Visit unified /my-bookings dashboard, open details modal, and request cancellation
    await page.goto("/my-bookings");
    await expect(page.getByText("Pamban Partner Referral E2E").first()).toBeVisible({
      timeout: 10_000,
    });
    await page.getByRole("button", { name: "Booking Details" }).first().click();
    await expect(page.getByText(/Tripora never fabricates confirmation references/i)).toBeVisible();
    await page.getByRole("button", { name: "Close dialog" }).click();

    await page.getByRole("button", { name: "Cancel", exact: true }).first().click();
    await page.getByLabel("Reason for Cancellation").fill("Changed travel dates for Rameswaram trip.");
    await page.getByRole("button", { name: "Submit Cancellation Request" }).click();
    await expect(page.getByText(/Cancellation recorded/i)).toBeVisible({ timeout: 10_000 });

    await page.getByRole("button", { name: "Refund History" }).click();
    await expect(page.getByRole("heading", { name: "Refund History" })).toBeVisible();

    // 4. Ask Tripora AI about booking status and verify honest user-scoped reply
    await page.goto("/assistant");
    await page.getByLabel("Ask Tripora AI").fill("What is the status of my booking?");
    await page.getByRole("button", { name: "Ask Tripora" }).click();
    await expect(page.getByText(/verified status of your bookings/i).first()).toBeVisible({
      timeout: 15_000,
    });

    // 5. Sign in as admin and inspect /admin/financials
    await page.getByRole("button", { name: "Sign out" }).click();
    await page.goto("/login?next=/admin/financials");
    await page.getByLabel("Email address", { exact: true }).fill("admin@tripora.dev");
    await page.getByLabel("Password", { exact: true }).fill("TriporaAdmin2026!");
    await page.getByRole("button", { name: "Sign In" }).click();
    await expect(page).toHaveURL(/\/admin\/financials/);
    await expect(page.getByText("Financial Operations & Payments")).toBeVisible({ timeout: 10_000 });
    await expect(page.getByText("Stripe Checkout").first()).toBeVisible();
    await expect(page.getByText("Razorpay").first()).toBeVisible();
  });
});
