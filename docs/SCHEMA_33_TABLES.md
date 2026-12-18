# CareBridge AI — 33-Table Database Schema (Structure Only, Zero Personal Data)

## `application_history`
- **Primary Key:** id
- **Foreign Keys:** application_id -> applications.id, changed_by_user_id -> users.id
- **Columns (7):** `id` (INTEGER), `application_id` (INTEGER), `from_status` (VARCHAR(40)), `to_status` (VARCHAR(40)), `changed_by_user_id` (INTEGER), `note` (TEXT), `created_at` (DATETIME)

## `applications`
- **Primary Key:** id
- **Foreign Keys:** job_id -> jobs.id, profile_id -> professional_profiles.id
- **Columns (11):** `id` (INTEGER), `job_id` (INTEGER), `profile_id` (INTEGER), `status` (VARCHAR(40)), `match_score_semantic` (FLOAT), `eligibility_status` (VARCHAR(40)), `cover_note` (TEXT), `interview_scheduled_at` (VARCHAR(64)), `interview_notes` (TEXT), `created_at` (DATETIME), `updated_at` (DATETIME)

## `audit_logs`
- **Primary Key:** id
- **Foreign Keys:** user_id -> users.id
- **Columns (8):** `id` (INTEGER), `user_id` (INTEGER), `action` (VARCHAR(80)), `resource_type` (VARCHAR(64)), `resource_id` (VARCHAR(64)), `details_json` (TEXT), `ip_address` (VARCHAR(64)), `created_at` (DATETIME)

## `career_digital_twins`
- **Primary Key:** id
- **Foreign Keys:** profile_id -> professional_profiles.id
- **Columns (5):** `id` (INTEGER), `profile_id` (INTEGER), `active_state_json` (TEXT), `last_simulated_at` (DATETIME), `updated_at` (DATETIME)

## `career_scenarios`
- **Primary Key:** id
- **Foreign Keys:** twin_id -> career_digital_twins.id
- **Columns (10):** `id` (INTEGER), `twin_id` (INTEGER), `name` (VARCHAR(160)), `target_country_code` (VARCHAR(8)), `target_jurisdiction_code` (VARCHAR(32)), `mutations_json` (TEXT), `baseline_snapshot_json` (TEXT), `simulated_snapshot_json` (TEXT), `pathway_summary_json` (TEXT), `created_at` (DATETIME)

## `certifications`
- **Primary Key:** id
- **Foreign Keys:** profile_id -> professional_profiles.id
- **Columns (7):** `id` (INTEGER), `profile_id` (INTEGER), `name` (VARCHAR(160)), `issuing_body` (VARCHAR(160)), `issue_year` (INTEGER), `expiry_year` (INTEGER), `is_verified` (BOOLEAN)

## `countries`
- **Primary Key:** id
- **Foreign Keys:** None
- **Columns (14):** `id` (INTEGER), `iso_code` (VARCHAR(8)), `name` (VARCHAR(120)), `who_safeguard_listed` (BOOLEAN), `who_safeguard_2023` (BOOLEAN), `who_safeguard_2026` (BOOLEAN), `who_region` (VARCHAR(64)), `workforce_density_per_10k` (FLOAT), `physicians_per_10k` (FLOAT), `workforce_stats_year` (VARCHAR(16)), `workforce_source_label` (VARCHAR(200)), `uhc_index` (FLOAT), `data_source_url` (VARCHAR(512)), `review_date` (VARCHAR(32))

## `credential_reviews`
- **Primary Key:** id
- **Foreign Keys:** reviewer_user_id -> users.id, credential_id -> credentials.id
- **Columns (8):** `id` (INTEGER), `credential_id` (INTEGER), `reviewer_user_id` (INTEGER), `previous_status` (VARCHAR(40)), `new_status` (VARCHAR(40)), `comment` (TEXT), `external_reference` (VARCHAR(200)), `reviewed_at` (DATETIME)

## `credentials`
- **Primary Key:** id
- **Foreign Keys:** profile_id -> professional_profiles.id
- **Columns (11):** `id` (INTEGER), `profile_id` (INTEGER), `title` (VARCHAR(200)), `credential_type` (VARCHAR(64)), `original_filename` (VARCHAR(255)), `stored_path` (VARCHAR(512)), `mime_type` (VARCHAR(120)), `file_size_bytes` (INTEGER), `sha256_hash` (VARCHAR(64)), `status` (VARCHAR(40)), `uploaded_at` (DATETIME)

## `employers`
- **Primary Key:** id
- **Foreign Keys:** organization_id -> organizations.id, user_id -> users.id
- **Columns (4):** `id` (INTEGER), `user_id` (INTEGER), `organization_id` (INTEGER), `job_title` (VARCHAR(120))

## `ethical_recruitment_rules`
- **Primary Key:** id
- **Foreign Keys:** None
- **Columns (8):** `id` (INTEGER), `country_code` (VARCHAR(8)), `rule_type` (VARCHAR(64)), `severity` (VARCHAR(24)), `title` (VARCHAR(200)), `guidance_text` (TEXT), `source_url` (VARCHAR(512)), `review_date` (VARCHAR(32))

## `experiences`
- **Primary Key:** id
- **Foreign Keys:** profile_id -> professional_profiles.id
- **Columns (10):** `id` (INTEGER), `profile_id` (INTEGER), `job_title` (VARCHAR(160)), `facility_name` (VARCHAR(200)), `country` (VARCHAR(80)), `specialty` (VARCHAR(120)), `start_date` (VARCHAR(32)), `end_date` (VARCHAR(32)), `years_duration` (FLOAT), `is_verified` (BOOLEAN)

## `external_tracked_applications`
- **Primary Key:** id
- **Foreign Keys:** live_vacancy_id -> live_vacancies.id, profile_id -> professional_profiles.id
- **Columns (14):** `id` (INTEGER), `profile_id` (INTEGER), `live_vacancy_id` (INTEGER), `external_title` (VARCHAR(240)), `employer_name` (VARCHAR(200)), `country_iso` (VARCHAR(8)), `jurisdiction_code` (VARCHAR(32)), `external_url` (VARCHAR(512)), `source_provider` (VARCHAR(64)), `status` (VARCHAR(40)), `notes` (TEXT), `is_self_reported` (BOOLEAN), `applied_at` (DATETIME), `updated_at` (DATETIME)

## `fraud_risk_indicators`
- **Primary Key:** id
- **Foreign Keys:** None
- **Columns (6):** `id` (INTEGER), `code` (VARCHAR(64)), `title` (VARCHAR(160)), `description` (TEXT), `weight` (FLOAT), `pattern_or_rule` (VARCHAR(255))

## `job_requirements`
- **Primary Key:** id
- **Foreign Keys:** job_id -> jobs.id
- **Columns (5):** `id` (INTEGER), `job_id` (INTEGER), `requirement_type` (VARCHAR(64)), `requirement_value` (VARCHAR(160)), `is_mandatory` (BOOLEAN)

## `jobs`
- **Primary Key:** id
- **Foreign Keys:** organization_id -> organizations.id, jurisdiction_id -> jurisdictions.id, employer_id -> employers.id, country_id -> countries.id
- **Columns (20):** `id` (INTEGER), `organization_id` (INTEGER), `employer_id` (INTEGER), `country_id` (INTEGER), `jurisdiction_id` (INTEGER), `title` (VARCHAR(200)), `specialty` (VARCHAR(120)), `description` (TEXT), `min_experience_years` (FLOAT), `required_language` (VARCHAR(120)), `required_license` (VARCHAR(120)), `salary_range` (VARCHAR(120)), `visa_sponsorship` (BOOLEAN), `relocation_support` (BOOLEAN), `status` (VARCHAR(32)), `fraud_risk_score` (FLOAT), `fraud_risk_level` (VARCHAR(24)), `fraud_flags_json` (TEXT), `is_synthetic` (BOOLEAN), `created_at` (DATETIME)

## `jurisdictions`
- **Primary Key:** id
- **Foreign Keys:** country_id -> countries.id
- **Columns (4):** `id` (INTEGER), `country_id` (INTEGER), `code` (VARCHAR(32)), `name` (VARCHAR(160))

## `live_provider_states`
- **Primary Key:** id
- **Foreign Keys:** None
- **Columns (16):** `id` (INTEGER), `provider_key` (VARCHAR(48)), `display_name` (VARCHAR(160)), `country_coverage` (VARCHAR(120)), `is_configured` (BOOLEAN), `is_enabled` (BOOLEAN), `attribution_text` (VARCHAR(160)), `attribution_url` (VARCHAR(512)), `last_attempt_at` (DATETIME), `last_success_at` (DATETIME), `last_status` (VARCHAR(32)), `last_error` (TEXT), `active_count` (INTEGER), `daily_requests_used` (INTEGER), `daily_quota_limit` (INTEGER), `quota_reset_date` (VARCHAR(16))

## `live_vacancies`
- **Primary Key:** id
- **Foreign Keys:** None
- **Columns (35):** `id` (INTEGER), `provider` (VARCHAR(48)), `external_id` (VARCHAR(128)), `title` (VARCHAR(240)), `healthcare_role` (VARCHAR(80)), `specialty` (VARCHAR(120)), `employer_name` (VARCHAR(200)), `country_iso` (VARCHAR(8)), `country_name` (VARCHAR(120)), `jurisdiction_code` (VARCHAR(32)), `city_region` (VARCHAR(160)), `description_excerpt` (TEXT), `required_skills_json` (TEXT), `min_experience_years` (FLOAT), `required_language` (VARCHAR(160)), `required_license` (VARCHAR(160)), `salary_display` (VARCHAR(160)), `salary_min` (FLOAT), `salary_max` (FLOAT), `salary_currency` (VARCHAR(8)), `salary_period` (VARCHAR(16)), `salary_is_provider_estimated` (BOOLEAN), `employment_type` (VARCHAR(64)), `visa_sponsorship_status` (VARCHAR(32)), `posted_at` (VARCHAR(64)), `closing_at` (VARCHAR(64)), `source_url` (VARCHAR(512)), `apply_url` (VARCHAR(512)), `attribution_text` (VARCHAR(160)), `attribution_url` (VARCHAR(512)), `status` (VARCHAR(24)), `content_hash` (VARCHAR(64)), `first_seen_at` (DATETIME), `last_seen_at` (DATETIME), `last_checked_at` (DATETIME)

## `organizations`
- **Primary Key:** id
- **Foreign Keys:** jurisdiction_id -> jurisdictions.id, country_id -> countries.id
- **Columns (12):** `id` (INTEGER), `name` (VARCHAR(200)), `country_id` (INTEGER), `jurisdiction_id` (INTEGER), `org_type` (VARCHAR(80)), `registration_number` (VARCHAR(80)), `website` (VARCHAR(255)), `contact_email` (VARCHAR(255)), `verification_status` (VARCHAR(32)), `verification_notes` (TEXT), `is_synthetic` (BOOLEAN), `created_at` (DATETIME)

## `pathway_steps`
- **Primary Key:** id
- **Foreign Keys:** scenario_id -> career_scenarios.id
- **Columns (9):** `id` (INTEGER), `scenario_id` (INTEGER), `step_order` (INTEGER), `requirement_code` (VARCHAR(64)), `title` (VARCHAR(200)), `status` (VARCHAR(32)), `estimated_cost_usd` (FLOAT), `estimated_weeks` (INTEGER), `is_optional` (BOOLEAN)

## `professional_profiles`
- **Primary Key:** id
- **Foreign Keys:** user_id -> users.id, current_country_id -> countries.id, nationality_country_id -> countries.id
- **Columns (21):** `id` (INTEGER), `user_id` (INTEGER), `display_name` (VARCHAR(160)), `nationality_country_id` (INTEGER), `current_country_id` (INTEGER), `profession` (VARCHAR(80)), `years_experience` (FLOAT), `specialization` (VARCHAR(120)), `summary` (TEXT), `budget_usd` (FLOAT), `available_weeks` (INTEGER), `preferred_countries_json` (TEXT), `language_proficiency_json` (TEXT), `exam_status_json` (TEXT), `registration_status_json` (TEXT), `resume_raw_text` (TEXT), `resume_extracted_json` (TEXT), `resume_reviewed` (BOOLEAN), `is_synthetic` (BOOLEAN), `created_at` (DATETIME), `updated_at` (DATETIME)

## `professional_skills`
- **Primary Key:** id
- **Foreign Keys:** profile_id -> professional_profiles.id, skill_id -> skills.id
- **Columns (6):** `id` (INTEGER), `profile_id` (INTEGER), `skill_id` (INTEGER), `proficiency_level` (VARCHAR(32)), `is_verified` (BOOLEAN), `source` (VARCHAR(32))

## `qualifications`
- **Primary Key:** id
- **Foreign Keys:** profile_id -> professional_profiles.id
- **Columns (8):** `id` (INTEGER), `profile_id` (INTEGER), `degree_title` (VARCHAR(160)), `institution` (VARCHAR(200)), `country` (VARCHAR(80)), `completion_year` (INTEGER), `duration_years` (FLOAT), `is_verified` (BOOLEAN)

## `regulatory_authorities`
- **Primary Key:** id
- **Foreign Keys:** jurisdiction_id -> jurisdictions.id
- **Columns (5):** `id` (INTEGER), `jurisdiction_id` (INTEGER), `code` (VARCHAR(32)), `name` (VARCHAR(200)), `official_url` (VARCHAR(512))

## `regulatory_requirements`
- **Primary Key:** id
- **Foreign Keys:** authority_id -> regulatory_authorities.id
- **Columns (17):** `id` (INTEGER), `code` (VARCHAR(64)), `authority_id` (INTEGER), `profession` (VARCHAR(64)), `category` (VARCHAR(64)), `title` (VARCHAR(200)), `description` (TEXT), `prerequisite_codes_json` (TEXT), `alternative_group` (VARCHAR(64)), `is_mandatory` (BOOLEAN), `official_fee_display` (VARCHAR(128)), `estimated_cost_usd` (FLOAT), `estimated_weeks` (INTEGER), `status` (VARCHAR(32)), `source_url` (VARCHAR(512)), `review_date` (VARCHAR(32)), `uncertainty_notes` (TEXT)

## `requirement_sources`
- **Primary Key:** id
- **Foreign Keys:** requirement_id -> regulatory_requirements.id
- **Columns (6):** `id` (INTEGER), `requirement_id` (INTEGER), `title` (VARCHAR(255)), `url` (VARCHAR(512)), `authority_name` (VARCHAR(200)), `review_date` (VARCHAR(32))

## `roles`
- **Primary Key:** id
- **Foreign Keys:** None
- **Columns (3):** `id` (INTEGER), `name` (VARCHAR(32)), `description` (VARCHAR(255))

## `saved_jobs`
- **Primary Key:** id
- **Foreign Keys:** profile_id -> professional_profiles.id, job_id -> jobs.id
- **Columns (4):** `id` (INTEGER), `profile_id` (INTEGER), `job_id` (INTEGER), `created_at` (DATETIME)

## `saved_live_jobs`
- **Primary Key:** id
- **Foreign Keys:** live_vacancy_id -> live_vacancies.id, profile_id -> professional_profiles.id
- **Columns (4):** `id` (INTEGER), `profile_id` (INTEGER), `live_vacancy_id` (INTEGER), `created_at` (DATETIME)

## `skills`
- **Primary Key:** id
- **Foreign Keys:** None
- **Columns (3):** `id` (INTEGER), `name` (VARCHAR(120)), `category` (VARCHAR(64))

## `users`
- **Primary Key:** id
- **Foreign Keys:** role_id -> roles.id
- **Columns (9):** `id` (INTEGER), `email` (VARCHAR(255)), `password_hash` (VARCHAR(255)), `full_name` (VARCHAR(160)), `role_id` (INTEGER), `is_active` (BOOLEAN), `is_demo` (BOOLEAN), `token_version` (INTEGER), `created_at` (DATETIME)
