import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR =
  '/Users/bhargavareddykandukuri/.gemini/antigravity/brain/d0b39d85-2681-4c56-98b3-10a3e2d3f5e1/screenshots';

const TECHNICAL_JARGON_BLOCKLIST = [
  'TF-IDF',
  'Cosine Similarity',
  'Match Latency',
  'PARTIALLY_ELIGIBLE_PENDING',
  'DE-FED',
  'AE-DHA',
  'Dijkstra',
  'Pareto',
  '[Synthetic #',
];

test.describe('CareBridge AI End-to-End Usability & Regression Journeys', () => {
  test('Candidate journey: Landing -> Demo -> Profile -> Find Jobs & Filters -> Simulator -> Roadmap -> Requirements -> Resume -> Assistant', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Build Your Global Healthcare Career.');
    const main = page.locator('#main-content');
    await expect(main.getByRole('button', { name: /Explore Opportunities/i })).toBeVisible();

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${isMobile ? 'after_landing_mobile.png' : 'after_landing_desktop.png'}`,
      fullPage: true,
    });

    // Navigate to Auth & verify 4 demo accounts with zero admin exposure
    await main.getByRole('button', { name: /Explore Interactive Demo/i }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Sign In or Explore Interactive Demo');
    await expect(page.getByText('admin@carebridge.ai')).toHaveCount(0);

    const enterButtons = page.getByRole('button', { name: 'Enter Demo' });
    await expect(enterButtons).toHaveCount(4);

    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_auth_desktop.png`, fullPage: true });
    }

    await enterButtons.first().click();

    // Candidate Overview
    await expect(page.getByRole('heading', { name: /Welcome back, Ananya Sharma/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText(/Where You Stand by Country/i)).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_candidate_dashboard_desktop.png`, fullPage: true });
    }

    // My Profile
    await page.goto('/candidate/profile');
    await expect(page.getByRole('heading', { name: /My Healthcare Profile/i })).toBeVisible();

    // Find Jobs: filters, Job Match, Save Job, and zero technical jargon
    await page.goto('/candidate/jobs');
    await expect(page.getByRole('heading', { name: /Find Healthcare Jobs/i })).toBeVisible();
    await expect(page.getByText(/Job Match/i).first()).toBeVisible();
    await expect(page.getByText(/Why This Job Suits You/i).first()).toBeVisible();
    await expect(page.getByText(/What You Still Need/i).first()).toBeVisible();

    const jobsBodyText = await page.locator('#main-content').innerText();
    for (const term of TECHNICAL_JARGON_BLOCKLIST) {
      expect(jobsBodyText).not.toContain(term);
    }

    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_jobs_desktop.png`, fullPage: true });
    }

    // Test dependent & database filters: Country -> United Kingdom, Experience -> Mid-Level
    await page.selectOption('#filter-country', 'UK');
    await page.selectOption('#filter-exp', 'mid');
    await expect(page.locator('#main-content article').first()).toContainText(/United Kingdom/i);

    // Test unsupported role honesty ("Doctor")
    await page.selectOption('#filter-role', 'Doctor');
    await expect(page.getByText(/Planned Future Expansion/i)).toBeVisible();
    await page.selectOption('#filter-role', 'Registered Nurse');
    await page.getByRole('button', { name: /Reset Filters/i }).click();
    await expect(page.locator('#main-content article').first()).toBeVisible();

    // Test Save Job toggle
    const saveBtn = page.getByRole('button', { name: /^Save Job$/i }).first();
    await saveBtn.click();
    await expect(page.getByRole('button', { name: /^Saved$/i }).first()).toBeVisible();
    // Unsave cleanly
    await page.getByRole('button', { name: /^Saved$/i }).first().click();

    // My Career Simulator (Digital Twin)
    await page.goto('/candidate/digital-twin');
    await expect(page.getByRole('heading', { name: /My Career Simulator/i })).toBeVisible();
    await expect(page.getByText(/Powered by Career Digital Twin Technology/i)).toBeVisible();
    await page.selectOption('#twin-eng', 'ielts7');
    await page.getByLabel('UK CBT Exam Passed').check();
    await page.getByLabel('UK Practical OSCE Passed').check();
    await page.getByLabel('UK NMC Evaluation Cleared').check();
    await page.getByLabel('Full UK NMC PIN').check();
    await page.getByRole('button', { name: /Run Career Simulation/i }).click();
    await expect(page.getByText(/You would meet all core licensing requirements for United Kingdom/i)).toBeVisible();

    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_digital_twin_desktop.png`, fullPage: true });
    }

    // Save and then delete test scenario to leave DB clean
    const uniqueScenario = `Playwright UK Plan ${Date.now()}`;
    await page.getByLabel('Scenario name').fill(uniqueScenario);
    await page.getByRole('button', { name: /Save Plan/i }).click();
    await expect(page.locator('td', { hasText: uniqueScenario }).first()).toBeVisible();
    await page.getByRole('button', { name: `Delete plan ${uniqueScenario}` }).click();

    // Country Requirements
    await page.goto('/candidate/knowledge-graph');
    await expect(page.getByRole('heading', { name: /Country Licensing Requirements/i })).toBeVisible();
    await expect(page.getByRole('img', { name: /Visual map of country licensing requirements/i })).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_requirements_desktop.png`, fullPage: true });
    }

    // My Career Roadmap
    await page.goto('/candidate/pathway-optimizer');
    await expect(page.getByRole('heading', { name: /My Career Roadmap/i })).toBeVisible();
    await expect(page.getByText(/Lowest Estimated Cost/i).first()).toBeVisible();
    const roadmapText = await page.locator('#main-content').innerText();
    expect(roadmapText).not.toContain('Dijkstra');
    expect(roadmapText).not.toContain('Pareto');
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_roadmap_desktop.png`, fullPage: true });
    }

    // My Resume
    await page.goto('/candidate/resume');
    await expect(page.getByRole('heading', { name: /My Resume/i })).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_resume_desktop.png`, fullPage: true });
    }

    // Career Assistant
    await page.goto('/candidate/assistant');
    await expect(page.getByRole('heading', { name: /Career Assistant/i })).toBeVisible();
    await page.getByRole('button', { name: /What are the NMC UK OSCE and CBT fees/i }).click();
    await expect(page.getByText(/Official Source Answer/i)).toBeVisible();
    await page.getByRole('button', { name: /Can you guarantee my Canada NCLEX visa approval/i }).click();
    await expect(page.getByText(/Outside Verified Coverage/i)).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_assistant_desktop.png`, fullPage: true });
    }

    // Remaining Candidate routes: Job Details, Skill Gaps, Applications, Documents, & RBAC guard on /admin/ai-evaluation
    await page.goto('/candidate/jobs');
    await page.getByRole('link', { name: /View Job Details/i }).first().click();
    await expect(page).toHaveURL(/\/candidate\/jobs\/\d+/);
    await expect(page.getByText(/Why This Job Suits You/i).first()).toBeVisible();
    await expect(page.getByText(/What You Still Need/i).first()).toBeVisible();
    await expect(page.getByText(/Licensing Requirement/i).first()).toBeVisible();
    await page.goto('/candidate/skill-gaps');
    await expect(page.getByRole('heading', { name: /Skills & Licensing Comparison/i })).toBeVisible();
    await page.goto('/candidate/applications');
    await expect(page.getByRole('heading', { name: /My Applications/i })).toBeVisible();
    await page.goto('/candidate/credentials');
    await expect(page.getByRole('heading', { name: /My Documents/i })).toBeVisible();
    await page.goto('/admin/ai-evaluation');
    await expect(page).not.toHaveURL(/\/admin\/ai-evaluation$/);
  });

  test('Employer & Admin Technical Evaluation journeys', async ({ page, isMobile }) => {
    await page.goto('/auth');
    const enterButtons = page.getByRole('button', { name: 'Enter Demo' });
    await enterButtons.nth(2).click();
    await expect(page.getByText(/Royal Nightingale NHS Foundation Trust/i)).toBeVisible();

    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_employer_dashboard_desktop.png`, fullPage: true });
    }

    await page.goto('/employer/jobs');
    await expect(page.getByRole('heading', { name: /Manage Jobs/i })).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_employer_jobs_desktop.png`, fullPage: true });
    }

    await page.goto('/employer/post-job');
    await expect(page.getByRole('heading', { name: /Post a Healthcare Job/i })).toBeVisible();
    await page.goto('/employer/applications');
    await expect(page.getByRole('heading', { name: /^Applications$/i })).toBeVisible();

    await page.goto('/employer/candidates');
    await expect(page.getByRole('heading', { name: /Find Candidates/i })).toBeVisible();
    await expect(page.getByText(/Job Match/i).first()).toBeVisible({ timeout: 15000 });
    const candText = await page.locator('#main-content').innerText();
    expect(candText).not.toContain('Semantic Fit');
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_employer_candidates_desktop.png`, fullPage: true });
    }

    await page.goto('/employer/workforce-simulator');
    await expect(page.getByRole('heading', { name: /Workforce Planner/i })).toBeVisible();
    await expect(page.getByText(/Pool Evaluated/i)).toBeVisible({ timeout: 15000 });
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/after_employer_workforce_desktop.png`, fullPage: true });
    }

    await page.goto('/employer/ethics');
    await expect(page.getByRole('heading', { name: /Responsible Hiring & WHO Safeguards/i })).toBeVisible();

    // Sign out & verify non-admin cannot stay on /admin/ai-evaluation; then sign into Admin
    await page.getByRole('button', { name: /Sign out/i }).click();
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Sign In');
    await page.getByLabel('Email address').fill('admin@carebridge.ai');
    await page.getByLabel('Password').fill('DemoAdmin2026!');
    await page.locator('form').getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Administrator Governance Console/i })).toBeVisible();

    await page.goto('/admin/ai-evaluation');
    await expect(page.getByRole('heading', { name: /Technical Evaluation Dashboard/i })).toBeVisible();
    await expect(page.getByText(/all-MiniLM-L6-v2/i).first()).toBeVisible();
    await expect(page.getByText(/TF-IDF Baseline/i).first()).toBeVisible();
  });

  test('Accessibility & Mobile Layout check: responsive drawer and zero horizontal overflow', async ({
    page,
    isMobile,
  }) => {
    await page.goto('/auth');
    await page.getByRole('button', { name: 'Enter Demo' }).first().click();
    await expect(page.getByRole('heading', { name: /Welcome back, Ananya Sharma/i })).toBeVisible({
      timeout: 15000,
    });

    if (isMobile) {
      await page.getByRole('button', { name: /Open navigation menu/i }).click();
      const mobileNav = page.getByRole('navigation', { name: /Mobile navigation/i });
      await expect(mobileNav).toBeVisible();
      await mobileNav.getByRole('link', { name: /My Career Simulator/i }).click();
    } else {
      await page.getByRole('navigation', { name: /Workspace navigation/i }).getByRole('link', { name: /My Career Simulator/i }).click();
    }

    await expect(page.getByRole('heading', { name: /My Career Simulator/i })).toBeVisible();
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth + 4
    );
    expect(noHorizontalOverflow).toBe(true);
  });
});
