import { expect, test } from '@playwright/test';

const SCREENSHOT_DIR =
  '/Users/bhargavareddykandukuri/.gemini/antigravity/brain/d0b39d85-2681-4c56-98b3-10a3e2d3f5e1/screenshots';

function buildSimplePdfBuffer(lines: string[]): Buffer {
  const escaped = lines.map((l) =>
    l.replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
  );
  const streamContent =
    'BT\n/F1 11 Tf\n48 760 Td\n14 TL\n' +
    escaped.map((line, i) => (i === 0 ? `(${line}) Tj` : `T* (${line}) Tj`)).join('\n') +
    '\nET';
  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>\nendobj\n',
    '4 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
    `5 0 obj\n<< /Length ${Buffer.byteLength(streamContent, 'utf8')} >>\nstream\n${streamContent}\nendstream\nendobj\n`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }
  const xrefStart = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) {
    pdf += `${String(off).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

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

const BREAKPOINT_WIDTHS = [360, 390, 430, 768, 1024, 1280, 1440, 1920];

test.describe('CareBridge AI Consumer UX & Multi-Viewport Verification', () => {
  test('Tasks 1-9: Candidate end-to-end consumer workflows (Home, Jobs, Job Details, Career Plan, Resume, Profile, Applications, Help)', async ({
    page,
    isMobile,
  }) => {
    // Task 1: Open website and understand its purpose immediately
    await page.goto('/');
    await expect(page.getByRole('heading', { level: 1 })).toContainText('Build Your Global Healthcare Career.');

    // Check PWA manifest is accessible cleanly
    const manifestRes = await page.request.get('/manifest.webmanifest');
    expect(manifestRes.status()).toBe(200);

    // Task 2: Enter candidate demo account (Ananya Sharma) without exposing admin credentials
    const main = page.locator('#main-content');
    await main.getByRole('button', { name: /Explore Interactive Demo/i }).click();
    await expect(page.getByText('admin@carebridge.ai')).toHaveCount(0);

    const enterButtons = page.getByRole('button', { name: 'Enter Demo' });
    await expect(enterButtons).toHaveCount(4);
    await enterButtons.first().click();

    // Home screen: Personal greeting, search-first, one next action, destinations, recommended jobs
    await expect(page.getByRole('heading', { name: /Hi, Ananya/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Recommended Next Action/i)).toBeVisible();
    await expect(page.getByText(/Recommended Destinations/i)).toBeVisible();
    await expect(page.getByText(/Recommended Jobs for You/i)).toBeVisible();

    if (isMobile) {
      await expect(page.getByRole('navigation', { name: /Mobile navigation/i })).toBeVisible();
      await page.screenshot({ path: `${SCREENSHOT_DIR}/consumer_mobile_home.png`, fullPage: true });
    } else {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/consumer_desktop_home.png`, fullPage: true });
    }

    // Task 4A: Live Jobs mode (real NHS Jobs feed + Live Job Details + Zero-cost Pasted Job Analyzer)
    await page.goto('/candidate/jobs');
    await expect(page.getByRole('heading', { name: /Find Healthcare Jobs/i })).toBeVisible();
    await expect(page.getByRole('tab', { name: /Live Jobs/i })).toHaveAttribute('aria-selected', 'true');
    await expect(page.locator('#main-content article').first()).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#main-content').getByText(/NHS Jobs/i).first()).toBeVisible();

    const liveBodyText = await page.locator('#main-content').innerText();
    for (const term of TECHNICAL_JARGON_BLOCKLIST) {
      expect(liveBodyText).not.toContain(term);
    }

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${isMobile ? 'live_jobs_mobile.png' : 'live_jobs_desktop.png'}`,
      fullPage: !isMobile,
    });

    // Open a Live Job Details page -> verify "Apply on Original Website" and licensing split
    await page.locator('#main-content article').first().getByRole('link', { name: /View Job/i }).click();
    await expect(page).toHaveURL(/\/candidate\/live-jobs\/\d+/);
    await expect(page.getByRole('link', { name: /Apply on Original Website/i })).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: /Why This Job Suits You/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Professional Licensing & What You Still Need/i })).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/live_job_details_desktop.png`, fullPage: true });
    }

    // Return to Find Jobs and verify Zero-cost Pasted Job Analyzer + Switch to Sample Jobs
    await page.goto('/candidate/jobs');
    await expect(page.locator('#main-content article').first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: /Analyze Pasted Job/i }).click();
    await page.getByLabel('Job Title').fill('Registered Nurse Critical Care ICU');
    await page.getByLabel('Full Vacancy Description').fill(
      'ICU registered nurse needed for mechanical ventilation, sepsis monitoring, and acute cardiac care with 2 years experience.'
    );
    await page.getByRole('button', { name: /Analyze Fit & Eligibility/i }).click();
    await expect(page.getByText(/does NOT confirm hiring probability/i)).toBeVisible({ timeout: 15000 });
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/paste_job_analyzer_desktop.png`, fullPage: false });
    }
    await page.getByRole('button', { name: /^Close$/i }).first().click();

    // Switch clearly to Sample Jobs tab for reproducible search/typo/specialty verification
    await page.getByRole('tab', { name: /Sample Jobs/i }).click();
    await expect(page.locator('#main-content article').first()).toBeVisible({ timeout: 15000 });

    const jobsBodyText = await page.locator('#main-content').innerText();
    for (const term of TECHNICAL_JARGON_BLOCKLIST) {
      expect(jobsBodyText).not.toContain(term);
    }

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${isMobile ? 'consumer_mobile_jobs.png' : 'consumer_desktop_jobs.png'}`,
      fullPage: !isMobile,
    });

    // Intelligent Search Suggestions on Focus (Job titles, Specialisations, Facilities, Locations, Skills)
    const searchInput = page.getByRole('combobox', { name: /Search jobs by title/i });
    await searchInput.click();
    await expect(page.getByRole('listbox')).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('listbox').getByText('Specialisations')).toBeVisible();
    await expect(page.getByRole('listbox').getByText('Hospitals and facilities')).toBeVisible();
    await expect(page.getByRole('listbox').getByText('Countries and locations')).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/search_suggestions_desktop.png`, fullPage: false });
    }
    await searchInput.press('Escape');

    // Browse by Specialisation + View All + Chip Reset
    if (await page.getByRole('button', { name: /View All/i }).isVisible()) {
      await page.getByRole('button', { name: /View All/i }).click();
    }
    await page.getByRole('button', { name: /Emergency Care \(ER\)/i }).click();
    await expect(page.getByRole('button', { name: /Remove Specialisation: Emergency & Trauma Nursing/i })).toBeVisible({
      timeout: 10000,
    });
    await page.getByRole('button', { name: /Clear All/i }).first().click();

    // Synonym, UK/US spelling, and Typo tolerance ("Paediatric" -> Pediatric, "Germny" -> Germany)
    await searchInput.fill('Paediatric');
    await searchInput.press('Enter');
    await expect(page.locator('#main-content article').first()).toContainText(/Pediatric/i, { timeout: 15000 });

    await searchInput.fill('Germny');
    await searchInput.press('Enter');
    await expect(page.getByText(/Showing results for/i)).toBeVisible({ timeout: 15000 });
    await expect(page.locator('#main-content article').first()).toContainText(/Germany|Berlin/i);

    // Unsupported profession ("Doctor") & Nonexistent query ("Quantum Chef")
    await searchInput.fill('Doctor');
    await searchInput.press('Enter');
    await expect(page.getByText(/Planned Future Expansion/i)).toBeVisible({ timeout: 15000 });

    await searchInput.fill('Quantum Chef');
    await searchInput.press('Enter');
    await expect(page.getByRole('heading', { name: /No exact jobs matched your search/i })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByText(/Related Specialisations/i)).toBeVisible();
    await page.getByRole('button', { name: /View All Available Jobs/i }).click();
    await expect(page.locator('#main-content article').first()).toBeVisible({ timeout: 15000 });

    // Collapsible Desktop Filters OR Mobile BottomSheet with Apply Filters + Clear All
    await page.getByRole('button', { name: /^Filters/i }).click();
    await page.selectOption('#adv-country', 'UK');
    await page.selectOption('#adv-exp', 'mid');
    await page.getByRole('button', { name: /^Apply Filters$/i }).click();
    await expect(page.locator('#main-content article').first()).toContainText(/United Kingdom/i, { timeout: 15000 });

    // Unsupported role filter via panel
    await page.getByRole('button', { name: /^Filters/i }).click();
    await page.selectOption('#adv-role', 'Doctor');
    await page.getByRole('button', { name: /^Apply Filters$/i }).click();
    await expect(page.getByText(/Planned Future Expansion/i)).toBeVisible({ timeout: 15000 });

    await page.getByRole('button', { name: /Clear All|Browse Registered Nurse Jobs/i }).first().click();
    await expect(page.locator('#main-content article').first()).toBeVisible({ timeout: 15000 });

    // Save toggle on first job card
    await page.locator('#main-content article').first().getByRole('button', { name: /^Save$/i }).click();
    await expect(page.locator('#main-content article').first().getByRole('button', { name: /^Saved$/i })).toBeVisible();
    // Clean up saved state
    await page.locator('#main-content article').first().getByRole('button', { name: /^Saved$/i }).click();

    // Tasks 5 & 6: Open a job -> understand why it matches and missing licensing requirements
    await page.locator('#main-content article').first().getByRole('link', { name: /View Job/i }).click();
    await expect(page).toHaveURL(/\/candidate\/jobs\/\d+/);
    await expect(page.getByRole('heading', { name: /Why This Job Suits You/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /What You Still Need/i })).toBeVisible();
    const jobDetailsText = await page.locator('#main-content').innerText();
    for (const term of TECHNICAL_JARGON_BLOCKLIST) {
      expect(jobDetailsText).not.toContain(term);
    }
    expect(jobDetailsText).not.toMatch(/Synthetic healthcare vacancy/i);
    expect(jobDetailsText).not.toMatch(/#\d+/);
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/consumer_job_details.png`, fullPage: true });
    }

    // Tasks 7 & 8: Unified Career Plan (checklist, Compare Plans, Destination comparison, Explore My Future Career, Visual Map)
    await page.goto('/candidate/career-plan');
    await expect(page.getByRole('heading', { name: /My Career Plan/i })).toBeVisible();
    await expect(page.getByRole('heading', { name: /Recommended Step-by-Step Checklist/i })).toBeVisible({ timeout: 15000 });

    const planText = await page.locator('#main-content').innerText();
    for (const term of TECHNICAL_JARGON_BLOCKLIST) {
      expect(planText).not.toContain(term);
    }

    await page.screenshot({
      path: `${SCREENSHOT_DIR}/${isMobile ? 'consumer_career_plan_mobile.png' : 'consumer_career_plan.png'}`,
      fullPage: true,
    });

    // Compare Plans tab (UK & Germany have distinct options; Dubai UAE merges into One Clear Recommended Plan)
    await page.getByRole('button', { name: /Compare Plan Options/i }).click();
    await expect(page.getByText(/Save Money/i).first()).toBeVisible();
    await page.getByRole('button', { name: 'Germany', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Knowledge Exam/i }).first()).toBeVisible({ timeout: 15000 });
    await page.getByRole('button', { name: 'Dubai, UAE', exact: true }).click();
    await expect(page.getByText(/One Clear Recommended Career Plan/i)).toBeVisible({ timeout: 15000 });

    // Switch back to UK and run Explore My Future Career (Career Digital Twin) with complete IELTS + exams
    await page.getByRole('button', { name: 'United Kingdom', exact: true }).click();
    await page.getByRole('button', { name: /Explore My Future Career/i }).click();
    await page.selectOption('#sim-eng', 'ielts7');
    await page.getByLabel('UK CBT Exam Passed').check();
    await page.getByLabel('UK Practical OSCE Passed').check();
    await page.getByLabel('UK NMC Evaluation Cleared').check();
    await page.getByLabel('Full UK NMC PIN').check();
    await page.getByRole('button', { name: /Run Career Simulation/i }).click();
    await expect(page.getByText(/You would meet all core licensing requirements for United Kingdom/i)).toBeVisible();

    // Save and delete simulation plan so DB remains clean
    const uniqueScenario = `Consumer E2E Plan ${Date.now()}`;
    await page.getByLabel('Scenario name').fill(uniqueScenario);
    await page.getByRole('button', { name: /Save Plan/i }).click();
    await expect(page.getByText(uniqueScenario, { exact: true })).toBeVisible();
    await page.getByRole('button', { name: `Delete plan ${uniqueScenario}` }).click();

    // Optional Visual Licensing Map loads on demand
    await page.getByRole('button', { name: /Visual Licensing Map/i }).click();
    await expect(page.getByRole('img', { name: /Visual map of country licensing requirements/i })).toBeVisible();

    // Task 3: Resume Upload & Profile progressive groups (including 4-component IELTS inputs)
    await page.goto('/candidate/resume');
    await expect(page.getByRole('heading', { name: /My Resume/i })).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/consumer_resume_upload.png`, fullPage: true });
    }

    await page.goto('/candidate/profile');
    await expect(page.getByRole('heading', { name: /My Healthcare Profile/i })).toBeVisible();
    await page.getByRole('button', { name: /Languages & Exams/i }).click();
    await expect(page.getByLabel(/Listening/i)).toBeVisible();
    await expect(page.getByLabel(/Reading/i)).toBeVisible();

    // Task 9: Order-tracker Applications view
    await page.goto('/candidate/applications');
    await expect(page.getByRole('heading', { name: /My Applications/i })).toBeVisible();
    await expect(page.getByText(/Application submitted/i).first()).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/consumer_applications.png`, fullPage: true });
    }

    // Career Help & RBAC verification
    await page.goto('/candidate/assistant');
    await expect(page.getByRole('heading', { name: /Career Assistant/i })).toBeVisible();
    await page.goto('/admin/ai-evaluation');
    await expect(page).not.toHaveURL(/\/admin\/ai-evaluation$/);
  });

  test('Employer consumer experience & restricted Admin Technical Evaluation dashboard', async ({ page, isMobile }) => {
    await page.goto('/auth');
    await page.getByRole('button', { name: 'Enter Demo' }).nth(2).click();
    await expect(page.getByText(/Royal Nightingale NHS Foundation Trust/i)).toBeVisible({ timeout: 15000 });

    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/consumer_employer_dashboard.png`, fullPage: true });
    }

    await page.goto('/employer/jobs');
    await expect(page.getByRole('heading', { name: /Manage Jobs/i })).toBeVisible();
    await page.goto('/employer/candidates');
    await expect(page.getByText(/Job Match/i).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Credentials: Authority Check Required/i).first()).toBeVisible();

    // Responsible Hiring (WHO 2026 Active 36 vs 2023 Baseline 55 + World Bank workforce stats)
    await page.goto('/employer/ethics');
    await expect(page.getByRole('button', { name: /2026 Active \(36\)/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole('button', { name: /2023 Baseline \(55\)/i })).toBeVisible();
    await expect(page.getByText(/National Healthcare Workforce Statistics/i)).toBeVisible();
    if (!isMobile) {
      await page.screenshot({ path: `${SCREENSHOT_DIR}/ethics_2026_workforce_desktop.png`, fullPage: true });
    }

    // Sign into Admin for Technical Evaluation & Live Sources verification
    await page.getByRole('button', { name: /Sign out/i }).click();
    await page.getByLabel('Email address').fill('admin@carebridge.ai');
    await page.getByLabel('Password').fill('DemoAdmin2026!');
    await page.locator('form').getByRole('button', { name: 'Sign In', exact: true }).click();
    await expect(page.getByRole('heading', { name: /Administrator Governance Console/i })).toBeVisible({ timeout: 15000 });

    await page.getByRole('tab', { name: /Live Sources/i }).click();
    await expect(page.getByRole('heading', { name: /Live Vacancy & Workforce Data Providers/i })).toBeVisible();
    await expect(page.getByText(/NHS Jobs/i).first()).toBeVisible();

    await page.goto('/admin/ai-evaluation');
    await expect(page.getByRole('heading', { name: /Technical Evaluation Dashboard/i })).toBeVisible();
    await expect(page.getByText(/all-MiniLM-L6-v2/i).first()).toBeVisible();
  });

  test('Task 10: Responsive zero horizontal overflow across 360px through 1920px breakpoints', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Explicitly sweeps all 8 widths cleanly once from desktop project');

    await page.goto('/auth');
    await page.getByRole('button', { name: 'Enter Demo' }).first().click();
    await expect(page.getByRole('heading', { name: /Hi, Ananya/i })).toBeVisible({ timeout: 15000 });

    const routesToSweep = [
      '/candidate/dashboard',
      '/candidate/jobs',
      '/candidate/career-plan',
      '/candidate/applications',
      '/candidate/profile',
    ];

    for (const width of BREAKPOINT_WIDTHS) {
      await page.setViewportSize({ width, height: 844 });
      for (const route of routesToSweep) {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        const hasOverflow = await page.evaluate(
          () => document.documentElement.scrollWidth > window.innerWidth + 2
        );
        expect(hasOverflow, `Horizontal overflow detected at ${width}px on ${route}`).toBe(false);
      }
    }
  });

  test('New account AI & Data Science resume upload never fabricates nursing skills or roadmaps', async ({
    page,
    isMobile,
  }) => {
    test.skip(isMobile, 'Run full new-user upload & cleanup journey once on desktop project');

    const uniqueEmail = `e2e_aids_${Date.now()}@example.com`;
    await page.goto('/auth');
    await page.getByRole('tab', { name: /Register/i }).click();
    await page.getByLabel('Full name').fill('Arjun Varma');
    await page.getByLabel('Email address').fill(uniqueEmail);
    await page.getByLabel('Password', { exact: true }).fill('StrongPassword123!');
    await page.getByRole('button', { name: /Create CareBridge Account/i }).click();

    // 1. Fresh account starts neutral without Registered Nurse or ICU defaults
    await expect(page.getByRole('heading', { name: /Hi, Arjun/i })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Experience not specified/i)).toBeVisible();
    await expect(page.locator('header')).toContainText('Candidate');
    await expect(page.locator('header')).not.toContainText('Healthcare Professional');
    await expect(page.getByPlaceholder(/Search available jobs, employers, UK, Germany, or UAE/i)).toBeVisible();
    await expect(page.getByRole('heading', { name: /Recommended Destinations/i })).toHaveCount(0);

    // 2. Upload synthetic B.Tech AI & Data Science resume PDF
    await page.goto('/candidate/resume');
    const aiPdf = buildSimplePdfBuffer([
      'Arjun Varma',
      'Education',
      'B.Tech in Artificial Intelligence and Data Science, Horizon Institute of Technology, 2026',
      'Technical Skills',
      'Python, PyTorch, CNN, U-Net, Sentence Transformers, NLP, FastAPI',
      'Projects',
      'Medical imaging tumor segmentation using U-Net and anomaly monitoring pipeline.',
      'Extracurricular curriculum coursework achieving high model accuracy.',
    ]);
    await page.locator('#resume-file-input').setInputFiles({
      name: 'arjun_ai_resume.pdf',
      mimeType: 'application/pdf',
      buffer: aiPdf,
    });

    await expect(page.getByText(/Your resume was successfully analysed\./i).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Detected profession: Engineering \/ Technology/i).first()).toBeVisible();
    await expect(page.getByText(/No nursing qualifications were found in your resume\./i).first()).toBeVisible();

    const resumeText = await page.locator('#main-content').innerText();
    expect(resumeText).not.toContain('Critical Care & ICU Monitoring');
    expect(resumeText).not.toContain('Critical Care & ICU Nursing');
    expect(resumeText).toContain('Academic & Personal Projects');

    const employersBox = await page.locator('text=Employers / Organizations').locator('..').innerText();
    expect(employersBox).not.toContain('Arjun Varma');
    expect(employersBox).not.toContain('U-Net');
    expect(employersBox).not.toContain('Sentence Transformers');

    await page.screenshot({ path: `${SCREENSHOT_DIR}/after_ai_resume_analysis_desktop.png`, fullPage: true });

    // 3. Confirm and Save Profile -> Home & Career Plan respect Engineering / Technology profession
    await page.getByRole('button', { name: /Confirm and Save Profile/i }).click();
    await expect(page.getByText(/reviewed resume details are now saved/i)).toBeVisible({ timeout: 10000 });
    await expect(page.locator('header')).toContainText('Engineering / Technology');

    await page.goto('/candidate/dashboard');
    await expect(page.getByText(/Detected Profession: Engineering \/ Technology/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole('heading', { name: /Recommended Destinations/i })).toHaveCount(0);
    await expect(page.getByRole('heading', { name: /Recommended Jobs for You/i })).toHaveCount(0);
    await page.screenshot({ path: `${SCREENSHOT_DIR}/after_ai_user_home_desktop.png`, fullPage: true });

    await page.goto('/candidate/career-plan');
    await expect(page.getByText(/Detected Profession: Engineering \/ Technology/i)).toBeVisible({ timeout: 10000 });
    await expect(page.getByText(/Career Roadmap Unavailable/i)).toBeVisible();
    await page.screenshot({ path: `${SCREENSHOT_DIR}/after_ai_career_plan_desktop.png`, fullPage: true });

    // 4. Jobs page allows general browsing without suitability claims
    await page.goto('/candidate/jobs');
    await expect(page.getByText(/General Job Discovery \(Engineering \/ Technology\)/i)).toBeVisible({ timeout: 15000 });

    // 5. Cleanly delete the temporary test account via My Profile -> Preferences & Privacy
    await page.goto('/candidate/profile');
    await page.getByRole('button', { name: /Preferences & Privacy/i }).click();
    await page.getByRole('button', { name: /Delete My Account/i }).click();
    await page.getByRole('button', { name: /Confirm Permanent Deletion/i }).click();
    await expect(page).toHaveURL(/\/(auth)?$/, { timeout: 10000 });
  });
});
