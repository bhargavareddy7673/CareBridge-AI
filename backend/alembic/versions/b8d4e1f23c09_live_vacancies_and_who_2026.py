"""live_vacancies_and_who_2026

Revision ID: b8d4e1f23c09
Revises: a7c2f9e14b02
Create Date: 2026-12-10 13:23:00.000000
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa


revision: str = 'b8d4e1f23c09'
down_revision: Union[str, None] = 'a7c2f9e14b02'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('countries', sa.Column('who_safeguard_2023', sa.Boolean(), server_default='0', nullable=False))
    op.add_column('countries', sa.Column('who_safeguard_2026', sa.Boolean(), server_default='0', nullable=False))
    op.add_column('countries', sa.Column('physicians_per_10k', sa.Float(), nullable=True))
    op.add_column('countries', sa.Column('workforce_stats_year', sa.String(length=16), nullable=True))
    op.add_column('countries', sa.Column('workforce_source_label', sa.String(length=200), server_default='', nullable=False))

    op.create_table(
        'live_vacancies',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('provider', sa.String(length=48), nullable=False),
        sa.Column('external_id', sa.String(length=128), nullable=False),
        sa.Column('title', sa.String(length=240), nullable=False),
        sa.Column('healthcare_role', sa.String(length=80), nullable=False),
        sa.Column('specialty', sa.String(length=120), nullable=False),
        sa.Column('employer_name', sa.String(length=200), nullable=False),
        sa.Column('country_iso', sa.String(length=8), nullable=False),
        sa.Column('country_name', sa.String(length=120), nullable=False),
        sa.Column('jurisdiction_code', sa.String(length=32), nullable=False),
        sa.Column('city_region', sa.String(length=160), nullable=False),
        sa.Column('description_excerpt', sa.Text(), nullable=False),
        sa.Column('required_skills_json', sa.Text(), nullable=False),
        sa.Column('min_experience_years', sa.Float(), nullable=True),
        sa.Column('required_language', sa.String(length=160), nullable=False),
        sa.Column('required_license', sa.String(length=160), nullable=False),
        sa.Column('salary_display', sa.String(length=160), nullable=False),
        sa.Column('salary_min', sa.Float(), nullable=True),
        sa.Column('salary_max', sa.Float(), nullable=True),
        sa.Column('salary_currency', sa.String(length=8), nullable=True),
        sa.Column('salary_period', sa.String(length=16), nullable=True),
        sa.Column('salary_is_provider_estimated', sa.Boolean(), nullable=False),
        sa.Column('employment_type', sa.String(length=64), nullable=False),
        sa.Column('visa_sponsorship_status', sa.String(length=32), nullable=False),
        sa.Column('posted_at', sa.String(length=64), nullable=True),
        sa.Column('closing_at', sa.String(length=64), nullable=True),
        sa.Column('source_url', sa.String(length=512), nullable=False),
        sa.Column('apply_url', sa.String(length=512), nullable=False),
        sa.Column('attribution_text', sa.String(length=160), nullable=False),
        sa.Column('attribution_url', sa.String(length=512), nullable=False),
        sa.Column('status', sa.String(length=24), nullable=False),
        sa.Column('content_hash', sa.String(length=64), nullable=False),
        sa.Column('first_seen_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_seen_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('last_checked_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('provider', 'external_id', name='uq_live_vacancy_provider_ext_id'),
    )
    op.create_index(op.f('ix_live_vacancies_id'), 'live_vacancies', ['id'], unique=False)
    op.create_index(op.f('ix_live_vacancies_provider'), 'live_vacancies', ['provider'], unique=False)
    op.create_index(op.f('ix_live_vacancies_external_id'), 'live_vacancies', ['external_id'], unique=False)
    op.create_index(op.f('ix_live_vacancies_title'), 'live_vacancies', ['title'], unique=False)
    op.create_index(op.f('ix_live_vacancies_healthcare_role'), 'live_vacancies', ['healthcare_role'], unique=False)
    op.create_index(op.f('ix_live_vacancies_specialty'), 'live_vacancies', ['specialty'], unique=False)
    op.create_index(op.f('ix_live_vacancies_country_iso'), 'live_vacancies', ['country_iso'], unique=False)
    op.create_index(op.f('ix_live_vacancies_jurisdiction_code'), 'live_vacancies', ['jurisdiction_code'], unique=False)
    op.create_index(op.f('ix_live_vacancies_status'), 'live_vacancies', ['status'], unique=False)
    op.create_index(op.f('ix_live_vacancies_content_hash'), 'live_vacancies', ['content_hash'], unique=False)

    op.create_table(
        'live_provider_states',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('provider_key', sa.String(length=48), nullable=False),
        sa.Column('display_name', sa.String(length=160), nullable=False),
        sa.Column('country_coverage', sa.String(length=120), nullable=False),
        sa.Column('is_configured', sa.Boolean(), nullable=False),
        sa.Column('is_enabled', sa.Boolean(), nullable=False),
        sa.Column('attribution_text', sa.String(length=160), nullable=False),
        sa.Column('attribution_url', sa.String(length=512), nullable=False),
        sa.Column('last_attempt_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('last_success_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('last_status', sa.String(length=32), nullable=False),
        sa.Column('last_error', sa.Text(), nullable=False),
        sa.Column('active_count', sa.Integer(), nullable=False),
        sa.Column('daily_requests_used', sa.Integer(), nullable=False),
        sa.Column('daily_quota_limit', sa.Integer(), nullable=True),
        sa.Column('quota_reset_date', sa.String(length=16), nullable=False),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_live_provider_states_id'), 'live_provider_states', ['id'], unique=False)
    op.create_index(op.f('ix_live_provider_states_provider_key'), 'live_provider_states', ['provider_key'], unique=True)

    op.create_table(
        'saved_live_jobs',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('profile_id', sa.Integer(), nullable=False),
        sa.Column('live_vacancy_id', sa.Integer(), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['live_vacancy_id'], ['live_vacancies.id'], ondelete='CASCADE'),
        sa.ForeignKeyConstraint(['profile_id'], ['professional_profiles.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
        sa.UniqueConstraint('profile_id', 'live_vacancy_id', name='uq_saved_live_job_profile'),
    )
    op.create_index(op.f('ix_saved_live_jobs_id'), 'saved_live_jobs', ['id'], unique=False)
    op.create_index(op.f('ix_saved_live_jobs_live_vacancy_id'), 'saved_live_jobs', ['live_vacancy_id'], unique=False)
    op.create_index(op.f('ix_saved_live_jobs_profile_id'), 'saved_live_jobs', ['profile_id'], unique=False)

    op.create_table(
        'external_tracked_applications',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('profile_id', sa.Integer(), nullable=False),
        sa.Column('live_vacancy_id', sa.Integer(), nullable=True),
        sa.Column('external_title', sa.String(length=240), nullable=False),
        sa.Column('employer_name', sa.String(length=200), nullable=False),
        sa.Column('country_iso', sa.String(length=8), nullable=False),
        sa.Column('jurisdiction_code', sa.String(length=32), nullable=False),
        sa.Column('external_url', sa.String(length=512), nullable=False),
        sa.Column('source_provider', sa.String(length=64), nullable=False),
        sa.Column('status', sa.String(length=40), nullable=False),
        sa.Column('notes', sa.Text(), nullable=False),
        sa.Column('is_self_reported', sa.Boolean(), nullable=False),
        sa.Column('applied_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), nullable=False),
        sa.ForeignKeyConstraint(['live_vacancy_id'], ['live_vacancies.id'], ondelete='SET NULL'),
        sa.ForeignKeyConstraint(['profile_id'], ['professional_profiles.id'], ondelete='CASCADE'),
        sa.PrimaryKeyConstraint('id'),
    )
    op.create_index(op.f('ix_external_tracked_applications_id'), 'external_tracked_applications', ['id'], unique=False)
    op.create_index(op.f('ix_external_tracked_applications_live_vacancy_id'), 'external_tracked_applications', ['live_vacancy_id'], unique=False)
    op.create_index(op.f('ix_external_tracked_applications_profile_id'), 'external_tracked_applications', ['profile_id'], unique=False)


def downgrade() -> None:
    op.drop_table('external_tracked_applications')
    op.drop_table('saved_live_jobs')
    op.drop_table('live_provider_states')
    op.drop_table('live_vacancies')
    op.drop_column('countries', 'workforce_source_label')
    op.drop_column('countries', 'workforce_stats_year')
    op.drop_column('countries', 'physicians_per_10k')
    op.drop_column('countries', 'who_safeguard_2026')
    op.drop_column('countries', 'who_safeguard_2023')
